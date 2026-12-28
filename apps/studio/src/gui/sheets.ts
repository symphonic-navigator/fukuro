// What the pages of the book are given: data ready to be shown, and orders. Ours and those of a game get it from here, so that both stay the same.
// To hand another page over: docs/cookbook/hand-a-page-over.md
import type { Hero, PageOf, Pages, Person } from '@fukuro/game'
import type { GameState } from '@fukuro/rules'
import { content, type Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'

export function heroOf(state: GameState, person: Person, along: boolean): Hero {
  const creature = state.creatures[person.id]!
  const { dead, effects } = personOf(state, person.id)
  return {
    ...person, dead, along, effects,
    classes: creature.progressions.filter((p) => p.id.startsWith('class.')).map((p) => `${content.progression(p.id).name} ${p.level}`).join(', '),
    kin: creature.ancestry ? content.ancestry(creature.ancestry).name : creature.definition ? content.creature(creature.definition).type : '',
  }
}
/** Everybody who belongs to the player, those along first. Without a story these are the heroes of the fight. */
export function partyOf({ tale, desk, session, backstage }: Studio): Hero[] {
  const { shown } = session!.snapshot
  const people = new Map(backstage.everybody().map((it) => [it.id, it]))
  const roster = tale?.roster ?? []
  const ids: [string, boolean][] = roster.length > 0 ? roster.map(({ id, as }) => [id, as !== 'reserve']) : desk!.party.map((id) => [id, true])
  return ids.filter(([id]) => people.has(id) && shown.creatures[id]).map(([id, along]) => heroOf(shown, people.get(id)!, along)).sort((a, b) => Number(b.along) - Number(a.along))
}

const SHEETS: { [Id in keyof Pages]: (studio: Studio, party: readonly Hero[]) => Pages[Id] } = {
  camp({ tale: open }, party) {
    const tale = open!
    const { roster } = tale
    return {
      data: { people: party.map((p) => ({ ...p, because: roster.find((c) => c.id === p.id)?.because ?? null })), noSwap: tale.swapProblem, noRest: tale.restProblem, canVisit: tale.mayVisit, visiting: tale.visiting },
      orders: { swap: (id) => tale.swap(id), rest: () => tale.rest(), visit: (on) => tale.visit(on) },
    }
  },
}
/** A page we have not handed over yet gets nothing of its own. */
export const sheetOf = (studio: Studio, id: string, party: readonly Hero[]): PageOf<string> =>
  (Object.hasOwn(SHEETS, id) ? SHEETS[id as keyof Pages](studio, party) : { data: {}, orders: {} }) as PageOf<string>
