// The shapes the party walks in: those of the engine, and those the player has made. In squares, seen from whoever goes first: how far back, and how far to the right.
import type { Content } from '@fukuro/rules'
import { groupsOf } from './march.ts'
import type { StoryWorld } from './story.ts'

export type Slot = readonly [back: number, side: number]
/** Places behind the leader for the others. */
export const FORMATIONS: Record<string, { name: string; slots: readonly Slot[] }> = {
  wedge: { name: 'Wedge', slots: [[1.1, -0.9], [1.1, 0.9], [2.2, 0], [2.4, -1.5], [2.4, 1.5], [3.4, -0.8], [3.4, 0.8]] },
  column: { name: 'Column', slots: [[1.1, 0], [2.2, 0], [3.3, 0], [4.4, 0], [5.5, 0], [6.6, 0], [7.7, 0]] },
  line: { name: 'Line', slots: [[0.3, -1.1], [0.3, 1.1], [0.6, -2.2], [0.6, 2.2], [1.2, -3.2], [1.2, 3.2], [2, 0]] },
  guard: { name: 'Guard', slots: [[0.9, -1], [0.9, 1], [1.4, 0], [2.3, -1.1], [2.3, 1.1], [2.8, 0], [3.4, 0]] },
}
/** A shape of the player's own. Everybody has a place in it, in whole squares. */
export interface OwnShape {
  /** "own:1" */
  id: string
  name: string
  /** The shape of the engine it was made from. Whoever joins later finds their place by it. */
  base: string
  at: Record<string, Slot>
}
/** So many of their own the wheel has room for. */
export const OWN_SHAPES = 3
/** So far back, and so far to each side, somebody can be put. */
export const REACH_OF_SHAPE = { back: 6, side: 3 }

/** Where the others stand in a shape of the engine, one after the other. More of them than it has places for go on behind. */
export const placesIn = (formation: string, count: number): Slot[] => {
  const { slots } = FORMATIONS[formation] ?? FORMATIONS['wedge']!
  return Array.from({ length: count }, (_, i) => { const [back, side] = slots[i % slots.length]!; return [back + 3.5 * Math.floor(i / slots.length), side] })
}
type Marching = Pick<StoryWorld, 'march'>
export const ownShape = ({ march }: Marching, id: string): OwnShape | null => march.shapes?.find((it) => it.id === id) ?? null
const key = ([back, side]: Slot): string => `${back} ${side}`

/** Everybody in whole squares. Those without a place of their own get the next free one of the shape it was made from. */
function cellsOf(ids: readonly string[], base: string, at: Readonly<Record<string, Slot>>): Map<string, Slot> {
  const cells = new Map(ids.filter((id) => at[id]).map((id) => [id, at[id]!]))
  const taken = new Set([...cells.values()].map(key))
  const free = (slot: Slot): Slot => { let [back, side]: Slot = [Math.round(slot[0]), Math.round(slot[1]) + 0]; while (taken.has(key([back, side]))) back++; taken.add(key([back, side])); return [back, side] }
  const [first, ...rest] = ids
  if (first !== undefined && !cells.has(first)) cells.set(first, free([0, 0]))
  placesIn(base, rest.length).forEach((slot, i) => { if (!cells.has(rest[i]!)) cells.set(rest[i]!, free(slot)) })
  return cells
}
/** Where everybody stands, whoever goes first at 0, 0. In a shape of the player's own they change places with whoever is at the front there. */
export function standing(world: Marching, ids: readonly string[], formation = world.march.formation): Slot[] {
  const own = ownShape(world, formation)
  if (!own) return ids.length === 0 ? [] : [[0, 0], ...placesIn(formation, ids.length - 1)]
  const cells = cellsOf(ids, own.base, own.at)
  const front = [...cells].sort(([, a], [, b]) => a[0] - b[0] || Math.abs(a[1]) - Math.abs(b[1]))[0]
  if (!front) return []
  const [head] = ids
  cells.set(front[0], cells.get(head!)!)
  cells.set(head!, front[1])
  return ids.map((id) => { const [back, side] = cells.get(id)!; return [back - front[1][0], side - front[1][1]] })
}
/** All who have a place in the shape: those who walk together, and then those on their own, who come back to it. Whoever goes first comes first. */
export function lineup(world: StoryWorld, content: Content): string[] {
  const { main, lone } = groupsOf(world, content)
  return [...(main?.members ?? []), ...lone.flatMap((group) => group.members)]
}

export interface ShapeNow { id: string; name: string; own: boolean; /** Behind whoever goes first. */ slots: readonly Slot[] }
/** Those of the engine, and then the player's own. */
export function shapesOf(world: Marching): ShapeNow[] {
  return [
    ...Object.entries(FORMATIONS).map(([id, { name, slots }]) => ({ id, name, own: false, slots })),
    ...(world.march.shapes ?? []).map(({ id, name, at }) => ({ id, name, own: true, slots: standing(world, Object.keys(at), id).filter(([back, side]) => back !== 0 || side !== 0) })),
  ]
}

const FULL = `The wheel has room for ${OWN_SHAPES} shapes of your own. Delete one first`
/** A copy of the shape that is on, for the player to change. It is on from now on. Says why there can be none. */
export function copyShape(world: StoryWorld, content: Content): StoryWorld | string {
  const { march } = world
  const shapes = march.shapes ?? []
  if (shapes.length >= OWN_SHAPES) return FULL
  const old = ownShape(world, march.formation)
  const base = old?.base ?? (FORMATIONS[march.formation] ? march.formation : 'wedge')
  const ids = lineup(world, content)
  const cells = old ? new Map(standing(world, ids).map((at, i) => [ids[i]!, at])) : cellsOf(ids, base, {})
  let n = 1
  while (shapes.some((it) => it.id === `own:${n}`)) n++
  const plain = `Our ${FORMATIONS[base]!.name.toLowerCase()}`
  let name = plain
  for (let i = 2; shapes.some((it) => it.name === name); i++) name = `${plain} ${i}`
  const shape: OwnShape = { id: `own:${n}`, name, base, at: { ...old?.at, ...Object.fromEntries(cells) } }
  return { ...world, march: { ...march, shapes: [...shapes, shape], formation: shape.id } }
}
/** Puts somebody somewhere else. Whoever stands there changes places with them. In a shape of the engine a copy becomes the player's own. Says why it cannot be. */
export function standAt(world: StoryWorld, content: Content, who: string, [back, side]: Slot): StoryWorld | string {
  const ids = lineup(world, content)
  if (!ids.includes(who)) return 'they are not here'
  if (who === ids[0]) return 'whoever goes first stands at the front'
  if (![back, side].every(Number.isInteger) || back < 0 || back > REACH_OF_SHAPE.back || Math.abs(side) > REACH_OF_SHAPE.side) return 'that is too far away'
  if (back === 0 && side === 0) return 'that is the place of whoever goes first'
  const next = ownShape(world, world.march.formation) ? world : copyShape(world, content)
  if (typeof next === 'string') return next
  const now = Object.fromEntries(standing(next, ids).map((at, i) => [ids[i]!, at]))
  const other = ids.find((id) => id !== who && key(now[id]!) === key([back, side]))
  if (other) now[other] = now[who]!
  now[who] = [back, side]
  const { march } = next
  return { ...next, march: { ...march, shapes: march.shapes!.map((it) => (it.id === march.formation ? { ...it, at: { ...it.at, ...now } } : it)) } }
}
/** Deletes one of the player's own. If it was on, the shape it was made from takes over. */
export function dropShape(world: StoryWorld, id: string): StoryWorld | string {
  const own = ownShape(world, id)
  if (!own) return 'this one stays'
  const { march } = world
  return { ...world, march: { ...march, shapes: march.shapes!.filter((it) => it !== own), formation: march.formation === id ? own.base : march.formation } }
}
