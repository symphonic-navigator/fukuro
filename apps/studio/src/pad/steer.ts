// Where the pointer of the left stick goes, in squares on the ground.
export interface Spot { x: number; y: number }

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
  if (near) return { x: near.x, y: near.y }
  return corner ? { x: Math.round(at.x), y: Math.round(at.y) } : { x: Math.floor(at.x) + 0.5, y: Math.floor(at.y) + 0.5 }
}
export function neighbour(ids: string[], now: string | null, step: 1 | -1): string | null {
  if (ids.length === 0) return null
  const index = now === null ? -1 : ids.indexOf(now)
  if (index < 0) return (step > 0 ? ids[0] : ids.at(-1))!
  return ids[(index + step + ids.length) % ids.length]!
}
