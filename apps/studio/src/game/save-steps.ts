// The envelope of a save: scene, bars, portraits, and which game it belongs to. The rules and the story inside of it have versions of their own.
import type { SaveStep, StepTools } from '@fukuro/game'

export type { SaveStep, StepTools }
/** A mod that lies on the game. */
export interface PlayedMod { id: string; name: string; version: string }
export interface PlayedGame { id: string; /** From below to above. */ mods?: readonly PlayedMod[]; /** For people. What counts for steps is how many there are. */ version: string; steps: readonly SaveStep[]; /** The scenes of the game as it is now. */ scene?: StepTools['scene'] }

/** The step at n lifts an envelope of version n. Before there were versions, it was 0. */
const ENVELOPE: SaveStep[] = [
  // The game it belongs to came in.
  (save) => save,
  // A save names the scene the party is in, and carries it only where the game has another one, or none. Older ones have it with them.
  (save) => save,
]
export const NO_GAME: PlayedGame = { id: '', version: '', steps: [] }

/** What goes into a save beside the rest. */
export const stamp = ({ id, version, steps, mods = [] }: Omit<PlayedGame, 'scene'>) => ({ version: ENVELOPE.length, played: { id, version, step: steps.length, ...(mods.length > 0 ? { mods } : {}) } })
/** The mods a save was played with and that are not here now. */
export function missingMods(raw: unknown, { mods = [] }: Pick<PlayedGame, 'mods'>): PlayedMod[] {
  const played = (raw as { played?: { mods?: unknown } } | null)?.played?.mods
  return (Array.isArray(played) ? (played as PlayedMod[]) : []).filter((it) => typeof it?.id === 'string' && !mods.some((mod) => mod.id === it.id)).map(({ id, name, version }) => ({ id, name: String(name ?? id), version: String(version ?? '') }))
}
/** Said before such a save is opened. */
export const missingWords = (mods: readonly PlayedMod[]): string =>
  `This was played with ${mods.map((it) => `"${it.name}" ${it.version}`.trim()).join(' and ')}, which ${mods.length > 1 ? 'are' : 'is'} not here. You can go on without ${mods.length > 1 ? 'them' : 'it'}. What belongs to ${mods.length > 1 ? 'them' : 'it'} is put aside, and comes back with ${mods.length > 1 ? 'them' : 'it'}.`

export type Lifted = { ok: true; save: Record<string, any>; notes: string[] } | { ok: false; problem: string }
/** Brings a save up to date, from old to new only. The one it was given stays as it is. */
export function lift(raw: Record<string, any>, game: PlayedGame, envelope: readonly SaveStep[] = ENVELOPE): Lifted {
  const whole = (value: unknown): number => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : 0)
  const played = (raw['played'] ?? {}) as { id?: unknown; version?: unknown; step?: unknown }
  const from = { envelope: whole(raw['version']), game: whole(played.step) }
  if (game.id && typeof played.id === 'string' && played.id && played.id !== game.id) return { ok: false, problem: `This save belongs to another game (${played.id}).` }
  if (from.envelope > envelope.length || from.game > game.steps.length) return { ok: false, problem: `This save comes from a newer version of the game${typeof played.version === 'string' && played.version ? ` (${played.version})` : ''}. Update the game first.` }
  let save = structuredClone(raw)
  const tools: StepTools = {
    scene: (file) => { if (!game.scene) throw new Error(`there is no scene "${file}"`); return structuredClone(game.scene(file)) },
    rename: (old, now) => rename(save, old, now),
  }
  try {
    for (const step of envelope.slice(from.envelope)) save = step(save, tools)
    const steps = game.steps.slice(from.game)
    // The story lies in the save as text, with the whole world in it. Steps get it as what it is.
    if (steps.length > 0) eachStory(save, (story) => (typeof story === 'string' ? JSON.parse(story) : story))
    for (const step of steps) save = step(save, tools)
    if (steps.length > 0) eachStory(save, (story) => (typeof story === 'string' ? story : JSON.stringify(story)))
  } catch (error) {
    return { ok: false, problem: `This save could not be brought up to date: ${(error as Error).message}` }
  }
  return { ok: true, save: { ...save, ...stamp(game) }, notes: game.steps.length > from.game ? ['The save was brought up to date for this version of the game.'] : [] }
}

/** The story of the game, the one from before the fight that is going on, and the one that fight began with. */
function eachStory(save: Record<string, any>, change: (story: unknown) => unknown): void {
  for (const holder of [save['tale'], save['tale']?.calm, save['tale']?.entry]) if (holder && holder.story !== undefined) holder.story = change(holder.story)
}
function rename(holder: Record<string, any>, old: string, now: string): void {
  for (const [key, value] of Object.entries(holder)) {
    if (value === old) holder[key] = now
    else if (typeof value === 'object' && value !== null) rename(value, old, now)
  }
  if (Array.isArray(holder) || !Object.hasOwn(holder, old)) return
  holder[now] = holder[old]
  delete holder[old]
}
