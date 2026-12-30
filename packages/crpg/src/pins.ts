// The player's own waypoints. They belong to the scene they stand in, and are saved with it. A script or a page of a game may set them as well.
import type { Location } from '@fukuro/world'
import type { QuestGoal } from './goals.ts'
import type { StoryWorld } from './story.ts'

export interface Pin {
  /** "pin:1". `following` of the world names a waypoint like a quest. */
  id: string
  at: Location
  /** What the player followed before. They follow it again once they are there, or the waypoint is gone. */
  before: string | null
}
/** So close to one, in squares, somebody is there. */
export const AT_PIN = 1.5

export const pinName = (id: string): string => `Waypoint ${id.slice(4)}`
export const pinOf = (world: Pick<StoryWorld, 'pins'>, id: string | null): Pin | null => world.pins.find((p) => p.id === id) ?? null
/** The closest one to a place on the same floor, no farther than `within` squares. */
export const pinAt = (world: Pick<StoryWorld, 'pins'>, at: Location, within: number): Pin | null =>
  world.pins.map((pin) => ({ pin, far: Math.hypot(pin.at.x - at.x, pin.at.y - at.y) })).filter(({ pin, far }) => pin.at.layer === at.layer && far <= within).sort((a, b) => a.far - b.far)[0]?.pin ?? null

/** Follows a waypoint from now on. */
export function followPin(world: StoryWorld, id: string): StoryWorld {
  if (!pinOf(world, id) || world.following === id) return world
  const before = pinOf(world, world.following)?.before ?? (world.following?.startsWith('pin:') ? null : world.following)
  return { ...world, following: id, pins: world.pins.map((p) => (p.id === id ? { ...p, before } : p)) }
}
/** Back to what the player followed before the waypoint. */
export function leavePin(world: StoryWorld): StoryWorld {
  const pin = pinOf(world, world.following)
  return pin ? { ...world, following: pin.before } : world
}
/** Sets a waypoint and shows the way there at once. */
export function setPin(world: StoryWorld, at: Location): StoryWorld {
  let n = 1
  while (pinOf(world, `pin:${n}`)) n++
  const id = `pin:${n}`
  return followPin({ ...world, pins: [...world.pins, { id, at: { x: at.x, y: at.y, layer: at.layer }, before: null }] }, id)
}
export function dropPin(world: StoryWorld, id: string): StoryWorld {
  const next = world.following === id ? leavePin(world) : world
  return { ...next, pins: next.pins.filter((p) => p.id !== id) }
}
/** What the way leads to, if the player follows a waypoint. */
export function pinGoal(world: Pick<StoryWorld, 'pins' | 'following'>): QuestGoal | null {
  const pin = pinOf(world, world.following)
  return pin && { quest: pin.id, main: false, objective: pin.id, text: '', name: pinName(pin.id), at: pin.at, who: null, passage: null }
}
