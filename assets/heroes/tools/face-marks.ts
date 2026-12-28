// Draws what lies on the skin of a face: wrinkles, freckles, spots of age, and the shadow of shaved hair. All of it is made here with numbers, no picture comes from elsewhere.
// Both pictures are wrapped around the head like a paper around a can (see `HEAD` in @fukuro/body), so they know no seams of the skin.
import { HEAD } from '@fukuro/body'

export const [WIDE, HIGH] = [2048, 1024]
type Point = [x: number, y: number]
/** Meters around the head for one radian, and in one pixel. */
const ROUND = 0.085
const [DX, DY] = [(Math.PI * 2 * ROUND) / WIDE, (HEAD.top - HEAD.bottom) / HIGH]
/** The same numbers every time. */
function dice(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 } }
const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
/** A place on the head, seen from the front, as a place on the paper. Both in meters. */
const around = ([x, y, z]: readonly [number, number, number]): Point => [Math.atan2(x, z - HEAD.middle) * ROUND, y]

/** Soft bumps without a pattern, from -1 to 1. */
function clouds(seed: number, size: number): (x: number, y: number) => number {
  const random = dice(seed)
  const side = 64
  const all = Float32Array.from({ length: side * side }, () => random() * 2 - 1)
  const at = (i: number, j: number) => all[(((j % side) + side) % side) * side + (((i % side) + side) % side)]!
  return (x, y) => {
    const [u, v] = [x / size, y / size]
    const [i, j] = [Math.floor(u), Math.floor(v)]
    const [a, b] = [smooth(0, 1, u - i), smooth(0, 1, v - j)]
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
  }
}

export type Landmarks = Record<string, [number, number, number]>
export interface Marks { /** Red and green: which way wrinkles bend the skin. Blue: how deep one is in them. */ wrinkles: Buffer; /** Red: freckles, green: spots of age, blue: shaved hair. */ marks: Buffer }
export function faceMarks(land: Landmarks): Marks {
  const height = new Float32Array(WIDE * HIGH)
  const crease = new Float32Array(WIDE * HIGH)
  const each = (x0: number, x1: number, y0: number, y1: number, what: (at: number, x: number, y: number) => void) => {
    for (let j = Math.max(0, Math.floor((HEAD.top - y1) / DY)); j < Math.min(HIGH, (HEAD.top - y0) / DY); j++) for (let i = Math.max(0, Math.floor(x0 / DX + WIDE / 2)); i < Math.min(WIDE, x1 / DX + WIDE / 2); i++) what(j * WIDE + i, (i + 0.5 - WIDE / 2) * DX, HEAD.top - (j + 0.5) * DY)
  }
  /** One wrinkle along a soft line. `deep` and `wide` in millimeters. It fades at both ends, and the skin beside it bulges a little. */
  const wrinkle = (points: Point[], deep: number, wide: number) => {
    const line: Point[] = []
    const p = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))]!
    for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < 10; k++) {
      const t = k / 10
      line.push([0, 1].map((n) => 0.5 * (2 * p(i)[n]! + (p(i + 1)[n]! - p(i - 1)[n]!) * t + (2 * p(i - 1)[n]! - 5 * p(i)[n]! + 4 * p(i + 1)[n]! - p(i + 2)[n]!) * t * t + (3 * p(i)[n]! - p(i - 1)[n]! - 3 * p(i + 1)[n]! + p(i + 2)[n]!) * t ** 3)) as Point)
    }
    line.push(points.at(-1)!)
    const [d, w] = [deep / 1000, wide / 1000]
    const far = w * 4
    const [xs, ys] = [line.map((it) => it[0]), line.map((it) => it[1])]
    each(Math.min(...xs) - far, Math.max(...xs) + far, Math.min(...ys) - far, Math.max(...ys) + far, (at, x, y) => {
      let [best, along] = [Infinity, 0]
      for (let k = 0; k < line.length - 1; k++) {
        const [[ax, ay], [bx, by]] = [line[k]!, line[k + 1]!]
        const [vx, vy] = [bx - ax, by - ay]
        const t = Math.min(1, Math.max(0, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)))
        const off = (x - ax - vx * t) ** 2 + (y - ay - vy * t) ** 2
        if (off < best) [best, along] = [off, (k + t) / (line.length - 1)]
      }
      const q = Math.sqrt(best) / w
      const ends = smooth(0, 0.22, along) * smooth(1, 0.72, along)
      height[at]! += d * ends * (0.5 * Math.exp(-((q / 2.4) ** 2)) - 1.3 * Math.exp(-(q * q)))
      crease[at] = Math.max(crease[at]!, ends * Math.min(1, deep / 0.9) * Math.exp(-((q / 0.9) ** 2)))
    })
  }
  const random = dice(11)
  const near = (much: number) => (random() - 0.5) * 2 * much
  const at = (name: string) => around(land[name]!)
  const [eyeO, eyeI, eyeB, wing, corner, chin, lip] = ['eyeO', 'eyeI', 'eyeB', 'wing', 'corner', 'chin', 'lip'].map(at) as [Point, Point, Point, Point, Point, Point, Point]
  // The forehead, each line in two or three pieces, as skin folds.
  for (const [y, reach, deep] of [[1.631, 0.034, 0.5], [1.6425, 0.047, 0.75], [1.6545, 0.05, 0.7], [1.6665, 0.042, 0.45]] as const) {
    const cut = near(0.01)
    for (const [from, to] of [[-reach, cut + 0.006], [cut - 0.004, reach]] as const) wrinkle(Array.from({ length: 6 }, (_, i) => { const x = from + ((to - from) * i) / 5; return [x, y + 0.0035 * Math.cos((Math.abs(x) - 0.03) / 0.014) - 0.0025 + near(0.0008)] as Point }), deep, 1.35)
  }
  for (const side of [1, -1]) {
    const line = (points: Point[], deep: number, wide: number) => wrinkle(points.map(([x, y]) => [x * side + near(0.0005), y + near(0.0005)]), deep * (1 + near(0.12)), wide)
    line([[0.0065, 1.594], [0.0085, 1.605], [0.0075, 1.618]], 0.75, 1.3)
    line([[0.013, 1.603], [0.0145, 1.611], [0.0135, 1.618]], 0.35, 1)
    // The corners of the eyes.
    for (const [angle, long] of [[0.62, 0.016], [0.2, 0.021], [-0.2, 0.02], [-0.6, 0.016]] as const) line([[eyeO[0] + 0.004, eyeO[1] - 0.001 + angle * 0.004], [eyeO[0] + 0.004 + (long / 2) * Math.cos(angle), eyeO[1] + (long / 2) * Math.sin(angle) - 0.0005], [eyeO[0] + 0.003 + long * Math.cos(angle * 1.15), eyeO[1] + long * Math.sin(angle * 1.15) - 0.0025]], 0.62, 1)
    // Bags below the eyes.
    line([[eyeI[0] + 0.001, eyeI[1] - 0.004], [eyeB[0] - 0.006, eyeB[1] - 0.0075], [eyeB[0] + 0.006, eyeB[1] - 0.009], [eyeO[0] - 0.003, eyeO[1] - 0.0125]], 0.8, 1.6)
    line([[eyeI[0] + 0.004, eyeI[1] - 0.0085], [eyeB[0], eyeB[1] - 0.0145], [eyeO[0] - 0.004, eyeO[1] - 0.02]], 0.45, 1.5)
    // From the nose around the mouth, and from its corners down.
    line([[wing[0] + 0.002, wing[1] + 0.003], [wing[0] + 0.0095, wing[1] - 0.005], [corner[0] + 0.0065, corner[1] + 0.004], [corner[0] + 0.0085, corner[1] - 0.008]], 1.35, 1.9)
    line([[corner[0] + 0.002, corner[1] - 0.002], [corner[0] + 0.0045, corner[1] - 0.011], [corner[0] + 0.0025, corner[1] - 0.021]], 0.9, 1.6)
    line([[corner[0] + 0.0145, corner[1] + 0.008], [corner[0] + 0.0165, corner[1] - 0.004], [corner[0] + 0.0135, corner[1] - 0.015]], 0.45, 1.5)
    line([[0.062, 1.552], [0.067, 1.536], [0.0645, 1.519]], 0.35, 1.4)
    line([[0.071, 1.56], [0.077, 1.54], [0.073, 1.52]], 0.3, 1.4)
    // Small ones above the lips.
    for (const x of [0.004, 0.0095, 0.0155, 0.0215]) line([[x, lip[1] + 0.0095], [x * 1.04, lip[1] + 0.0125], [x * 1.06, lip[1] + 0.0165]], 0.35, 0.75)
    // Cords of the neck.
    line([[0.016, 1.452], [0.0135, 1.43], [0.011, 1.405]], 0.9, 3)
  }
  wrinkle([[-0.014, lip[1] - 0.0215], [0, lip[1] - 0.0185], [0.014, lip[1] - 0.0215]], 0.7, 1.8)
  wrinkle([[-0.009, chin[1] + 0.004], [0, chin[1] + 0.0055], [0.009, chin[1] + 0.004]], 0.35, 1.5)
  for (const [y, reach] of [[1.448, 0.055], [1.4365, 0.07], [1.422, 0.075]] as const) wrinkle(Array.from({ length: 7 }, (_, i) => { const x = -reach + (reach * 2 * i) / 6; return [x, y + 0.006 * (Math.abs(x) / reach) ** 2 + near(0.0008)] as Point }), 0.85, 1.7)

  // Old skin is never quite smooth.
  const [fine, rough] = [clouds(3, 0.0011), clouds(4, 0.0042)]
  const bare = new Float32Array(WIDE * HIGH)
  each(-1, 1, 0, 9, (at, x, y) => { bare[at] = height[at]! + 0.00007 * fine(x, y * 0.7) + 0.00022 * rough(x, y * 0.6) })
  const [wrinkles, marks] = [Buffer.alloc(WIDE * HIGH * 3), Buffer.alloc(WIDE * HIGH * 3)]
  const byte = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 255)
  for (let j = 0; j < HIGH; j++) for (let i = 0; i < WIDE; i++) {
    const a = j * WIDE + i
    const [left, right, up, down] = [bare[j * WIDE + ((i + WIDE - 1) % WIDE)]!, bare[j * WIDE + ((i + 1) % WIDE)]!, bare[Math.max(0, j - 1) * WIDE + i]!, bare[Math.min(HIGH - 1, j + 1) * WIDE + i]!]
    wrinkles[a * 3] = byte(0.5 - (right - left) / (2 * DX) / 2)
    wrinkles[a * 3 + 1] = byte(0.5 - (down - up) / (2 * DY) / 2)
    wrinkles[a * 3 + 2] = byte(crease[a]!)
  }

  // ---- freckles and spots ----
  const [freckles, spots] = [new Float32Array(WIDE * HIGH), new Float32Array(WIDE * HIGH)]
  const edge = clouds(5, 0.0012)
  const dot = (to: Float32Array, x: number, y: number, r: number, much: number) => each(x - r * 1.8, x + r * 1.8, y - r * 1.8, y + r * 1.8, (at, u, v) => {
    const far = Math.hypot(u - x, v - y) / r + 0.35 * edge(u, v)
    to[at] = 1 - (1 - to[at]!) * (1 - much * smooth(1.25, 0.55, far))
  })
  const field = (x: number, y: number, c: Point, r: Point) => Math.exp(-0.5 * (((Math.abs(x) - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2))
  /** Not on the eyes, and not on the lips. */
  const free = (x: number, y: number) => ((Math.abs(x) - 0.042) / 0.027) ** 2 + ((y - 1.579) / 0.0125) ** 2 > 1 && (x / 0.036) ** 2 + ((y - lip[1]) / 0.0105) ** 2 > 1
  for (let i = 0; i < 26000; i++) {
    const [x, y, chance, size] = [near(0.125), 1.41 + random() * 0.27, random(), random()]
    // Most of them on nose and cheeks, few on forehead, chin and neck.
    const thick = 0.85 * field(x, y, [0.034, 1.556], [0.019, 0.0095]) + 0.8 * field(x, y, [0, 1.563], [0.014, 0.012]) + 0.11 * field(x, y, [0.02, 1.635], [0.04, 0.02]) + 0.09 * field(x, y, [0.03, 1.5], [0.04, 0.016]) + 0.035
    if (chance < thick * 0.16 && free(x, y)) dot(freckles, x, y, 0.00055 + 0.00095 * size ** 2.2, 0.4 + 0.6 * random())
  }
  for (let i = 0; i < 64; i++) {
    const [x, y] = [near(0.13), 1.41 + random() * 0.33]
    if (free(x, y)) dot(spots, x, y, 0.0012 + 0.0028 * random() ** 2, 0.35 + 0.5 * random())
  }

  // ---- shaved hair ----
  const [stubble, soft] = [clouds(8, 0.00062), clouds(9, 0.007)]
  /** Where hair begins, by how far around the head: over the forehead, down in front of the ear, over it, and down to the neck. */
  const LINE: Point[] = [[0, 1.678], [0.045, 1.67], [0.075, 1.645], [0.088, 1.632], [0.098, 1.6], [0.103, 1.57], [0.114, 1.562], [0.121, 1.575], [0.128, 1.603], [0.15, 1.606], [0.166, 1.585], [0.185, 1.52], [0.21, 1.485], [0.27, 1.47]]
  const begins = (x: number) => { const i = Math.max(1, LINE.findIndex(([at]) => at >= x)); const [[a, p], [b, q]] = [LINE[i - 1]!, LINE[i]!]; return p + (q - p) * smooth(a, b, x) }
  each(-1, 1, 0, 9, (at, x, y) => {
    const inside = smooth(-0.004, 0.005, y - begins(Math.min(0.2699, Math.abs(x))) + 0.0025 * soft(x, y))
    marks[at * 3] = byte(freckles[at]!)
    marks[at * 3 + 1] = byte(spots[at]!)
    marks[at * 3 + 2] = byte(inside * (0.72 + 0.28 * stubble(x * 1.3, y * 0.8)))
  })
  return { wrinkles, marks }
}

/** How the shape of a face and a neck changes with the years, beyond what the sliders can do: temples and cheeks sink, jowls and lids hang, the neck gets thin. For one body, in its own landmarks. */
export function ageing(place: Float32Array, land: Landmarks): Float32Array {
  const move = new Float32Array(place.length)
  const eye = land['eye']!
  const { corner, chin, cheek, browO, eyeB, earL } = land as Record<string, [number, number, number]>
  for (let i = 0; i < place.length; i += 3) {
    const [x, y, z] = [place[i]!, place[i + 1]!, place[i + 2]!]
    if (y < 1.3 || Math.abs(x) > 0.16) continue
    const [side, wide] = [Math.sign(x), Math.abs(x)]
    const g = (at: readonly number[], r: readonly number[]) => Math.exp(-0.5 * (((wide - at[0]!) / r[0]!) ** 2 + ((y - at[1]!) / r[1]!) ** 2 + ((z - at[2]!) / r[2]!) ** 2))
    const add = (a: number, b: number, c: number) => { move[i]! += side * a; move[i + 1]! += b; move[i + 2]! += c }
    const front = smooth(earL![2] - 0.01, earL![2] + 0.05, z)
    let k = g([0.053, corner![1] + 0.017, cheek![2] - 0.012], [0.014, 0.012, 0.03]) * front
    add(-0.0062 * k, -0.001 * k, -0.0035 * k)
    k = g([0.073, eye[1] + 0.034, 0.03], [0.014, 0.016, 0.03])
    add(-0.0045 * k, 0, 0)
    k = g([corner![0] + 0.012, chin![1] + 0.019, chin![2] - 0.022], [0.0125, 0.0095, 0.022]) * front
    add(0.0042 * k, -0.0058 * k, 0.0015 * k)
    k = g([browO![0] - 0.004, browO![1] - 0.004, browO![2]], [0.014, 0.0065, 0.02])
    add(0, -0.0034 * k, 0.001 * k)
    k = g([eyeB![0], eyeB![1] - 0.0075, eyeB![2]], [0.0145, 0.0038, 0.02])
    add(0, -0.0008 * k, 0.0019 * k)
    // The neck: thinner, with a fold of skin below the chin.
    k = smooth(1.375, 1.41, y) * smooth(chin![1] + 0.004, chin![1] - 0.018, y) * smooth(0.05, 0.012, Math.abs(z - 0.0)) 
    add(-0.0055 * k * smooth(0.01, 0.045, wide), 0, 0)
    k = g([0, chin![1] - 0.02, chin![2] - 0.032], [0.011, 0.013, 0.018])
    add(0, -0.0055 * k, 0.002 * k)
  }
  return move
}
