// Hills and cliffs: how high the open ground lies. Whoever walks on it and whoever draws it ask the same function.
import { coverOf, type Area } from './shapes.ts'

/** The size takes the slopes in. It is `height` feet high where all slopes have ended. */
export interface Hill extends Area {
  height: number
  /** How wide the slope is, in squares. 0: a cliff. Four numbers: along its own axes to the right, down, left and up. */
  slope: number | [number, number, number, number]
}
/** From so many feet for each square on, a slope is steep: whoever goes up needs twice as long. Above 6 nobody walks. */
export const STEEP = 4

/** The height of the ground in feet. Where hills lie on each other, the highest counts. */
export function hillsAt(hills: readonly Hill[], x: number, y: number): number {
  let best = 0
  for (const hill of hills) if (hill.height > best) best = Math.max(best, hill.height * shareAt(hill, x, y))
  return best
}
/** 0 outside, 1 on the top. */
function shareAt({ at, size, turn = 0, round = false, slope }: Hill, x: number, y: number): number {
  const [dx, dy] = [x - at[0], y - at[1]]
  if (dx * dx + dy * dy > size[0] * size[0] + size[1] * size[1]) return 0
  const angle = (turn * Math.PI) / 180
  const [along, across] = [dx * Math.cos(angle) + dy * Math.sin(angle), -dx * Math.sin(angle) + dy * Math.cos(angle)]
  const [w, h] = [size[0] / 2, size[1] / 2]
  if (round) {
    // An ellipse: how far it still is to the rim, along the line from the middle.
    const far = Math.hypot(along / w, across / h)
    if (far >= 1) return 0
    const left = far === 0 ? Math.min(w, h) : (Math.hypot(along, across) / far) * (1 - far)
    const wide = Array.isArray(slope) ? Math.max(...slope) : slope
    return wide === 0 ? 1 : Math.min(1, left / wide)
  }
  if (Math.abs(along) >= w || Math.abs(across) >= h) return 0
  const [right, down, back, up] = Array.isArray(slope) ? slope : [slope, slope, slope, slope]
  const missing = (left: number, wide: number) => (wide === 0 ? 0 : Math.max(0, 1 - left / wide))
  // Corners between two slopes are round.
  return Math.max(0, 1 - Math.hypot(Math.max(missing(w - along, right!), missing(w + along, back!)), Math.max(missing(h - across, down!), missing(h + across, up!))))
}
/** The part of the ground a hill changes, as x0, y0, x1, y1. */
export function reachOf(hill: Hill): [number, number, number, number] {
  const { x0, y0, x1, y1 } = coverOf({ at: hill.at, size: hill.size, turn: hill.turn ?? 0 })
  return [x0, y0, x1, y1]
}
