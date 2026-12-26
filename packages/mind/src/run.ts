// The mind at the table: what a game calls before a fight, after every command, and when it is somebody's turn.
import type { GameEvent, GameState } from '@fukuro/rules'
import { newMinds, type Minds, type Said } from './state.ts'
import { finish, planning, witness, type Table, type Thinking } from './think.ts'

type Told = { minds: Minds; said: Said[] }
const everybody = (state: GameState, thinks: (id: string) => boolean): string[] => (state.encounter?.order ?? []).map((e) => e.creature).filter((id) => state.creatures[id] && thinks(id))

/** The fight has begun: everybody who thinks makes up their mind. */
export const makingUp = (state: GameState, table: Table, thinks: (id: string) => boolean, seed = 1): Thinking<Told> => makeUp(state, { minds: newMinds(seed), said: [] }, table, everybody(state, thinks))
export const makeUpMinds = (state: GameState, table: Table, thinks: (id: string) => boolean, seed = 1): Told => finish(makingUp(state, table, thinks, seed), table.content)
function* makeUp(state: GameState, told: Told, table: Table, who: readonly string[]): Thinking<Told> {
  let { minds, said } = told
  for (const id of who) {
    const next = yield* planning(state, id, minds, table)
    minds = next.minds
    said = [...said, ...next.said]
  }
  return { minds, said }
}
/** Something has happened. Whoever has just finished a turn, or has just come, makes up their mind for the next one. */
export function* goingOn(state: GameState, events: readonly GameEvent[], minds: Minds, table: Table, thinks: (id: string) => boolean, acted: string | null): Thinking<Told> {
  if (!state.encounter || state.encounter.winner !== null) return { minds, said: [] }
  const seen = witness(state, events, minds, table, thinks)
  const joined = events.flatMap((e) => (e.type === 'joined' ? [e.who] : []))
  const done = events.some((e) => e.type === 'turn') && acted !== null ? [acted] : []
  return yield* makeUp(state, seen, table, [...new Set([...done, ...joined])].filter((id) => thinks(id) && state.encounter!.positions[id]))
}
export const goOnThinking = (state: GameState, events: readonly GameEvent[], minds: Minds, table: Table, thinks: (id: string) => boolean, acted: string | null): Told => finish(goingOn(state, events, minds, table, thinks, acted), table.content)
