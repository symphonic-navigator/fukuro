// The envelope of a save: scene, bars, portraits, and which game it belongs to. The rules and the story inside of it have versions of their own.
/** Turns what one version has saved into what the next one would have. It gets a copy and may change it. */
export type SaveStep = (save: Record<string, any>) => Record<string, any>
export interface PlayedGame { id: string; /** For people. What counts for steps is how many there are. */ version: string; steps: readonly SaveStep[] }

/** The step at n lifts an envelope of version n. Before there were versions, it was 0. */
const ENVELOPE: SaveStep[] = [
  // The game it belongs to came in.
  (save) => save,
]
export const NO_GAME: PlayedGame = { id: '', version: '', steps: [] }

/** What goes into a save beside the rest. */
export const stamp = ({ id, version, steps }: PlayedGame) => ({ version: ENVELOPE.length, played: { id, version, step: steps.length } })

export type Lifted = { ok: true; save: Record<string, any>; notes: string[] } | { ok: false; problem: string }
/** Brings a save up to date, from old to new only. The one it was given stays as it is. */
export function lift(raw: Record<string, any>, game: PlayedGame, envelope: readonly SaveStep[] = ENVELOPE): Lifted {
  const whole = (value: unknown): number => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : 0)
  const played = (raw['played'] ?? {}) as { id?: unknown; version?: unknown; step?: unknown }
  const from = { envelope: whole(raw['version']), game: whole(played.step) }
  if (game.id && typeof played.id === 'string' && played.id && played.id !== game.id) return { ok: false, problem: `This save belongs to another game (${played.id}).` }
  if (from.envelope > envelope.length || from.game > game.steps.length) return { ok: false, problem: `This save comes from a newer version of the game${typeof played.version === 'string' && played.version ? ` (${played.version})` : ''}. Update the game first.` }
  let save = structuredClone(raw)
  const steps = [...envelope.slice(from.envelope), ...game.steps.slice(from.game)]
  try {
    for (const step of steps) save = step(save)
  } catch (error) {
    return { ok: false, problem: `This save could not be brought up to date: ${(error as Error).message}` }
  }
  return { ok: true, save: { ...save, ...stamp(game) }, notes: game.steps.length > from.game ? ['The save was brought up to date for this version of the game.'] : [] }
}
