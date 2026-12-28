// What a face does. Each move is one muscle: how far it pushes the points around it, in meters on the resting woman, whose points are those of everybody.
// An expression is a mix of moves, and of what no point can do because it is drawn on the skin: lids, creases, the inside of a mouth.
import type { Vec } from './file.ts'

const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
/** Where the lips meet, on the woman and on the man: the height in the middle, and how fast it rises to both sides. The man's is counted on the woman too, because her points carry his picture. */
export const SEAM = { woman: { y: 1.5098, up: 8 }, man: { y: 1.5066, up: 12 } } as const
/** The middle of an eye. */
export const EYE = { x: 0.0372, y: 1.5787, top: 1.592 } as const
/** Nothing outside of this moves. The hair begins above it, and the neck below. */
const FACE_BOX = { bottom: 1.455, top: 1.655, front: 0 } as const

/** Where a point goes. `x` is how far from the middle of the face, and the first number of the answer how far away from it. */
type Move = (x: number, y: number, z: number) => Vec
/** 1 at a place, and softly less around it. */
const near = (x: number, y: number, cx: number, cy: number, wide: number, high: number) => Math.exp(-0.5 * (((x - cx) / wide) ** 2 + ((y - cy) / high) ** 2))
const push = (k: number, [x, y, z]: Vec): Vec => [x * k / 1000, y * k / 1000, z * k / 1000]
const seam = (x: number) => 1.5085 + 9.5 * x * x

/** The muscles, each at its full strength. */
export const MOVES = {
  /** Brows together and down. */
  browsIn: (x, y) => push(near(x, y, 0.014, 1.603, 0.014, 0.013), [-3.5, -7, 1.5]),
  /** The whole brow lower, over the eye. */
  browsDown: (x, y) => push(near(x, y, 0.036, 1.606, 0.022, 0.011), [0, -4.5, 1]),
  browsUpInner: (x, y) => push(near(x, y, 0.013, 1.607, 0.015, 0.015), [-1, 8, 0]),
  browsUpOuter: (x, y) => push(near(x, y, 0.046, 1.609, 0.018, 0.014), [0, 7, 0]),
  /** The upper lid away from the eye. It grows from the middle of the eye on, so that the lower half stays. */
  eyesWide: (x, y) => push(Math.exp(-0.5 * ((x - 0.04) / 0.016) ** 2) * Math.min(1, Math.max(0, (y - EYE.y) / (EYE.top - EYE.y))) * smooth(1.612, 1.594, y), [0, 3, 0]),
  cheeksUp: (x, y) => push(near(x, y, 0.045, 1.547, 0.017, 0.013), [1, 4.5, 3.5]),
  noseUp: (x, y) => { const [wing, bridge] = [push(near(x, y, 0.015, 1.539, 0.008, 0.01), [1.5, 3.5, 0.5]), push(near(x, y, 0.009, 1.57, 0.008, 0.01), [0, 2, 1])]; return [wing[0] + bridge[0], wing[1] + bridge[1], wing[2] + bridge[2]] },
  /** Corners of the mouth, out and up as in a smile. */
  cornersUp: (x, y) => push(near(x, y, 0.035, 1.519, 0.013, 0.013), [4.5, 5.5, -1.5]),
  cornersDown: (x, y) => { const k = push(near(x, y, 0.038, 1.518, 0.0135, 0.012), [-1.5, -11, 0]); return [k[0], k[1] + 0.003 * near(x, y, 0, 1.51, 0.014, 0.01), k[2]] },
  /** Corners straight apart. */
  cornersOut: (x, y) => push(near(x, y, 0.034, 1.517, 0.013, 0.012), [5.5, -2, -1]),
  /** Corners to the middle, lips forward. */
  cornersIn: (x, y) => push(near(x, y, 0.03, 1.516, 0.014, 0.012), [-8, -2.5, 2]),
  lipsPressed: (x, y) => [0, (seam(x) - y) * 0.5 * near(x, y, 0, seam(x), 0.028, 0.008), -0.001 * near(x, y, 0, seam(x), 0.02, 0.006)],
  upperLipUp: (x, y) => push(near(x, y, 0, seam(x) + 0.0075, 0.024, 0.0065), [0, 4, 0.5]),
  lowerLipDown: (x, y) => push(near(x, y, 0, seam(x) - 0.008, 0.022, 0.0075), [0, -4.5, 0.5]),
  /** The chin pushes the lower lip up. */
  chinUp: (x, y) => push(near(x, y, 0, 1.498, 0.017, 0.012), [0, 3.5, 2]),
  jawDown: (x, y, z) => push(smooth(1.512, 1.496, y) * smooth(0.075, 0.03, x) * smooth(0, 0.045, z), [0, -10, -2]),
} as const satisfies Record<string, Move>
export type MoveName = keyof typeof MOVES

/** One number for both sides of the face, or one for the left and one for the right. */
export type Sides = number | readonly [left: number, right: number]
/** What is drawn on the skin instead of moved. All of it is 0 on a calm face. */
export interface Drawn {
  /** How far the upper and the lower lid cover the eye, 0 to 1. Blinking goes on from there. */
  lids: Sides
  lower: Sides
  /** Lids lower at the nose (above 0) or at the temples (below 0). */
  slant: number
  /** How much of `eyesWide` there is, for the iris to stay round. It is counted from the moves. */
  wide: number
  /** Where the eyes look, in widths of an iris: to the left of the person, and up. */
  gaze: readonly [number, number]
  /** Creases, 0 to 1: between the brows, on the forehead, beside the eyes, from the nose around the mouth. */
  frown: number
  forehead: number
  crow: number
  folds: number
  /** How far the lips are apart, up and down from where they meet, in millimeters of the resting face, and how far to the sides, in millimeters. */
  open: readonly [up: number, down: number, wide: number]
  /** Which teeth the open mouth shows: 0 the edge of the upper row, as in a round one, 1 the upper row, 2 both, clenched. */
  teeth: 0 | 1 | 2
}
const NOTHING: Drawn = { lids: 0, lower: 0, slant: 0, wide: 0, gaze: [0, 0], frown: 0, forehead: 0, crow: 0, folds: 0, open: [0, 0, 1], teeth: 0 }
export interface Expression { id: string; name: string; moves: Readonly<Partial<Record<Exclude<MoveName, 'eyesWide'>, Sides> & { eyesWide: number }>>; drawn: Readonly<Partial<Drawn>> }

/** The first is the face as the sliders made it. */
export const EXPRESSIONS: readonly Expression[] = [
  { id: 'calm', name: 'Calm', moves: {}, drawn: {} },
  { id: 'smile', name: 'Smile', moves: { cornersUp: 1, cheeksUp: 1, upperLipUp: 0.5, lowerLipDown: 0.8, browsUpOuter: 0.3 }, drawn: { lower: 0.35, crow: 0.4, folds: 0.35, open: [1.8, 4, 28], teeth: 1 } },
  { id: 'sly', name: 'Sly', moves: { browsUpOuter: [1.2, 0], browsUpInner: [0.7, 0], browsDown: [0, 1], browsIn: [0, 0.3], cornersUp: [1.3, 0], cheeksUp: [0.9, 0.2], lipsPressed: 0.4 }, drawn: { lids: [0.2, 0.32], lower: [0.3, 0.3], gaze: [0.45, 0], folds: 0.25 } },
  { id: 'surprised', name: 'Surprised', moves: { browsUpInner: 0.9, browsUpOuter: 1, eyesWide: 1, cornersIn: 0.6, cornersDown: 0.5, jawDown: 1, upperLipUp: 1, lowerLipDown: 1.1 }, drawn: { forehead: 0.4, open: [4.6, 6.8, 20], teeth: 0 } },
  { id: 'worried', name: 'Worried', moves: { browsUpInner: 1.15, browsIn: 0.25, eyesWide: 0.5, cornersDown: 0.75, cornersOut: 0.5, lowerLipDown: 0.4 }, drawn: { slant: -0.05, forehead: 0.45, frown: 0.3 } },
  { id: 'sad', name: 'Sad', moves: { browsUpInner: 1.1, browsDown: 0.4, cornersDown: 1.1, chinUp: 0.7 }, drawn: { lids: 0.3, slant: -0.32, gaze: [0, -0.3], forehead: 0.3, folds: 0.15 } },
  { id: 'grim', name: 'Grim', moves: { browsIn: 0.7, browsDown: 0.7, cornersDown: 0.85, lipsPressed: 0.9, chinUp: 0.6 }, drawn: { lids: 0.18, lower: 0.25, slant: 0.1, frown: 0.7, folds: 0.15 } },
  { id: 'angry', name: 'Angry', moves: { browsIn: 1.3, browsDown: 0.5, browsUpOuter: 0.3, noseUp: 1, cornersDown: 0.8, cornersOut: 0.6, upperLipUp: 0.9, lowerLipDown: 1 }, drawn: { lids: 0.12, lower: 0.25, slant: 0.25, frown: 1, folds: 0.5, open: [2.4, 3.6, 25], teeth: 2 } },
  { id: 'hurt', name: 'Hurt', moves: { browsIn: 1.1, browsUpInner: 0.5, browsDown: 0.8, cheeksUp: 1, noseUp: 0.8, cornersOut: 1, cornersDown: 0.6, upperLipUp: 0.8, lowerLipDown: 1 }, drawn: { lids: [0.4, 0.8], lower: [0.45, 0.5], frown: 1, crow: 0.8, folds: 0.55, open: [2.4, 3.6, 27], teeth: 2 } },
]
/** The expression of this name. Nothing for `calm`, and for what nobody knows. */
export function expressionOf(id: string | undefined): Expression | null {
  const found = id === undefined ? undefined : EXPRESSIONS.find((it) => it.id === id)
  return !found || found === EXPRESSIONS[0] ? null : found
}
export const drawnOf = (expression: Expression | null): Drawn => (expression ? { ...NOTHING, wide: expression.moves.eyesWide ?? 0, ...expression.drawn } : NOTHING)

/** Which points an expression moves, and how far. `rest` are the points of the woman. */
export interface Mimic { points: Uint16Array; by: Float32Array }
export function mimicOf({ moves }: Pick<Expression, 'moves'>, rest: Float32Array): Mimic {
  const all = (Object.entries(moves) as [MoveName, Sides][]).map(([name, much]) => ({ move: MOVES[name] as Move, much: typeof much === 'number' ? [much, much] as const : much }))
  const [points, by]: [number[], number[]] = [[], []]
  for (let i = 0; i < rest.length; i += 3) {
    const [x, y, z] = [rest[i]!, rest[i + 1]!, rest[i + 2]!]
    if (y < FACE_BOX.bottom || y > FACE_BOX.top || z < FACE_BOX.front) continue
    const [wide, side, left] = [Math.abs(x), Math.sign(x), smooth(-0.009, 0.009, x)]
    // Softly to nothing at the edge of the face. Ears and hair stay where they are.
    const inside = smooth(FACE_BOX.top, FACE_BOX.top - 0.02, y) * smooth(FACE_BOX.front, FACE_BOX.front + 0.025, z) * smooth(FACE_BOX.bottom, FACE_BOX.bottom + 0.008, y)
    const sum: Vec = [0, 0, 0]
    for (const { move, much } of all) {
      const share = (much[1] + (much[0] - much[1]) * left) * inside
      const [a, b, c] = move(wide, y, z)
      sum[0] += a * share * side * smooth(0, 0.008, wide); sum[1] += b * share; sum[2] += c * share
    }
    if (Math.hypot(...sum) < 1e-6) continue
    points.push(i / 3)
    by.push(...sum)
  }
  return { points: Uint16Array.from(points), by: Float32Array.from(by) }
}
