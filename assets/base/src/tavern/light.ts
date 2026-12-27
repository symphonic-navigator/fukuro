// The steady light of the tavern, worked out once: for every corner of the geometry, and as a map of the floor.
import { LIGHTS, MOON, SHADE, SIZE, WINDOWS, type Light } from './shape.ts'
import { hash } from '@fukuro/render/land'

/** Four kinds of light: the fire, the candles, the moon, and how much of the room can be seen from there. */
export type Lit = [fire: number, candle: number, moon: number, open: number]
type P = readonly [number, number, number]

// This is asked millions of times while a tavern is built. So the boxes lie in one flat list, and before the rays of a bundle
// are followed, `near` picks the boxes that any of them could meet.
const SIDES = Float64Array.from(SHADE.flatMap(({ x, y, z }) => [...x, ...y, ...z]))
const close = new Int32Array(SHADE.length)
let count = 0
/** Picks the boxes between the lowest and the highest corner of a region. */
function near(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
  count = 0
  for (let i = 0; i < SIDES.length; i += 6) if (SIDES[i]! <= x1 && SIDES[i + 1]! >= x0 && SIDES[i + 2]! <= y1 && SIDES[i + 3]! >= y0 && SIDES[i + 4]! <= z1 && SIDES[i + 5]! >= z0) close[count++] = i
}
/** Is anything between a place and what lies `dx, dy, dz` away from it? `far` is the share of the way that counts. Only looks at what `near` has picked. */
function hidden(x: number, y: number, z: number, dx: number, dy: number, dz: number, far = 0.98): boolean {
  for (let i = 0; i < count; i++) {
    const at = close[i]!
    const x0 = SIDES[at]!, x1 = SIDES[at + 1]!, y0 = SIDES[at + 2]!, y1 = SIDES[at + 3]!, z0 = SIDES[at + 4]!, z1 = SIDES[at + 5]!
    // A place on or in a thing is not in the shadow of that thing.
    if (x > x0 - 0.02 && x < x1 + 0.02 && y > y0 - 0.02 && y < y1 + 0.02 && z > z0 - 0.02 && z < z1 + 0.02) continue
    const a = (x0 - x) / dx, b = (x1 - x) / dx
    let begin = Math.max(0.01, Math.min(a, b)), end = Math.min(far, Math.max(a, b))
    if (begin >= end) continue
    const c = (z0 - z) / dz, d = (z1 - z) / dz
    begin = Math.max(begin, Math.min(c, d))
    end = Math.min(end, Math.max(c, d))
    if (begin >= end) continue
    const e = (y0 - y) / dy, f = (y1 - y) / dy
    if (Math.max(begin, Math.min(e, f)) < Math.min(end, Math.max(e, f))) return true
  }
  return false
}
const tiny = (value: number) => (Math.abs(value) < 1e-5 ? 1e-5 : value)
/** Moonlight comes through the windows and stops at their bars. */
function moon(x: number, y: number, z: number, n: P): number {
  const facing = -(n[0] * MOON[0] + n[1] * MOON[1] + n[2] * MOON[2])
  if (facing <= 0) return 0
  const back = (z - 0.7) / MOON[2]
  const [wx, wy] = [x - MOON[0] * back, y - MOON[1] * back]
  for (const pane of WINDOWS) {
    const [u, v] = [(wx - pane.x[0]) / (pane.x[1] - pane.x[0]), (wy - pane.y[0]) / (pane.y[1] - pane.y[0])]
    if (u < 0 || u > 1 || v < 0 || v > 1) continue
    const bar = (t: number, parts: number, width: number) => { const s = t * parts; return Math.abs(s - Math.round(s)) < width * parts }
    if (bar(u, 3, 0.025) || bar(v, 2, 0.04)) return 0
    near(Math.min(x, wx), Math.max(x, wx), Math.min(y, wy), Math.max(y, wy), 0, z)
    return hidden(x, y, z, tiny(-MOON[0] * back), tiny(-MOON[1] * back), tiny(-MOON[2] * back)) ? 0 : facing
  }
  return 0
}
const ROUND = Array.from({ length: 7 }, (_, i) => { const a = i * 2.399, r = Math.sqrt((i + 0.5) / 7) * 0.93; return [Math.cos(a) * r, Math.sqrt(1 - r * r), Math.sin(a) * r] as const })
const REACH = 1.3
/** How much of its surroundings a place sees. */
function open(x: number, y: number, z: number, n: P): number {
  let free = 0
  near(x - REACH, x + REACH, y - REACH, y + REACH, z - REACH, z + REACH)
  for (const [a, up, b] of ROUND) {
    // Any frame around the normal will do.
    const [tx, ty, tz] = Math.abs(n[1]) > 0.7 ? [1, 0, 0] : [0, 1, 0]
    const [ux, uy, uz] = [n[1] * tz - n[2] * ty, n[2] * tx - n[0] * tz, n[0] * ty - n[1] * tx]
    const [vx, vy, vz] = [n[1] * uz - n[2] * uy, n[2] * ux - n[0] * uz, n[0] * uy - n[1] * ux]
    const dx = tiny((n[0] * up + ux * a + vx * b) * REACH), dy = tiny((n[1] * up + uy * a + vy * b) * REACH), dz = tiny((n[2] * up + uz * a + vz * b) * REACH)
    // The ground and the walls close it off as well.
    const [ex, ey, ez] = [x + dx, y + dy, z + dz]
    if (ey < 0 || ex < 0.95 || ez < 0.95 || ex > SIZE[0] - 0.95 || ez > SIZE[1] - 0.95 || hidden(x, y, z, dx, dy, dz, 1)) continue
    free++
  }
  return free / ROUND.length
}
/** The light at a place that looks toward `n`. `samples` rays go to each light, so that shadows are soft. */
export function litAt(x: number, y: number, z: number, n: P, samples = 1, salt = 0, free = open(x, y, z, n)): Lit {
  const lit: Lit = [0, 0, moon(x, y, z, n), free]
  for (const light of LIGHTS) lit[light.glow === 'fire' ? 0 : 1] += from(light, x, y, z, n, samples, salt)
  return lit
}
function from({ at, power, size }: Light, x: number, y: number, z: number, n: P, samples: number, salt: number): number {
  const [lx, ly, lz] = [at[0] - x, at[1] - y, at[2] - z]
  const d2 = lx * lx + ly * ly + lz * lz
  const level = power / (d2 + 0.35)
  if (level < 0.02) return 0
  // A little light also comes around from the side, thrown back by the room.
  const facing = Math.max(0, (n[0] * lx + n[1] * ly + n[2] * lz) / Math.sqrt(d2 + 1e-6))
  let seen = 0
  if (facing > 0) near(Math.min(x, at[0] - size), Math.max(x, at[0] + size), Math.min(y, at[1] - size), Math.max(y, at[1] + size), Math.min(z, at[2] - size), Math.max(z, at[2] + size))
  if (facing > 0) for (let i = 0; i < samples; i++) {
    const one = samples === 1
    const a = one ? 0.5 : hash(salt, i, 1), b = one ? 0.5 : hash(salt, i, 2), c = one ? 0.5 : hash(salt, i, 3)
    if (!hidden(x, y, z, tiny(lx + (a - 0.5) * 2 * size), tiny(ly + (b - 0.5) * size), tiny(lz + (c - 0.5) * 2 * size))) seen++
  }
  return level * (facing * (seen / samples) * 0.9 + 0.1)
}

/** Texels of the floor map for one square. */
export const FINE = 12
let floor: { data: Float32Array; width: number; height: number } | null = null
export function floorLight(): { data: Float32Array; width: number; height: number } {
  if (floor) return floor
  const [width, height] = [SIZE[0] * FINE, SIZE[1] * FINE]
  const raw = new Float32Array(width * height * 4)
  // How open a place is changes slowly: one answer serves three by three texels.
  const free = new Map<number, number>()
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const [x, z] = [(i + 0.5) / FINE, (j + 0.5) / FINE]
    if (x < 0.8 || z < 0.8 || x > SIZE[0] - 0.8 || z > SIZE[1] - 0.8) continue
    const block = Math.floor(j / 3) * width + Math.floor(i / 3)
    if (!free.has(block)) free.set(block, open(x, 0.01, z, [0, 1, 0]))
    raw.set(litAt(x, 0.01, z, [0, 1, 0], 4, j * width + i, free.get(block)), (j * width + i) * 4)
  }
  // Every texel asks along rays of its own; smoothing puts them together.
  const data = new Float32Array(raw.length)
  for (let j = 1; j < height - 1; j++) for (let i = 1; i < width - 1; i++) for (let c = 0; c < 4; c++) {
    let sum = 0
    for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) sum += raw[((j + q) * width + i + p) * 4 + c]! * (2 - Math.abs(p)) * (2 - Math.abs(q))
    data[(j * width + i) * 4 + c] = sum / 16
  }
  return (floor = { data, width, height })
}
