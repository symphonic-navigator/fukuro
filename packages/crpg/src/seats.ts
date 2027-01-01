// Who sits where. A thing to sit on has seats, each with a place and a direction. Somebody only says on which one they sit.
import type { Ground } from '@fukuro/world'
import type { FootprintOf, LandOf } from './ground.ts'
import type { Scene, SceneCreature } from './scene.ts'
import type { StoryWorld } from './story.ts'

/** One seat as its thing describes it: its middle in squares, seen from the middle of the thing, its height in feet, and where one looks, in degrees,
 *  0 toward greater y and 90 toward greater x. A landscape counts places from its corner. */
export interface SeatSpec { at: readonly [number, number]; height: number; facing: number }
/** The same in a scene. `prop`: which of the things it belongs to; undefined for one of the landscape. `number` counts from 1. */
export interface PlacedSeat extends SeatSpec { on: string | undefined; number: number; prop?: number }

/** Everything in a scene on which somebody can sit. */
export function seatsIn(scene: Scene, footprintOf: FootprintOf, landOf: LandOf = () => undefined): PlacedSeat[] {
  const land = scene.land === undefined ? undefined : landOf(scene.land)
  return [
    ...scene.props.flatMap((thing, prop) => (footprintOf(thing.asset).seats ?? []).map((seat, i): PlacedSeat => {
      const angle = (thing.turn * Math.PI) / 180
      const [x, y] = [seat.at[0] * thing.scale, seat.at[1] * thing.scale]
      return {
        on: thing.key, prop, number: i + 1, height: seat.height * thing.scale, facing: seat.facing - thing.turn,
        at: [thing.at[0] + x * Math.cos(angle) - y * Math.sin(angle), thing.at[1] + x * Math.sin(angle) + y * Math.cos(angle)],
      }
    })),
    ...Object.entries(land?.seats ?? {}).flatMap(([on, seats]) => seats.map((seat, i): PlacedSeat => ({ ...seat, on, number: i + 1 }))),
  ]
}
const seats = new WeakMap<Ground, readonly PlacedSeat[]>()
export const setSeats = (ground: Ground, all: readonly PlacedSeat[]): void => { seats.set(ground, all) }
/** The seats of a scene whose ground has been built. */
export const seatsOf = (ground: Ground): readonly PlacedSeat[] => seats.get(ground) ?? []
/** The seat an entry means. In a scene of several regions a name can be there twice; then the closer one counts. */
export function seatFor(all: readonly PlacedSeat[], { sits, at: [x, y] }: Pick<SceneCreature, 'sits' | 'at'>): PlacedSeat | undefined {
  if (!sits) return undefined
  const far = ({ at }: PlacedSeat) => Math.hypot(at[0] - x, at[1] - y)
  return all.filter((it) => it.on === sits.on && it.number === sits.seat).sort((a, b) => far(a) - far(b))[0]
}
/** Where somebody sits right now. The world keeps nothing about it: whoever is where the scene has put them, and has nothing to do, sits.
 *  Whoever goes along with the party, walks or fights is on their feet. Whoever only watches a fight stays where they are. */
export function seatOf(world: StoryWorld, scene: Scene, ground: Ground, id: string): PlacedSeat | null {
  const entry = scene.creatures.find((c) => c.sits && world.ids[c.key] === id)
  const place = world.places[id]
  if (!entry || !place || needed(world, id)) return null
  const seat = seatFor(seatsOf(ground), entry)
  return seat && Math.hypot(place.x - seat.at[0], place.y - seat.at[1]) < 1.8 ? seat : null
}
/** Whether somebody sits on the ground right now: the scene says so, they are where it has put them, and have nothing to do. */
export function restsHere(world: StoryWorld, scene: Scene, id: string): boolean {
  const entry = scene.creatures.find((c) => c.rests && world.ids[c.key] === id)
  const place = world.places[id]
  return Boolean(entry && place && !needed(world, id) && Math.hypot(place.x - entry.at[0] - 0.5, place.y - entry.at[1] - 0.5) < 1.8)
}
/** On their feet: whoever walks, fights, goes along with the party, or is not alive. */
const needed = (world: StoryWorld, id: string): boolean =>
  Boolean(world.walks[id]) || world.brawl?.sides[id] !== undefined || (world.game.creatures[id]?.dead ?? true) || world.game.party.some((m) => m.creature === id && m.as !== 'reserve')
/** The movement somebody stays in right now, or null: whoever has gone elsewhere, walks, fights or is dead has stopped. */
export function movementKept(world: StoryWorld, id: string): string | null {
  const it = world.staying?.[id]
  const place = world.places[id]
  if (!it || !place || world.walks[id] || (world.game.creatures[id]?.dead ?? true) || (world.brawl && world.brawl.sides[id] !== undefined)) return null
  return !it.at || Math.hypot(place.x - it.at.x, place.y - it.at.y) < 0.15 ? it.movement : null
}
