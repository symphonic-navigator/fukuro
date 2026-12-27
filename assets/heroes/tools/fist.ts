// Closes an open hand around a line, as a shape of the body. It knows no fingers: whatever lies beyond the knuckles is rolled up, and the thumb folds over it.
import { around, cross, dot, plus, turned, unit, type GripPlace, type Vec } from '@fukuro/body'

/** How far the middle of a finger is from the line it closes around, in meters. */
const ROLL = 0.0205
const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
const at = (place: Float32Array, i: number): Vec => [place[i * 3]!, place[i * 3 + 1]!, place[i * 3 + 2]!]

/** `hand`: the points of the left hand, `shape`: where they are on the body whose fingers are found, `place`: on the body that gets the fist. */
export function fist(hand: readonly number[], shape: Float32Array, wristOfShape: Vec, place: Float32Array, wrist: Vec): { moves: Map<number, Vec>; grip: GripPlace } {
  const frame = (from: Float32Array, start: Vec) => {
    const tip = hand.reduce((a, b) => (dist(at(from, b), start) > dist(at(from, a), start) ? b : a))
    const long = dist(at(from, tip), start)
    const along = unit(plus(at(from, tip), start, -1))
    // The palm looks to the body, and the thumb points forward.
    const palm = unit(plus([-1, -0.25, 0.12], along, -dot([-1, -0.25, 0.12], along)))
    const thumb = cross(along, palm)
    const forward: Vec = thumb[2] > 0 ? thumb : [-thumb[0], -thumb[1], -thumb[2]]
    const knuckles = plus(start, along, long * 0.52)
    return { along, palm, forward, knuckles }
  }
  const [known, own] = [frame(shape, wristOfShape), frame(place, wrist)]
  const parts = hand.map((i) => {
    const from = plus(at(shape, i), known.knuckles, -1)
    const [d, w] = [dot(from, known.along), dot(from, known.forward)]
    const thumb = smooth(0.026, 0.04, w) * (1 - smooth(-0.012, 0.004, d - Math.max(0, w - 0.04) * 0.9))
    return { i, thumb, finger: d > 0 && thumb < 0.5 }
  })
  const fingers = parts.filter((it) => it.finger)
  const { along, palm, forward, knuckles } = own
  const height = (i: number) => dot(plus(at(place, i), knuckles, -1), palm)
  const low = fingers.filter(({ i }) => dot(plus(at(place, i), knuckles, -1), along) < 0.02)
  const middle = low.reduce((sum, { i }) => sum + height(i), 0) / low.length
  const moves = new Map<number, Vec>()
  for (const { i, finger } of parts) {
    if (!finger) continue
    const from = plus(at(place, i), knuckles, -1)
    const d = dot(from, along)
    if (d <= 0) continue
    const [h, angle] = [dot(from, palm) - middle, d / ROLL]
    const base = plus(plus(at(place, i), along, -d), palm, -h)
    const to = plus(plus(plus(base, palm, ROLL), along, Math.sin(angle) * (ROLL - h)), palm, -Math.cos(angle) * (ROLL - h))
    moves.set(i, plus(to, at(place, i), -1))
  }
  // The thumb turns around the way of the fingers, more toward its tip.
  const base = plus(plus(knuckles, forward, 0.026), palm, middle + 0.004)
  for (const { i, thumb } of parts) {
    if (thumb <= 0) continue
    const to = plus(base, turned(around(unit(plus(along, forward, -0.25)), -1.25 * thumb * Math.sign(dot(cross(along, palm), forward))), plus(at(place, i), base, -1)))
    moves.set(i, plus(to, at(place, i), -1))
  }
  const line = plus(knuckles, palm, middle + ROLL)
  return { moves, grip: { at: line, up: forward, edge: along } }
}
const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
