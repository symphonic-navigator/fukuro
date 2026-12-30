// Curves of the body that no file has as they should be. They are counted once, from the points of the woman, when a body file is opened.
const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
/** So many of a shape's points, each with how far it goes. */
export interface Push { points: Uint16Array; by: Float32Array }

/** How much of the way straight ahead, and how much away from the skin: together a bow, not a cone. */
const AHEAD = 0.72
/** With more skin on the way a little less far in the middle, so that the same number looks about as large as before. */
const FAR = 0.86
/** A push that comes to a point, made round: what lies around the middle goes nearly as far, and everything a little to the outside. */
export function rounded({ points, by }: Push, normal: Float32Array): Push {
  const far = (j: number) => Math.hypot(by[j * 3]!, by[j * 3 + 1]!, by[j * 3 + 2]!)
  let most = 0
  for (let j = 0; j < points.length; j++) most = Math.max(most, far(j))
  const next = new Float32Array(by.length)
  for (let j = 0; j < points.length; j++) {
    const length = far(j)
    if (length === 0) continue
    const goes = most * FAR * (1 - (1 - length / most) ** 2)
    for (let k = 0; k < 3; k++) next[j * 3 + k] = goes * ((by[j * 3 + k]! / length) * AHEAD + normal[points[j]! * 3 + k]! * (1 - AHEAD))
  }
  return { points, by: next }
}

/** The middle of one half of the seat, how wide it is, and how far it goes at 1. Meters, on the woman. */
const SEAT = { side: 0.072, up: 0.895, wide: 0.058, above: 0.066, below: 0.056, far: 0.028 } as const
/** The seat, further out to the back. Both halves have a bow of their own, so what lies between them stays. */
export function seatOf(place: Float32Array, normal: Float32Array): Push {
  const [points, by]: [number[], number[]] = [[], []]
  for (let i = 0; i < place.length / 3; i++) {
    const [x, y, z] = [place[i * 3]!, place[i * 3 + 1]!, place[i * 3 + 2]!]
    const [side, up] = [(Math.abs(x) - SEAT.side) / SEAT.wide, (y - SEAT.up) / (y > SEAT.up ? SEAT.above : SEAT.below)]
    // Flat in the middle, so that it is a bow and not a tip.
    const share = (1 - (1 - Math.exp(-(side * side + up * up) / 2)) ** 2) * smooth(0.01, -0.06, z)
    if (share < 0.01) continue
    points.push(i)
    for (let k = 0; k < 3; k++) by.push(SEAT.far * share * ((k === 2 ? -0.8 : 0) + normal[i * 3 + k]! * 0.2))
  }
  return { points: Uint16Array.from(points), by: Float32Array.from(by) }
}
