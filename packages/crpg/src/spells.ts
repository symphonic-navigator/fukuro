// What lies in the slots of those who prepare spells, as a page needs it: slots, what can go into them, scrolls to copy, and named lists for the whole party.
// The rules decide what is possible and when it counts: packages/rules/src/prepare.ts. Recipe: docs/cookbook/let-heroes-prepare-spells.md.
import { BAG, bookName, cantripsOf, castable, emptySlots, excess, fitOf, highestSlot, isAtHand, isFresh, listOf, look, makeable, makingCost, makingProblem, preparable, spellbooks, spellDc, usefulSlots, withoutCantrips, readableIn, type Book, type Content, type Fit, type GameState, type ItemState, type SlotPlan, type SpellbookState } from '@fukuro/rules'
import { z } from 'zod'

/** `ready`: it can be cast today, or if it is empty, filled today. */
export interface SpellSlot {
  spell: string | null; ready: boolean
  /** It belongs to the spell in the slot before it, which takes more than one. */
  more?: true
  /** Only these spells may go into it, such as "Evocation". */
  only?: string
}
export interface SpellLine {
  spell: string; name: string
  /** Its own level. */
  level: number
  count: number
  /** So many of them can be cast today. */
  ready: number
  /** The level of the slot one more would go into: its own, or the next one above with room. */
  goes: number | null
  /** How many slots one of them takes. */
  takes: number
  /** For which of the kept slots it is right, by their place in `reserved` of the page. */
  keeps: number[]
  /** One more could be cast today. */
  atOnce: boolean
  /** What a save against it has to reach. Null: there is none. */
  dc: number | null
}
/** A scroll whose spell can be written into the book. */
export interface SpellCopy { item: string; spell: string; name: string; level: number }
export interface SpellPage {
  book: string; name: string; level: number
  /** Somebody writes what they know into it. Without that the whole list is there. */
  written: boolean
  /** What holds them, if they are written: `spellbook`, or whatever the class says, such as a familiar. */
  holder: string
  /** No spell was cast today: every change counts at once. */
  fresh: boolean
  plan: SlotPlan[]
  /** Slots that only some spells go into, such as those of a specialist for their school, and how many by level. */
  reserved: { name: string; slots: number[] }[]
  /** By level. */
  slots: SpellSlot[][]
  lines: SpellLine[][]
  copies: SpellCopy[]
  /** Spells of the list that neither stand in the book nor on a scroll. */
  missing: string[]
  /** Names of the cantrips. They are always there, and nothing on the page changes them. */
  always: string[]
}

/** Something somebody can make out of a spell, such as a scroll. `cost`: in copper pieces. `level`: of the slot it takes. */
export interface SpellMake { item: string; name: string; level: number; cost: number; /** Why not now, or null. */ problem: string | null }
/** What somebody knows how to make out of this spell. It takes the lowest slot in which the spell is ready. */
export const makesOf = (state: GameState, content: Content, who: string, book: string, spell: string): SpellMake[] => look(state, content, (w) => {
  const things = makeable(w, who, spell)
  if (things.length === 0) return []
  const casts = castable(w, who).filter((it) => it.book === book && it.spell === spell).sort((a, b) => a.level - b.level)
  const level = (casts.find((it) => it.left > 0) ?? casts[0])?.level ?? 0
  return things.map(({ id: item, name }) => ({ item, name, level, cost: makingCost(w, item), problem: makingProblem(w, who, { book, spell, level, item }) }))
})

const prepares = (book: Book): boolean => book.casting.kind === 'prepared' && highestSlot(book) > 0
/** The books somebody prepares spells in, by id. */
export const preparedBooks = (state: GameState, content: Content, who: string): string[] => (state.creatures[who] && state.creatures[who].progressions.length > 0 ? look(state, content, (w) => spellbooks(w, who).filter(prepares).map((b) => b.id)) : [])
const planIn = (state: GameState, who: string, book: string): SlotPlan[] => withoutCantrips(state.creatures[who]?.spellbooks[book]?.prepared ?? []).map(({ spell, level }) => ({ spell, level }))
function roomFrom(fit: Fit, plan: readonly SlotPlan[], spell: string, level: number): number | null {
  for (let l = level; l < fit.slots.length; l++) if (excess(fit, [...plan, { spell, level: l }], l).by === 0) return l
  return null
}

export function spellPage(state: GameState, content: Content, who: string, id: string): SpellPage | null {
  return look(state, content, (w): SpellPage | null => {
    const book = spellbooks(w, who).find((b) => b.id === id && prepares(b))
    if (!book) return null
    const own = withoutCantrips(state.creatures[who]!.spellbooks[id]?.prepared ?? [])
    const plan = planIn(state, who, id)
    const slots = usefulSlots(book)
    const fit = fitOf(w, who, book)
    const empty = slots.map((_, level) => emptySlots(w, who, book, level))
    const fresh = isFresh(w, who, id)
    const can = preparable(w, who, book)
    const written = readableIn(w, who, book)
    const top = highestSlot(book)
    const copies = !book.casting.written ? [] : Object.values(state.items).flatMap((item): SpellCopy[] => {
      if (!isAtHand(w, who, item)) return []
      const { use, teaches } = content.item(item.base)
      const spell = use && teaches ? listOf(w, book).find((s) => s.spell === use) : undefined
      return !spell || spell.level === 0 || spell.level > top || written.includes(spell.spell) ? [] : [{ item: item.id, spell: spell.spell, name: content.action(spell.spell).name, level: spell.level }]
    }).sort((a, b) => b.level - a.level || (`${a.name} ${a.item}` < `${b.name} ${b.item}` ? -1 : 1)).filter((c, i, all) => all[i - 1]?.spell !== c.spell)
    return {
      book: id, name: bookName(w, id), level: book.level, written: Boolean(book.casting.written), holder: book.casting.written?.in ?? 'spellbook', fresh, plan, copies,
      reserved: fit.reserved.map(({ name, slots }) => ({ name, slots: [...slots] })),
      slots: slots.map((n, level) => {
        const mine = own.filter((p) => p.level === level)
        const full = mine.flatMap((p): SpellSlot[] => Array.from({ length: fit.takes(p.spell) }, (_, i) => ({ spell: p.spell, ready: !p.used, ...(i > 0 ? { more: true } : {}) })))
        const free = Array.from({ length: Math.max(0, n - full.length) }, (_, i): SpellSlot => ({ spell: null, ready: i < empty[level]! }))
        // What is kept for some spells and has none of them yet stands at the end.
        let end = free.length
        for (const { name, slots: kept, has } of fit.reserved) {
          const open = (kept[level] ?? 0) - mine.reduce((sum, p) => sum + (has(p.spell) ? fit.takes(p.spell) : 0), 0)
          for (let i = 0; i < open && end > 0; i++) free[--end]!.only = name
        }
        return [...full, ...free]
      }),
      lines: slots.map((_, level) => can.filter((s) => s.level === level).map(({ spell }): SpellLine => {
        const mine = own.filter((p) => p.spell === spell)
        const goes = roomFrom(fit, plan, spell, level)
        const takes = fit.takes(spell)
        const { name, save } = content.action(spell)
        return { spell, name, level, count: mine.length, ready: mine.filter((p) => !p.used).length, goes, takes, keeps: fit.reserved.flatMap((r, i) => (r.has(spell) ? [i] : [])), atOnce: goes !== null && (fresh || empty[goes]! >= takes), dc: save ? spellDc(w, who, book, spell, 0) : null }
      })),
      missing: book.casting.written ? listOf(w, book).filter((s) => s.level > 0 && !written.includes(s.spell) && !copies.some((c) => c.spell === s.spell)).map((s) => content.action(s.spell).name) : [],
      always: cantripsOf(w, book).map((spell) => content.action(spell).name),
    }
  })
}

// ---- one plan ----

export const lineOf = (page: SpellPage, spell: string | null): SpellLine | null => page.lines.flat().find((l) => l.spell === spell) ?? null
/** Why no more of it fits, or null if there is room. */
export function noRoom({ slots, reserved, lines }: SpellPage, spell: string): string | null {
  const line = lines.flat().find((l) => l.spell === spell)
  if (!line || line.goes !== null) return null
  const own = line.keeps.map((i) => reserved[i]!.name)
  const free = slots.slice(line.level).map((all) => all.filter((s) => s.spell === null))
  if (free.flat().length === 0) return `No slot is free from level ${line.level} on.`
  const right = free.map((all) => all.filter((s) => s.only === undefined || own.includes(s.only)).length)
  if (Math.max(...right) > 0) return `It takes ${line.takes} slots of one level, and nowhere are so many free.`
  return `What is still free is only for ${[...new Set(free.flat().map((s) => s.only))].join(' and ')}.`
}
/** The plan with one more of it, or null if there is no room. */
export function oneMore(page: SpellPage, spell: string): SlotPlan[] | null {
  const goes = lineOf(page, spell)?.goes ?? null
  return goes === null ? null : [...page.plan, { spell, level: goes }]
}
/** The plan with one less: from this level, or else from the highest slot it lies in. Null: there is none. */
export function oneLess({ plan }: SpellPage, spell: string, level?: number): SlotPlan[] | null {
  const mine = plan.filter((p) => p.spell === spell && (level === undefined || p.level === level))
  if (mine.length === 0) return null
  const out = mine.reduce((a, b) => (b.level > a.level ? b : a))
  return plan.filter((p) => p !== out)
}
/** What comes and what goes, spell by spell. */
export function changesTo(now: readonly SlotPlan[], plan: readonly SlotPlan[]): { spell: string; by: number }[] {
  const by = new Map<string, number>()
  for (const { spell } of plan) by.set(spell, (by.get(spell) ?? 0) + 1)
  for (const { spell } of now) by.set(spell, (by.get(spell) ?? 0) - 1)
  return [...by].filter(([, n]) => n !== 0).map(([spell, n]) => ({ spell, by: n })).sort((a, b) => b.by - a.by)
}

// ---- lists for everybody ----

/** By creature, and by book. */
export type SpellPlans = Record<string, Record<string, SlotPlan[]>>
export interface SpellList { name: string; plans: SpellPlans }
export const LONGEST_LIST_NAME = 24
export const MOST_LISTS = 20
const SpellListSchema: z.ZodType<SpellList> = z.object({
  name: z.string().min(1).max(LONGEST_LIST_NAME), plans: z.record(z.string(), z.record(z.string(), z.array(z.object({ spell: z.string(), level: z.number().int().min(0) })))),
})
/** Reads lists that were kept somewhere. What cannot be read is left out. */
export const readSpellLists = (raw: unknown): SpellList[] => (Array.isArray(raw) ? raw.flatMap((it) => { const list = SpellListSchema.safeParse(it); return list.success ? [list.data] : [] }).slice(0, MOST_LISTS) : [])
/** What lies in the slots of these people now. */
export const plansNow = (state: GameState, content: Content, people: readonly string[]): SpellPlans => Object.fromEntries(people.flatMap((who) => {
  const books = preparedBooks(state, content, who)
  return books.length > 0 ? [[who, Object.fromEntries(books.map((book) => [book, planIn(state, who, book)]))]] : []
}))
/** A plan of a list as far as it can be done: what is not in the book, and slots that are not there, are left out. */
export function fitted({ lines, slots, reserved }: SpellPage, plan: readonly SlotPlan[]): SlotPlan[] {
  const own = new Map(lines.flat().map((l) => [l.spell, l]))
  const fit: Fit = { slots: slots.map((s) => s.length), takes: (spell) => own.get(spell)?.takes ?? 1, reserved: reserved.map((r, i) => ({ ...r, has: (spell) => Boolean(own.get(spell)?.keeps.includes(i)) })) }
  const taken: SlotPlan[] = []
  for (const it of plan) {
    const line = own.get(it.spell)
    if (line && line.level <= it.level && excess(fit, [...taken, it], it.level).by === 0) taken.push(it)
  }
  return taken
}

// ---- taking it back ----

/** What one change did: books, scrolls that were used up, things that were made, and what was paid for them. Time goes on while the page is open, so it holds only what belongs to the change. */
export interface SpellStep { books: { who: string; book: string; was: SpellbookState | null; is: SpellbookState }[]; scrolls: ItemState[]; made: ItemState[]; paid: number }
const purse = (state: GameState): number => state.containers[BAG]?.money ?? 0
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
export function stepBetween(before: GameState, after: GameState): SpellStep {
  return {
    books: Object.values(after.creatures).flatMap(({ id, spellbooks: books }) => Object.entries(books).flatMap(([book, is]) => { const was = before.creatures[id]?.spellbooks[book] ?? null; return same(was, is) ? [] : [{ who: id, book, was, is }] })),
    scrolls: Object.values(before.items).filter((it) => !after.items[it.id]),
    made: Object.values(after.items).filter((it) => !before.items[it.id]),
    paid: purse(before) - purse(after),
  }
}
/** The game without that change. Null: something has happened to these books since, such as a spell or a night. */
export function takeBack(state: GameState, { books, scrolls, made, paid }: SpellStep): GameState | null {
  if (state.encounter || !books.every(({ who, book, is }) => same(state.creatures[who]?.spellbooks[book], is)) || scrolls.some((it) => state.items[it.id]) || !made.every((it) => same(state.items[it.id], it))) return null
  const next = structuredClone(state)
  for (const { who, book, was } of books) {
    if (was) next.creatures[who]!.spellbooks[book] = structuredClone(was)
    else delete next.creatures[who]!.spellbooks[book]
  }
  for (const { id } of made) delete next.items[id]
  if (paid !== 0) next.containers[BAG] = { ...next.containers[BAG], money: purse(next) + paid }
  for (const it of scrolls) next.items[it.id] = structuredClone(it)
  return next
}
