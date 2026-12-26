// The mind at the table: what a game calls before a fight, after every command, and when it is somebody's turn.
import type { GameEvent, GameState } from '@fukuro/rules'
import { newMinds, type Minds, type Said } from './state.ts'
import { plan, witness, type Table } from './think.ts'

type Told = { minds: Minds; said: Said[] }
const everybody = (state: GameState, thinks: (id: string) => boolean): string[] => (state.encounter?.order ?? []).map((e) => e.creature).filter((id) => state.creatures[id] && thinks(id))

/** The fight has begun: everybody who thinks makes up their mind. */
export function makeUpMinds(state: GameState, table: Table, thinks: (id: string) => boolean, seed = 1): Told {
  return makeUp(state, { minds: newMinds(seed), said: [] }, table, everybody(state, thinks))
}
function makeUp(state: GameState, told: Told, table: Table, who: readonly string[]): Told {
  return who.reduce((all, id): Told => { const next = plan(state, id, all.minds, table); return { minds: next.minds, said: [...all.said, ...next.said] } }, told)
}
/** Something has happened. Whoever has just finished a turn, or has just come, makes up their mind for the next one. */
export function goOnThinking(state: GameState, events: readonly GameEvent[], minds: Minds, table: Table, thinks: (id: string) => boolean, acted: string | null): Told {
  if (!state.encounter || state.encounter.winner !== null) return { minds, said: [] }
  const seen = witness(state, events, minds, table, thinks)
  const joined = events.flatMap((e) => (e.type === 'joined' ? [e.who] : []))
  const done = events.some((e) => e.type === 'turn') && acted !== null ? [acted] : []
  return makeUp(state, seen, table, [...new Set([...done, ...joined])].filter((id) => thinks(id) && state.encounter!.positions[id]))
}
