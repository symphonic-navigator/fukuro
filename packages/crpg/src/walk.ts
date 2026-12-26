// Walking outside of a fight: a way around walls and people, and places for those who follow.
import type { BattleMap } from '@fukuro/rules'

export interface Square { x: number; y: number }
export const squareKey = ({ x, y }: Square): string => `${x},${y}`
export const squaresApart = (a: Square, b: Square): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const

/** The squares nobody can walk on. `others` are people who stand in the way. */
export function closedSquares(map: BattleMap, others: Iterable<Square> = []): Set<string> {
  return new Set([...map.walls, ...map.obstacles, ...[...others].map(squareKey)])
}
/** Everything that can be reached from a square, with the length of the way and the step before. The start counts even if it is closed. */
export function reachable(map: BattleMap, from: Square, closed: ReadonlySet<string>): Map<string, { at: Square; far: number; before: string | null }> {
  const rough = new Set(map.difficult)
  const found = new Map([[squareKey(from), { at: { x: from.x, y: from.y }, far: 0, before: null as string | null }]])
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < map.width && y < map.height && !closed.has(`${x},${y}`)
  const queue: { key: string; far: number }[] = [{ key: squareKey(from), far: 0 }]
  while (queue.length > 0) {
    let next = 0
    for (let i = 1; i < queue.length; i++) if (queue[i]!.far < queue[next]!.far) next = i
    const [{ key, far }] = queue.splice(next, 1) as [{ key: string; far: number }]
    const here = found.get(key)!
    if (far > here.far) continue
    for (const [dx, dy] of WAYS) {
      const to = { x: here.at.x + dx, y: here.at.y + dy }
      // Nobody squeezes through between two corners.
      if (!open(to.x, to.y) || (dx !== 0 && dy !== 0 && (!open(here.at.x + dx, here.at.y) || !open(here.at.x, here.at.y + dy)))) continue
      const long = far + Math.hypot(dx, dy) * (rough.has(squareKey(to)) ? 2 : 1)
      const known = found.get(squareKey(to))
      if (known && known.far <= long + 1e-9) continue
      found.set(squareKey(to), { at: to, far: long, before: key })
      queue.push({ key: squareKey(to), far: long })
    }
  }
  return found
}
/** The way to a square that was reached, without the start. */
export function wayTo(reached: ReturnType<typeof reachable>, to: Square): Square[] {
  const way: Square[] = []
  for (let at = reached.get(squareKey(to)); at && at.before !== null; at = reached.get(at.before)) way.unshift(at.at)
  return way
}

export interface Walk { who: string; way: Square[]; to: Square }
/**
 * Everybody walks: the first one to the goal, or as close to it as possible, the others to free places around.
 * `within`: how many squares away is close enough, for somebody to talk to or something to open.
 */
export function walkTogether(map: BattleMap, who: { id: string; at: Square }[], goal: Square, options: { others?: Iterable<Square>; within?: number } = {}): Walk[] | null {
  const [first, ...rest] = who
  if (!first) return null
  const { others = [], within = 0 } = options
  const closed = closedSquares(map, others)
  const reached = reachable(map, first.at, closed)
  const places = [...reached.values()]
  // Nobody walks around a counter to talk to whoever stands behind it.
  const low = new Set(map.obstacles)
  const apart = (at: Square) => {
    const far = squaresApart(at, goal)
    const [x, y] = [(at.x + goal.x) / 2, (at.y + goal.y) / 2]
    return within === 1 && far === 2 && (low.has(`${Math.floor(x)},${Math.floor(y)}`) && low.has(`${Math.ceil(x)},${Math.ceil(y)}`)) ? 1 : far
  }
  let best: (typeof places)[number] | undefined
  for (const place of places) {
    const [now, old] = [Math.max(within, apart(place.at)), best ? Math.max(within, apart(best.at)) : Infinity]
    if (now < old || (now === old && place.far < best!.far - 1e-9)) best = place
  }
  // A place to talk may be across a counter, but not on the other side of the house.
  if (!best || (within > 0 && squaresApart(best.at, goal) > within + 2)) return null
  const taken = new Set([squareKey(best.at)])
  const walks: Walk[] = [{ who: first.id, way: wayTo(reached, best.at), to: best.at }]
  if (walks[0]!.way.length === 0) return walks
  const around = reachable(map, best.at, closed)
  const near = [...around.values()].sort((a, b) => a.far - b.far)
  for (const { id, at } of rest) {
    const mine = reachable(map, at, closed)
    // Behind the first one: free places near the goal, and of these the closest one to me.
    const free = near.filter((p) => !taken.has(squareKey(p.at)) && mine.has(squareKey(p.at)))
    const ring = free.filter((p) => p.far <= (free[0]?.far ?? 0) + 1.5)
    const place = ring.reduce<(typeof ring)[number] | undefined>((a, b) => (a && mine.get(squareKey(a.at))!.far <= mine.get(squareKey(b.at))!.far ? a : b), undefined)
    const to = place?.at ?? { x: at.x, y: at.y }
    taken.add(squareKey(to))
    walks.push({ who: id, way: wayTo(mine, to), to })
  }
  return walks
}
/** The closest free square, for somebody who arrives. */
export function freeNear(map: BattleMap, at: Square, others: Iterable<Square> = []): Square {
  const closed = closedSquares(map, others)
  if (!closed.has(squareKey(at))) return { x: at.x, y: at.y }
  let best: Square | null = null
  for (let x = 0; x < map.width; x++) for (let y = 0; y < map.height; y++) {
    if (!closed.has(`${x},${y}`) && (!best || Math.hypot(x - at.x, y - at.y) < Math.hypot(best.x - at.x, best.y - at.y))) best = { x, y }
  }
  return best ?? { x: at.x, y: at.y }
}
