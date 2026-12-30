// Who uses which movement, and for what. In a look it is one line of plain text: "idle look-around, walk stroll".

/** What figures do. They are the names of poses in `packages/render`. */
export const POSES: readonly string[] = ['idle', 'walk', 'run', 'talk', 'crouch', 'sneak', 'swing', 'shoot', 'cast', 'hurt', 'dodge']
/** What no body has a recording for. Whoever has been given nothing else takes the movement of the same name. */
export const WRITTEN: Moves = { crouch: 'crouch', sneak: 'sneak' }
/** What figures do, and which movement is for it. */
export type Moves = Readonly<Record<string, string>>
/** For everybody, for all figures of a kind, or for one person, by name. */
export type Uses = Readonly<Record<string, Moves>>
export const EVERYBODY = 'everybody'

export const readMoves = (text: unknown): Moves =>
  typeof text !== 'string' ? {} : Object.fromEntries(text.split(',').map((it) => it.trim().split(/\s+/)).filter((it): it is [string, string] => it.length === 2 && it[0] !== ''))
export const writeMoves = (moves: Moves): string => Object.entries(moves).map(([pose, id]) => `${pose} ${id}`).join(', ')
/** All of them for one figure. The later ones go first: a person before their kind, and that before everybody. */
export const movesFor = (uses: Uses, ...names: readonly (string | undefined)[]): Moves => Object.assign({}, uses[EVERYBODY], ...names.map((name) => (name === undefined ? {} : uses[name] ?? {}))) as Moves
/** Gives somebody a movement for a pose, or with null takes it away. */
export function use(uses: Uses, who: string, pose: string, id: string | null): Uses {
  const { [pose]: _, ...rest } = uses[who] ?? {}
  const moves = id === null ? rest : { ...rest, [pose]: id }
  const { [who]: __, ...others } = uses
  return Object.keys(moves).length === 0 ? others : { ...others, [who]: moves }
}
