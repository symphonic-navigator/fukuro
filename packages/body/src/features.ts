// Features of a face that no body file has: pushes counted from the points of the woman, whose points are those of everybody. One line each.
import type { Vec } from './file.ts'
import type { Push } from './curves.ts'
import { SEAM } from './expression.ts'

const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
/** 1 at a place, and softly less around it. */
const near = (x: number, y: number, cx: number, cy: number, wide: number, high: number) => Math.exp(-0.5 * (((x - cx) / wide) ** 2 + ((y - cy) / high) ** 2))
/** Only the front of the head, and less and less towards the ears. */
const front = (z: number) => smooth(0, 0.035, z)
/** Millimeters, `share` of them. */
const by = (share: number, x: number, y: number, z: number): Vec => [(x * share) / 1000, (y * share) / 1000, (z * share) / 1000]

/** Where a point goes when the slider is at 1. `x` is how far from the middle of the face, and the first number of the answer how far away from it. `side` is -1 or 1, for what is not the same on both sides. */
type Feature = (x: number, y: number, z: number, side: number) => Vec
/** The key is that of the slider. Meters above the ground: chin 1.471, mouth 1.510, tip of the nose 1.544, eyes 1.579, brows 1.607, hair from about 1.655. */
export const FEATURES: Readonly<Record<string, Feature>> = {
  /** What is above the brows goes up as a whole, hair and all. */
  foreheadHeight: (_x, y) => by(smooth(1.612, 1.672, y), 0, 13, 0),
  /** Bulging, or sloping back. */
  foreheadRound: (x, y, z) => by(near(x, y, 0, 1.643, 0.042, 0.019) * front(z), 0, 0, 7),
  temples: (x, y, z) => by(near(x, y, 0.07, 1.622, 0.022, 0.024) * smooth(-0.05, 0, z), 7, 0, 0),
  /** The bone above the eyes. */
  browRidge: (x, y, z) => by(near(x, y, 0.024, 1.606, 0.026, 0.0095) * front(z), 0, -1.5, 6),
  /** Thin, or bushy: the picture of the brow stretched up and down around its middle. */
  browThick: (x, y, z) => [0, near(x, y, 0.036, 1.607, 0.026, 0.008) * front(z) * (y - 1.607) * 0.75, 0],
  eyeDepth: (x, y, z) => by(near(x, y, 0.038, 1.58, 0.017, 0.012) * front(z), 0, 0, -5),
  /** Everything below the eyes further down. The neck makes room. */
  faceLength: (_x, y, z) => by(smooth(1.585, 1.5, y) * smooth(1.43, 1.465, y) * smooth(-0.03, 0.03, z), 0, -11, 0),
  /** The whole nose larger, from where it grows out of the face. */
  noseSize: (x, y, z) => { const k = near(x, y, 0, 1.55, 0.017, 0.017) * smooth(0.066, 0.08, z); return [k * x * 0.32, k * (y - 1.558) * 0.3, k * (z - 0.066) * 0.26] },
  noseHump: (x, y, z) => by(near(x, y, 0, 1.566, 0.0075, 0.0075) * front(z), 0, 0, 5.5),
  /** Once broken. */
  noseCrooked: (x, y, z, side) => by(near(x, y, 0, 1.553, 0.013, 0.011) * front(z), 5 * side, 0, 0),
  /** Square, or pointed. */
  chinWidth: (x, y, z) => { const k = near(x, y, 0, 1.478, 0.034, 0.015) * front(z); return [k * x * 0.36, 0, 0] },
  /** The corners of the jaw, down and out. */
  jawAngle: (x, y, z) => by(near(x, y, 0.056, 1.505, 0.02, 0.022) * smooth(-0.045, -0.01, z), 4, -7, 0),
  doubleChin: (x, y, z) => by(near(0, y, 0, 1.462, 1, 0.012) * smooth(0.078, 0.034, x) * smooth(-0.015, 0.025, z), 3, -7, 3),
  /** Higher or lower between nose and chin. */
  mouthHeight: (x, y, z) => by(near(x, y, 0, 1.511, 0.034, 0.011) * front(z), 0, 5, 0),
  mouthForward: (x, y, z) => by(near(x, y, 0, 1.511, 0.026, 0.014) * front(z), 0, 0, 6.5),
  lowerLip: (x, y, z) => by(near(x, y, 0, SEAM.woman.y - 0.0085, 0.02, 0.0065) * front(z), 0, -3.5, 2.5),
  /** One brow and one corner of the mouth higher than the other. */
  lopsided: (x, y, z, side) => by((near(x, y, 0.036, 1.607, 0.018, 0.011) + near(x, y, 0.032, 1.514, 0.014, 0.012)) * front(z), 0, 3.5 * side, 0),
  /** Ears that stand off the head: the further back, the further out. */
  earsOut: (x, y, z) => by(smooth(0.068, 0.092, x) * smooth(1.5, 1.525, y) * smooth(1.63, 1.605, y) * smooth(0.005, -0.05, z), 17, 0, 6),
}
/** The points that a feature moves, and how far. */
export function featureOf(feature: Feature, rest: Float32Array): Push {
  const [points, all]: [number[], number[]] = [[], []]
  for (let i = 0; i < rest.length; i += 3) {
    const [x, y, z] = [rest[i]!, rest[i + 1]!, rest[i + 2]!]
    if (y < 1.42 || Math.abs(x) > 0.14) continue
    const [side, wide] = [Math.sign(x), Math.abs(x)]
    const to = feature(wide, y, z, side)
    if (Math.hypot(...to) < 2e-5) continue
    points.push(i / 3)
    all.push(to[0] * side, to[1], to[2])
  }
  return { points: Uint16Array.from(points), by: Float32Array.from(all) }
}
