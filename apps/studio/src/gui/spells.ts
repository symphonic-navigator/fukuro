// The page of spells, ready to be shown: slots, what can go into them, scrolls to copy, and the lists. What the buttons do: game/spells.ts.
import { coins, LONGEST_LIST_NAME, lineOf, makesOf, noRoom, type SpellLine, type SpellPage } from '@fukuro/crpg'
import type { FactSheet, Pages } from '@fukuro/game'
import { cantripsOf, castable, look, spellbooks, spellLevelIn, type Content, type GameState } from '@fukuro/rules'
import { actionFacts } from './action-facts.ts'
import { symbolOfAction } from '../game/symbols.ts'
import type { Studio } from '../studio.ts'

const SAVES = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' }
const signOf = (content: Content, id: string) => ({ id, name: content.action(id).name, ...symbolOfAction(content.action(id), content) })
/** By level, the highest on top. */
const fromTop = <T,>(levels: readonly T[][]): { level: number; all: T[] }[] => levels.map((all, level) => ({ level, all })).filter((l) => l.all.length > 0).reverse()

function factsOf(content: Content, id: string, level: number, line: Pick<SpellLine, 'dc'> | null, state: GameState, who: string, book: string | null): FactSheet {
  const { name, text, spell, save } = content.action(id)
  return {
    name, line: `Level ${level}`, text: text ?? '', ...symbolOfAction(content.action(id), content), problem: null,
    facts: [{ name: 'School', value: spell!.school.replace(/^./, (c) => c.toUpperCase()) }, ...(save && line?.dc ? [{ name: save.harmless ? 'Save (harmless)' : 'Save', value: `${SAVES[save.type]} ${line.dc}${save.harmless ? '' : ` ${{ negates: 'negates', half: 'for half', partial: 'partly' }[save.effect]}`}` }] : []), ...look(state, content, (w) => actionFacts(w, content.action(id), who, spellbooks(w, who).find((b) => b.id === book)?.casterLevel ?? 1)).map(([name, value]) => ({ name, value }))],
  }
}
/** Those who prepare nothing: what they can cast at any time, and how often today. */
function knownOf(content: Content, state: GameState, who: string) {
  return look(state, content, (w) => {
    const casts = castable(w, who)
    return spellbooks(w, who).filter((book) => book.casting.kind === 'spontaneous').map((book) => {
      const mine = casts.filter((it) => it.book === book.id && it.level > 0 && it.level === spellLevelIn(w, book, it.spell))
      const levels = book.slots.map((of, level) => ({ level, of, left: Math.max(0, of - (w.creature(who).spellbooks[book.id]?.spent[level] ?? 0)), casts: mine.filter((it) => it.level === level) }))
      return { id: book.id, name: content.progression(book.id).name, levels: levels.filter((it) => it.level > 0 && (it.of > 0 || it.casts.length > 0)).reverse(), always: cantripsOf(w, book).map((id) => content.action(id).name) }
    })
  })
}
export function spellsOf({ desk: open, session }: Studio): Pages['spells'] {
  const desk = open!
  const { spells } = desk
  const page: SpellPage | null = spells.page
  const { content, snapshot: { shown } } = session!
  const signed = (id: string) => signOf(content, id)
  const levels = fromTop(page?.lines ?? [])
  const known = page ? [] : knownOf(content, shown, desk.selected!)
  const casts = known.flatMap((book) => book.levels.flatMap((l) => l.casts))
  const ids = page ? [...page.copies.map((c) => c.item), ...levels.flatMap((l) => l.all.map((it) => it.spell))] : casts.map((it) => it.spell)
  const now = desk.chosen !== null && ids.includes(desk.chosen) ? desk.chosen : ids[0] ?? null
  const cast = casts.find((it) => it.spell === now)
  const line = page ? lineOf(page, now) : null
  const scroll = page?.copies.find((c) => c.item === now)
  const from = line ? { book: page!.book, spell: line.spell } : cast ? { book: cast.book, spell: cast.spell } : null
  const makes = from ? makesOf(shown, content, desk.selected!, from.book, from.spell) : []
  return {
    data: {
      book: page && { id: page.book, name: page.name }, books: spells.booksOf(desk.selected!).map((id) => ({ id, name: content.progression(id).name })), written: page?.written ?? false, holder: page?.holder ?? 'spellbook', fresh: page?.fresh ?? true, problem: spells.problem,
      slots: fromTop(page?.slots ?? []).map(({ level, all }) => ({ level, slots: all.map(({ spell, ready, more = false, only = null }) => ({ spell: spell === null ? null : signed(spell), ready, more, only })) })),
      levels: levels.map(({ level, all }) => ({ level, spells: all.map(({ spell, count, ready, goes, atOnce, takes }) => ({ ...signed(spell), level, count, ready, goes, atOnce, takes, full: noRoom(page!, spell) })) })),
      scrolls: (page?.copies ?? []).map(({ item, spell, name, level }) => ({ ...signed(spell), id: item, name, level })), missing: page?.missing ?? [], always: page?.always ?? [],
      known: known.map(({ levels, ...book }) => ({ ...book, levels: levels.map(({ casts, ...level }) => ({ ...level, spells: casts.map((it) => signed(it.spell)) })) })),
      now, about: line ? factsOf(content, line.spell, line.level, line, shown, desk.selected!, page!.book) : scroll ? factsOf(content, scroll.spell, scroll.level, null, shown, desk.selected!, page!.book) : cast ? factsOf(content, cast.spell, cast.level, cast, shown, desk.selected!, cast.book) : null, makes: makes.map(({ item, name, cost, problem }) => ({ id: item, name, price: coins(cost, content), because: spells.problem ?? (problem && `${problem.replace(/^./, (c) => c.toUpperCase())}.`) })), canUndo: spells.canUndo, said: spells.said, people: spells.people.map((who) => shown.creatures[who]!.name),
      plans: !spells.listing ? null : spells.lists.map(({ name }, i) => ({ name, people: spells.differences(i).map(({ who, name: whose, changes }) => ({ id: who, name: whose, changes: changes.map(({ spell, by }) => ({ ...signed(spell), by })) })) })),
      naming: spells.naming !== null && spells.lists[spells.naming] ? { plan: spells.naming, name: spells.lists[spells.naming]!.name, longest: LONGEST_LIST_NAME } : null,
    },
    orders: {
      openBook: (id) => spells.turnBook(id), press: (id) => spells.press(id), more: (id) => spells.more(id), less: (id, level) => spells.less(id, level), make: (id) => { const it = makes.find((m) => m.item === id); if (it) spells.make({ ...from!, level: it.level, item: id }) }, undo: () => spells.undo(), openPlans: (on) => spells.open(on),
      take: (i) => spells.take(i), keep: (i) => spells.keep(i ?? null), name: (i) => spells.name(i), remove: (i) => spells.remove(i), rename: (name) => (name === null || spells.naming === null ? spells.name(null) : spells.rename(spells.naming, name)),
    },
  }
}
