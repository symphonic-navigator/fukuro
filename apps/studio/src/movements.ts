// The movements of a game: those of the engine, which are for every game, and its own. Its own go first where both have the same name.
import { EXPRESSIONS } from '@fukuro/body'
import { movesFor, readLibrary, readUses, RESERVED, writeMoves, type Library, type Moves, type Recordings, type Uses } from '@fukuro/movement'

/** The faces that a line can name with "mood". */
export const MOODS: string[] = EXPRESSIONS.map((it) => it.id)

export type Scope = 'every' | 'game'
export interface MovementFiles { every: Readonly<Record<string, string>>; game: Readonly<Record<string, string>> | null }
export interface Repertoire {
  all: Library
  /** Where each one lies. */
  scopes: Readonly<Record<string, Scope>>
  /** Who uses what. Each game has its own. */
  uses: Uses
  problems: string[]
}
const movementsOf = (files: Readonly<Record<string, string>>) => Object.fromEntries(Object.entries(files).filter(([id]) => !RESERVED.has(id)))
export function readRepertoire({ every, game }: MovementFiles, recordings: Recordings | null = null): Repertoire {
  const [shared, own] = [movementsOf(every), movementsOf(game ?? {})]
  const { all, problems } = readLibrary({ ...shared, ...own }, recordings)
  const { uses, problems: wrong } = readUses((game ?? every)['uses'] ?? '{}', all)
  // Nothing for every game may lean on something that only one game has.
  const loose = Object.entries(all).flatMap(([id, { follows }]) => (!own[id] && follows && own[follows] && !shared[follows] ? [`${id}: it is for every game, but follows "${follows}", which only this game has`] : []))
  return { all, uses, scopes: Object.fromEntries(Object.keys(all).map((id) => [id, own[id] ? 'game' : 'every'])), problems: [...problems, ...loose, ...wrong] }
}

/** There is no movement of this name, in a sentence. */
export function unknownMovement(name: string, all: Library): string | null {
  return Object.hasOwn(all, name) ? null : `There is no movement called "${name}". There are: ${Object.keys(all).sort().join(', ')}.`
}

// What figures look at while a game runs. A change gets another number, so that everybody is built anew.
let now: { uses: Uses; at: number } = { uses: {}, at: 0 }
export const setUses = (uses: Uses): void => { now = { uses, at: now.at + 1 } }
/** The words of a look for somebody: what they have been given goes before what their kind and everybody does. */
export function movesOf(figure: string | undefined, name: string, given: Moves): { moves?: string; movesAt?: number } {
  const moves = movesFor(now.uses, figure, name)
  const line = writeMoves({ ...moves, ...given })
  return line ? { moves: line, movesAt: now.at } : {}
}
