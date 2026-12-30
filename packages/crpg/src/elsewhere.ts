// Scenes the party has left, and what the running game may ask of them. Reads and changes plain data only, so everybody can use it.
import type { GameState } from '@fukuro/rules'
import type { RunState } from './run.ts'
import type { ObjectState, ScenePassage } from './scene.ts'
import type { StoryWorld } from './story.ts'

/** What of the running game belongs to one scene. */
export type OfScene = Pick<RunState, 'places' | 'objects' | 'worn' | 'piles' | 'ids' | 'patrols' | 'watched' | 'errands' | 'spotted' | 'explored' | 'inside' | 'passed' | 'pins'> & Pick<StoryWorld, 'here'>
/** Creatures and things that are not in the running game while nobody is there. */
export type Packed = Pick<GameState, 'creatures' | 'items' | 'containers' | 'instances' | 'zones' | 'secrets'>
/** A scene the party has left. */
export interface LeftPlace {
  /** The clock when they left. Null: they have not been there yet, only the story has changed something. */
  since: number | null
  run: OfScene
  packed: Packed
}

export const NOBODY: OfScene = { places: {}, objects: {}, worn: {}, piles: {}, ids: {}, patrols: {}, watched: 0, errands: {}, spotted: [], explored: null, inside: [], passed: [], pins: [], here: [] }
export const NOTHING: Packed = { creatures: {}, items: {}, containers: {}, instances: {}, zones: {}, secrets: {} }

type Known<T> = Record<string, T>
const mapped = (left: Known<LeftPlace>, change: (one: LeftPlace) => LeftPlace): Known<LeftPlace> => Object.fromEntries(Object.entries(left).map(([scene, one]) => [scene, change(one)]))

// ---- who is where ----

/** Is this creature in a scene the party has left? A hero may wait there. */
export function isElsewhere(world: Pick<StoryWorld, 'left'>, creature: string): boolean {
  for (const scene in world.left) if (world.left[scene]!.run.places[creature]) return true
  return false
}
/** The scene in which somebody waits, by its file, or null. */
export const whereabouts = (world: Pick<StoryWorld, 'left'>, creature: string): string | null => Object.keys(world.left).find((scene) => world.left[scene]!.run.places[creature]) ?? null
/** The story moves somebody who was in another scene: they are not there any more. */
export function fetched(world: StoryWorld, character: string, creature: string | undefined): StoryWorld {
  const there = (one: LeftPlace) => one.run.here.includes(character) || (creature !== undefined && one.run.places[creature] !== undefined)
  if (!Object.values(world.left).some(there)) return world
  return { ...world, march: { ...world.march, alone: world.march.alone.filter((id) => id !== creature) }, left: mapped(world.left, (one) => {
    if (!there(one)) return one
    const { [creature ?? '']: _, ...places } = one.run.places
    return { ...one, run: { ...one.run, places, here: one.run.here.filter((c) => c !== character) } }
  }) }
}
/** A companion who waits in another scene is somebody of that scene from now on. */
export const leftThere = (world: StoryWorld, character: string, creature: string): StoryWorld =>
  ({ ...world, left: mapped(world.left, (one) => (one.run.places[creature] ? { ...one, run: { ...one.run, here: [...one.run.here.filter((c) => c !== character), character] } } : one)) })
/** The story sends somebody to another scene, whether the party has been there or not. They have the place there that the scene gives them. */
export function sendElsewhere(world: StoryWorld, scene: string, character: string, creature: string | undefined): StoryWorld {
  const sent = fetched(world, character, creature)
  const old = sent.left[scene] ?? { since: null, run: NOBODY, packed: NOTHING }
  return { ...sent, here: sent.here.filter((c) => c !== character), left: { ...sent.left, [scene]: { ...old, run: { ...old.run, here: [...old.run.here, character] } } } }
}
/** The story changes a thing in another scene, whether the party has been there or not. */
export function setElsewhere(world: StoryWorld, scene: string, key: string, to: ObjectState): StoryWorld {
  const old = world.left[scene] ?? { since: null, run: NOBODY, packed: NOTHING }
  return { ...world, left: { ...world.left, [scene]: { ...old, run: { ...old.run, objects: { ...old.run.objects, [key]: to } } } } }
}
/** Stands in place of whoever has found a secret, when the story has shown it. */
export const TOLD = 'story'
/** The story shows a hidden thing in another scene, whether the party has been there or not. */
export function showElsewhere(world: StoryWorld, scene: string, key: string): StoryWorld {
  const old = world.left[scene] ?? { since: null, run: NOBODY, packed: NOTHING }
  // Nobody has been there: only "found" counts. The rest comes from the scene once they arrive.
  const secret = old.packed.secrets[key] ?? { id: key, name: '', text: '', at: { x: 0, y: 0, layer: 0 }, side: 'heroes', skill: 'perception', dc: 0, range: 0, found: null, tried: {} }
  return { ...world, left: { ...world.left, [scene]: { ...old, packed: { ...old.packed, secrets: { ...old.packed.secrets, [key]: { ...secret, found: secret.found ?? TOLD } } } } } }
}
/** Does the party know of this way? */
export const passageShown = (passage: ScenePassage, game: GameState): boolean => passage.secret === undefined || (game.secrets[passage.secret]?.found ?? null) !== null
/** Is it open? */
export const passageOpen = (passage: ScenePassage, world: Pick<StoryWorld, 'objects'>): boolean => passage.through === undefined || world.objects[passage.through] === 'open'
