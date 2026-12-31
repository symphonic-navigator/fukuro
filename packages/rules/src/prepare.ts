// Spellbooks between the fights: which spells lie in which slot from the next night on, and what a wizard writes down.
import { bookState, spellbooks, spellLevelIn, withoutCantrips } from './build.ts'
import type { Book } from './moments.ts'
import type { SpellbookState } from './state.ts'
import type { World } from './world.ts'

/** One slot, and what is meant for it. */
export interface SlotPlan { spell: string; level: number }

const NOTHING: SpellbookState = { known: [], prepared: [], spent: [], copied: [], fresh: false }
const stateOf = (w: World, id: string, book: string): SpellbookState => w.creature(id).spellbooks[book] ?? NOTHING
export const bookName = (w: World, book: string): string => (w.content.has(book) ? w.content.progression(book).name : book)
/** The highest level of spells somebody has a slot for. */
export const highestSlot = (book: Book): number => book.slots.findLastIndex((n) => n > 0)

/** What stands in a written spellbook. Whatever was prepared from it once stands there too, and cantrips need no page. */
export function writtenIn(w: World, id: string, book: Book): string[] {
  const { known, copied, prepared } = stateOf(w, id, book.id)
  return [...new Set([...known, ...copied, ...prepared.map((p) => p.spell)])].filter((spell) => (spellLevelIn(w, book, spell) ?? 0) > 0)
}
/** Every spell of the list that somebody could learn or prepare with this book, the lowest first. */
export function listOf(w: World, book: Book): SlotPlan[] {
  const top = highestSlot(book)
  return w.content.ofKind('action').flatMap((action) => {
    const level = action.spell ? spellLevelIn(w, book, action.id) : null
    // What a class or a bloodline gives is there without being learned.
    if (book.knows && book.extra.some((e) => e.spell === action.id)) return []
    return level === null || level > top ? [] : [{ spell: action.id, level }]
  }).sort((a, b) => a.level - b.level || (w.content.action(a.spell).name < w.content.action(b.spell).name ? -1 : 1))
}
/** What can be prepared: everything on the list, or what stands in the book of those who need one. Cantrips are always there, so they are not among it. */
export function preparable(w: World, id: string, book: Book): SlotPlan[] {
  const list = withoutCantrips(listOf(w, book))
  if (!book.casting.written) return list
  const mine = new Set([...writtenIn(w, id, book), ...book.extra.map((e) => e.spell)])
  return list.filter(({ spell }) => mine.has(spell))
}
/** How many slots of each level can be filled. Cantrips need none. */
export const usefulSlots = (book: Book): number[] => book.slots.map((n, level) => (level > 0 ? n : 0))
/** How many spells the levels of somebody give for their book. It counts with the lasting score, as skill points do: a headband writes nothing. */
export function writingLimit(w: World, id: string, { casting: { written, ability }, level }: Book): number {
  const bonus = Math.floor(((w.creature(id).scores[ability] ?? 10) - 10) / 2)
  return written ? Math.max(0, written.first + bonus) + written.each * Math.max(0, level - 1) : 0
}
/** How many spells more somebody may write down for the levels they have. Copied ones don't count. */
export function writingRoom(w: World, id: string, book: Book): number {
  if (!book.casting.written) return 0
  const { copied } = stateOf(w, id, book.id)
  const all = writtenIn(w, id, book)
  const left = listOf(w, book).filter(({ spell, level }) => level > 0 && !all.includes(spell)).length
  return Math.min(left, Math.max(0, writingLimit(w, id, book) - all.filter((spell) => !copied.includes(spell)).length))
}
/** Do changes work at once, or only after the next night? */
export const isFresh = (w: World, id: string, book: string): boolean => stateOf(w, id, book).fresh || Boolean(w.rule(id, 'prepares-anytime', { tags: [book] }))

/** Slots that are empty and can still be filled today. */
export function emptySlots(w: World, id: string, book: Book, level: number): number {
  const { prepared, spent } = stateOf(w, id, book.id)
  return Math.max(0, (book.slots[level] ?? 0) - prepared.filter((p) => p.level === level).length - (spent[level] ?? 0))
}

/** The book as it would be with this plan. A slot gives one spell a day, whatever is changed in between. */
export function planned(w: World, id: string, book: Book, plan: readonly SlotPlan[]): Pick<SpellbookState, 'prepared' | 'spent'> {
  const { prepared: before, spent: gone } = stateOf(w, id, book.id)
  const fresh = isFresh(w, id, book.id)
  const prepared: SpellbookState['prepared'] = []
  const spent: number[] = [0]
  for (let level = 1; level < book.slots.length; level++) {
    const old = before.filter((p) => p.level === level).sort((a, b) => Number(a.used) - Number(b.used))
    const mine = plan.filter((p) => p.level === level).map(({ spell }) => {
      const at = old.findIndex((p) => p.spell === spell)
      return { spell, level, was: at < 0 ? null : old.splice(at, 1)[0]! }
    })
    // What is left in `old` has been taken out.
    let ready = emptySlots(w, id, book, level) + (fresh ? old.filter((p) => !p.used).length : 0)
    let lost = (gone[level] ?? 0) + old.filter((p) => p.used || !fresh).length
    for (const { was, ...slot } of mine) {
      const used = was ? was.used : ready <= 0
      if (!was) used ? lost-- : ready--
      prepared.push({ ...slot, used })
    }
    spent[level] = Math.max(0, lost)
  }
  return { prepared, spent }
}
/** Why a plan does not work, or null. */
export function planProblem(w: World, id: string, name: string, plan: readonly SlotPlan[]): string | null {
  const book = spellbooks(w, id).find((b) => b.id === name)
  if (!book) return `has no spellbook "${name}"`
  if (book.casting.kind !== 'prepared') return 'does not prepare spells'
  const offered = new Map(preparable(w, id, book).map((s) => [s.spell, s.level]))
  const count = book.slots.map(() => 0)
  for (const { spell, level } of withoutCantrips(plan)) {
    if (!w.content.has(spell)) return `there is no spell "${spell}"`
    const needs = offered.get(spell)
    if (needs === undefined && spellLevelIn(w, book, spell) === 0) return `${w.content.action(spell).name} is always there and needs no slot`
    if (needs === undefined) return `${w.content.action(spell).name} is not in the spellbook`
    if (needs > level) return `${w.content.action(spell).name} does not fit into a slot of level ${level}`
    if ((count[level] = (count[level] ?? 0) + 1) > (book.slots[level] ?? 0)) return `there are only ${book.slots[level] ?? 0} slots of level ${level}`
  }
  return null
}
export function prepare(w: World, id: string, name: string, plan: readonly SlotPlan[]): void {
  w.mustWrite('prepare')
  const book = spellbooks(w, id).find((b) => b.id === name)!
  const state = bookState(w.creature(id), name)
  if (book.casting.written) state.known = [...new Set([...state.known, ...writtenIn(w, id, book).filter((s) => !state.copied.includes(s))])]
  Object.assign(state, planned(w, id, book, plan))
  w.touch()
  w.log({ type: 'prepared', who: id, book: name, waits: state.prepared.filter((p) => p.used).length })
}

// ---- copying ----

/** The spellbook this spell could be copied into, or why there is none. */
export function copyProblem(w: World, id: string, name: string, spell: string): string | null {
  const book = spellbooks(w, id).find((b) => b.id === name)
  if (!book?.casting.written) return 'has no book to write into'
  const level = w.content.action(spell).spell ? spellLevelIn(w, book, spell) : null
  if (level === null) return 'is not on the spell list'
  if (level === 0 || writtenIn(w, id, book).includes(spell)) return 'is in the book already'
  return level > highestSlot(book) ? 'is still too difficult' : null
}
export function copySpell(w: World, id: string, name: string, spell: string): void {
  w.mustWrite('copy')
  bookState(w.creature(id), name).copied.push(spell)
  w.touch()
  w.log({ type: 'copied', who: id, book: name, spell })
}
