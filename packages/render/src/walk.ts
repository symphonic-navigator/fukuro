// The rules walk from square to square; figures walk in curves.
import type { Point2 } from './view.ts'

const PIECES = 8
export interface Way { length: number; /** The place after a distance, and which way it goes on from there. */ at(distance: number): Point2 & { dx: number; dy: number } }

/** How long a walk usually takes, in seconds for one square. */
const USUAL = 0.16
/** How long a person takes for one square. Whoever is nimbler by nature, such as a wolf, stays ahead of them at any pace. */
const PERSON = 0.32
/** Seconds for one square. `own`: what the figure takes by nature. `pace`: squares in a second for everybody, or null, and each takes its own time. */
export function secondsASquare(own: number | undefined, pace: number | null): number {
  return pace === null ? (own ?? USUAL) : Math.min(1, (own ?? PERSON) / PERSON) / pace
}
/** Rounds every corner between the middles of two steps. The curve never leaves the triangle of a corner, so it comes no closer to a wall than the squares allow. */
export function smoothWay(points: Point2[]): Way {
  const line: Point2[] = [points[0]!]
  for (let i = 1; i < points.length - 1; i++) {
    const [from, corner, next] = [line.at(-1)!, points[i]!, points[i + 1]!]
    const to = i === points.length - 2 ? next : { x: (corner.x + next.x) / 2, y: (corner.y + next.y) / 2 }
    for (let k = 1; k <= PIECES; k++) {
      const t = k / PIECES
      const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t]
      line.push({ x: a * from.x + b * corner.x + c * to.x, y: a * from.y + b * corner.y + c * to.y })
    }
  }
  if (points.length === 2) line.push(points[1]!)
  const far = [0]
  for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.y - line[i - 1]!.y))
  const length = far.at(-1)!
  return {
    length,
    at(distance) {
      const goal = Math.min(length, Math.max(0, distance))
      let i = 1
      while (i < line.length - 1 && far[i]! < goal) i++
      const [a, b] = [line[i - 1]!, line[i] ?? line[i - 1]!]
      const step = (far[i] ?? 0) - far[i - 1]!
      const share = step > 0 ? (goal - far[i - 1]!) / step : 1
      return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share, dx: b.x - a.x, dy: b.y - a.y }
    },
  }
}
