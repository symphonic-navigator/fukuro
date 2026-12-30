// The page of spells, ready to be shown: slots, what can go into them, scrolls to copy, and the lists. What the buttons do: game/spells.ts.
import { LONGEST_LIST_NAME, lineOf, type SpellLine, type SpellPage } from '@fukuro/crpg'
import type { FactSheet, Pages } from '@fukuro/game'
import { look, spellbooks, type Content, type GameState } from '@fukuro/rules'
import { actionFacts } from './action-facts.ts'
import { symbolOfAction } from '../game/symbols.ts'
import type { Studio } from '../studio.ts'

const SAVES = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' }
const signOf = (content: Content, id: string) => ({ id, name: content.action(id).name, ...symbolOfAction(content.action(id), content) })
/** By level, the highest on top. */
const fromTop = <T,>(levels: readonly T[][]): { level: number; all: T[] }[] => levels.map((all, level) => ({ level, all })).filter((l) => l.all.length > 0).reverse()

function factsOf(content: Content, id: string, level: number, line: SpellLine | null, state: GameState, who: string, book: string | null): FactSheet {
  const { name, text, spell, save } = content.action(id)
  return {
    name, line: `Level ${level}`, text: text ?? '', ...symbolOfAction(content.action(id), content), problem: null,
    facts: [{ name: 'School', value: spell!.school.replace(/^./, (c) => c.toUpperCase()) }, ...(save && line?.dc ? [{ name: save.harmless ? 'Save (harmless)' : 'Save', value: `${SAVES[save.type]} ${line.dc}${save.harmless ? '' : ` ${{ negates: 'negates', half: 'for half', partial: 'partly' }[save.effect]}`}` }] : []), ...look(state, content, (w) => actionFacts(w, content.action(id), who, spellbooks(w, who).find((b) => b.id === book)?.casterLevel ?? 1)).map(([name, value]) => ({ name, value }))],
  }
}
export function spellsOf({ desk: open, session }: Studio): Pages['spells'] {
  const desk = open!
  const { spells } = desk
  const page: SpellPage | null = spells.page
  const { content, snapshot: { shown } } = session!
  const signed = (id: string) => signOf(content, id)
  const levels = fromTop(page?.lines ?? [])
  const ids = page ? [...page.copies.map((c) => c.item), ...levels.flatMap((l) => l.all.map((it) => it.spell))] : []
  const now = desk.chosen !== null && ids.includes(desk.chosen) ? desk.chosen : ids[0] ?? null
  const line = page ? lineOf(page, now) : null
  const scroll = page?.copies.find((c) => c.item === now)
  return {
    data: {
      book: page && { id: page.book, name: page.name }, books: spells.booksOf(desk.selected!).map((id) => ({ id, name: content.progression(id).name })), written: page?.written ?? false, fresh: page?.fresh ?? true, problem: spells.problem,
      slots: fromTop(page?.slots ?? []).map(({ level, all }) => ({ level, slots: all.map(({ spell, ready }) => ({ spell: spell === null ? null : signed(spell), ready })) })),
      levels: levels.map(({ level, all }) => ({ level, spells: all.map(({ spell, count, ready, goes, atOnce }) => ({ ...signed(spell), level, count, ready, goes, atOnce })) })),
      scrolls: (page?.copies ?? []).map(({ item, spell, name, level }) => ({ ...signed(spell), id: item, name, level })), missing: page?.missing ?? [], always: page?.always ?? [],
      now, about: line ? factsOf(content, line.spell, line.level, line, shown, desk.selected!, page!.book) : scroll ? factsOf(content, scroll.spell, scroll.level, null, shown, desk.selected!, page!.book) : null, canUndo: spells.canUndo, said: spells.said, people: spells.people.map((who) => shown.creatures[who]!.name),
      plans: !spells.listing ? null : spells.lists.map(({ name }, i) => ({ name, people: spells.differences(i).map(({ who, name: whose, changes }) => ({ id: who, name: whose, changes: changes.map(({ spell, by }) => ({ ...signed(spell), by })) })) })),
      naming: spells.naming !== null && spells.lists[spells.naming] ? { plan: spells.naming, name: spells.lists[spells.naming]!.name, longest: LONGEST_LIST_NAME } : null,
    },
    orders: {
      openBook: (id) => spells.turnBook(id), press: (id) => spells.press(id), more: (id) => spells.more(id), less: (id, level) => spells.less(id, level), undo: () => spells.undo(), openPlans: (on) => spells.open(on),
      take: (i) => spells.take(i), keep: (i) => spells.keep(i ?? null), name: (i) => spells.name(i), remove: (i) => spells.remove(i), rename: (name) => (name === null || spells.naming === null ? spells.name(null) : spells.rename(spells.naming, name)),
    },
  }
}
