// Where the pointer of the left stick goes, in squares on the ground.
export interface Spot { x: number; y: number; /** Of the floor, in feet. Left out: whatever floor is there. */ height?: number }

/** Moves by the stick as seen on the screen: up is away from the camera. */
export function glide(at: Spot, stick: { x: number; y: number }, yaw: number, reach: number, [width, height]: [number, number]): Spot {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)]
  const inside = (value: number, size: number) => Math.min(size, Math.max(0, value))
  return { x: inside(at.x + (stick.x * cos + stick.y * sin) * reach, width), y: inside(at.y + (stick.y * cos - stick.x * sin) * reach, height) }
}
/** The middle of the picture stays until the pointer is farther away than `radius`, then it is pulled along. */
export function follow(middle: Spot, pointer: Spot, radius: number): Spot {
  const [dx, dy] = [pointer.x - middle.x, pointer.y - middle.y]
  const far = Math.hypot(dx, dy)
  if (far <= radius) return middle
  const share = (far - radius) / far
  return { x: middle.x + dx * share, y: middle.y + dy * share }
}
/** The closest thing that draws a pointer to itself. */
export function drawn<T extends Spot & { reach: number }>(at: Spot, things: readonly T[]): T | null {
  const far = (c: Spot) => Math.hypot(c.x - at.x, c.y - at.y)
  return things.filter((c) => far(c) <= c.reach).sort((a, b) => far(a) - far(b))[0] ?? null
}
/** Where a pointer comes to rest: on a creature close by, on a corner between squares, or in the middle of a square. */
export function settle(at: Spot, creatures: (Spot & { reach: number })[], corner: boolean): Spot {
  const near = drawn(at, creatures)
  if (near) return { x: near.x, y: near.y, ...(near.height === undefined ? {} : { height: near.height }) }
  return corner ? { x: Math.round(at.x), y: Math.round(at.y) } : { x: Math.floor(at.x) + 0.5, y: Math.floor(at.y) + 0.5 }
}
/** Whoever is next in a direction of the screen. What lies aside counts more than what is far. */
export function towards<T extends Spot>(from: Spot, all: readonly T[], way: 'up' | 'down' | 'left' | 'right'): T | null {
  const [ax, ay] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[way] as [number, number]
  const cost = ({ x, y }: Spot) => { const [dx, dy] = [x - from.x, y - from.y]; const along = dx * ax + dy * ay; return along < 6 ? Infinity : along + 2 * Math.abs(dx * ay - dy * ax) }
  return all.reduce<T | null>((best, it) => (cost(it) < (best ? cost(best) : Infinity) ? it : best), null)
}
export function neighbour(ids: string[], now: string | null, step: 1 | -1): string | null {
  if (ids.length === 0) return null
  const index = now === null ? -1 : ids.indexOf(now)
  if (index < 0) return (step > 0 ? ids[0] : ids.at(-1))!
  return ids[(index + step + ids.length) % ids.length]!
}
/** The thumb still pushes the stick for what it did before. Only a rest or a clear turn, more than an eighth of a circle, is meant for something new. */
export const carries = (from: Spot, now: Spot): boolean => {
  const length = Math.hypot(now.x, now.y)
  return length > 0 && now.x * from.x + now.y * from.y > Math.SQRT1_2 * length * Math.hypot(from.x, from.y)
}
/** How fast a text goes by that leaves nothing to choose, from -1 (up) to 1: with either stick, or with the cross. */
export const reads = ({ left, right, held }: { left: Spot; right: Spot; held: ReadonlySet<string> }): number =>
  right.y || (Math.abs(left.y) > Math.abs(left.x) ? left.y : 0) || Number(held.has('down')) - Number(held.has('up'))
