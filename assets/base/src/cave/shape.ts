// The cave with a lake, as numbers: where the ground is, where the wall, the water, the rocks. No graphics in here.
// It is worked out in meters around the middle of the cave; (x, y) of a scene are squares of 1.5 meters.

export const METERS = 1.5
export const SIZE: [number, number] = [38, 30]
export const toMeters = (x: number, y: number): [number, number] => [(x - SIZE[0] / 2) * METERS, (y - SIZE[1] / 2) * METERS]
export const toSquares = (x: number, z: number): [number, number] => [x / METERS + SIZE[0] / 2, z / METERS + SIZE[1] / 2]

/** The same numbers every time. */
export function random(seed: number): () => number {
  let s = seed
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}
export const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x))
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Smooth noise from -1 to 1. */
export function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [a, b, c] = [x - i, y - j, z - k]
  const [u, v, w] = [a * a * (3 - 2 * a), b * b * (3 - 2 * b), c * c * (3 - 2 * c)]
  return mix(
    mix(mix(hash(i, j, k), hash(i + 1, j, k), u), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    mix(mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) * 2 - 1
}
export function layers(x: number, y: number, z: number, octaves = 4): number {
  let [sum, level] = [0, 0.5]
  for (let i = 0; i < octaves; i++) {
    sum += level * noise(x, y, z)
    ;[x, y, z] = [x * 2.03 + 5.1, y * 2.03 + 1.7, z * 2.03 + 9.2]
    level *= 0.5
  }
  return sum
}
/** Distance to the nearest of many scattered points. */
export function cells(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  let nearest = 9
  for (let p = i - 1; p < i + 2; p++) for (let q = j - 1; q < j + 2; q++) for (let r = k - 1; r < k + 2; r++) {
    const [dx, dy, dz] = [p + hash(p, q, r) - x, q + hash(p + 57, q, r) - y, r + hash(p, q + 91, r) - z]
    nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz)
  }
  return Math.sqrt(nearest)
}

// ---- the ground ----

export const TOP = 13
const ROUND = 0.3
export function rim(angle: number): number {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return (1 / Math.hypot(c / 25, s / 19)) * (1 + 0.13 * noise(c * 1.7 + 3, s * 1.7, 2) + 0.05 * noise(c * 5, s * 5, 8))
}
const ISLE = [-8.5, -5.5] as const
/** Height of the bare ground in meters; the water stands at 0. */
export function ground(x: number, z: number): number {
  const e = Math.hypot((x + 6.5) / 15.5, (z + 4.5) / 12) + 0.2 * noise(x * 0.13 + 4, 0, z * 0.13) + 0.07 * noise(x * 0.45, 3, z * 0.45) - 1
  const shore = e < 0 ? Math.max(-4.2, e * 11) : 1.35 * (1 - Math.exp(-e * 3))
  const d = Math.hypot(x - ISLE[0], (z - ISLE[1]) * 1.25) + 0.7 * noise(x * 0.6, 1, z * 0.6)
  const h = Math.max(shore, 1.15 - d * d * 0.24 - (d > 2.6 ? (d - 2.6) * 1.6 : 0))
  return h + 0.22 * layers(x * 0.35, 7, z * 0.35) * smooth(-1, 0.6, h) + 0.07 * layers(x * 1.6, 2, z * 1.6, 3)
}
export const ceiling = (x: number, z: number): number => {
  const c = Math.pow(Math.min(1, Math.hypot(x, z) / rim(Math.atan2(z, x))), 1 / ROUND)
  return TOP * Math.sqrt(1 - c * c)
}

// ---- one closed surface: floor, wall, ceiling ----

/** Steps around, over the floor, and up the wall. */
export const AROUND = 540
export const FLOOR_ROWS = 96
export const WALL_ROWS = 90
const ROWS = FLOOR_ROWS + WALL_ROWS
export interface Shell { positions: Float32Array; rows: number; /** Where the wall begins near the floor, per angle. */ inner: Float32Array; /** Where the water meets it. */ shore: Float32Array }
let shell: Shell | null = null
export function caveShell(): Shell {
  if (shell) return shell
  const positions = new Float32Array(AROUND * ROWS * 3)
  for (let i = 0; i < AROUND; i++) {
    const a = (i / AROUND) * Math.PI * 2
    const [R, ca, sa] = [rim(a), Math.cos(a), Math.sin(a)]
    const foot = ground(ca * R, sa * R)
    for (let j = 0; j < ROWS; j++) {
      let [x, y, z] = [0, 0, 0]
      if (j < FLOOR_ROWS) {
        const r = R * Math.pow((j + 0.02) / (FLOOR_ROWS - 1), 0.8)
        ;[x, z] = [ca * r, sa * r]
        y = ground(x, z)
      } else {
        const f = (j - FLOOR_ROWS + 1) / WALL_ROWS
        const p = Math.pow(f, 1.15) * (Math.PI / 2) * 0.998
        const r = R * Math.pow(Math.cos(p), ROUND)
        ;[x, y, z] = [ca * r, foot + (TOP - foot) * Math.sin(p), sa * r]
        const d = ((0.62 - cells(x * 0.36, y * 0.42, z * 0.36)) * 2.5 + (0.55 - cells(x * 0.95 + 4, y * 1.05, z * 0.95)) * 0.62
          + layers(x * 0.22, y * 0.22, z * 0.22) * 2.4 + layers(x * 1.4, y * 2.2, z * 1.4, 3) * 0.35) * smooth(0, 0.06, f)
        const up = smooth(0.45, 0.85, f)
        x -= ca * d * (1 - up)
        z -= sa * d * (1 - up)
        y -= d * up * 0.9 - d * 0.15 * (1 - up)
      }
      positions.set([x, y, z], (j * AROUND + i) * 3)
    }
  }
  const [inner, shore] = [new Float32Array(AROUND), new Float32Array(AROUND)]
  for (let i = 0; i < AROUND; i++) {
    let [least, wet] = [Infinity, 0]
    for (let j = FLOOR_ROWS - 1; j < ROWS; j++) {
      const o = (j * AROUND + i) * 3
      const [y, r] = [positions[o + 1]!, Math.hypot(positions[o]!, positions[o + 2]!)]
      if (y < 2.4) least = Math.min(least, r)
      if (y <= 0.15) wet = r
      if (y > 4) break
    }
    inner[i] = least
    shore[i] = wet || least
  }
  return (shell = { positions, rows: ROWS, inner, shore })
}
const turnOf = (angle: number) => ((Math.round((angle / (Math.PI * 2)) * AROUND) % AROUND) + AROUND) % AROUND
export const innerRadius = (angle: number): number => caveShell().inner[turnOf(angle)]!
export const inCave = (x: number, z: number, margin: number): boolean => Math.hypot(x, z) < innerRadius(Math.atan2(z, x)) - margin

// ---- the jetty, exactly on the squares ----

/** Top of the planks in meters. */
export const DECK = 0.55
/** Corner squares of the planks, one square wide: out from the shore, then over to the isle. */
export const PLANKS: readonly (readonly [number, number])[] = [
  ...Array.from({ length: 8 }, (_, i) => [23 - i, 17] as const),
  ...Array.from({ length: 4 }, (_, i) => [16, 16 - i] as const),
  [15, 13], [14, 13], [13, 13],
]
const planks = new Set(PLANKS.map(([x, y]) => `${x},${y}`))
export const onDeck = (x: number, y: number): boolean => planks.has(`${Math.floor(x)},${Math.floor(y)}`)

// ---- rocks and stalagmites ----

export interface Stone { x: number; z: number; size: [number, number, number]; turn: number; tilt: [number, number] }
export interface Spike { x: number; z: number; width: number; height: number; turn: number }
let scattered: { boulders: Stone[]; pebbles: Stone[]; spikes: Spike[] } | null = null
export function rocks(): { boulders: Stone[]; pebbles: Stone[]; spikes: Spike[] } {
  if (scattered) return scattered
  const next = random(7)
  const between = (a: number, b: number) => a + (b - a) * next()
  const free = (x: number, z: number) => !onDeck(...toSquares(x, z))
  const [boulders, pebbles, spikes]: [Stone[], Stone[], Spike[]] = [[], [], []]
  const stone = (x: number, z: number, s: number, flat: [number, number]): Stone => ({ x, z, size: [s, s * between(...flat), s * between(0.8, 1.25)], turn: next() * 6, tilt: [between(-0.3, 0.3), between(-0.3, 0.3)] })
  for (let i = 0; i < 1900; i++) {
    const [a, r] = [next() * 6.283, Math.sqrt(next()) * 26]
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    const s = between(0.04, 0.17) * (next() < 0.1 ? 1.9 : 1)
    if (!inCave(x, z, 0.6) || ground(x, z) < -1.2 || (noise(x * 0.4, 5, z * 0.4) < -0.15 && ground(x, z) > 0.2)) continue
    pebbles.push(stone(x, z, s, [0.6, 1]))
  }
  for (let i = 0; i < 150; i++) {
    const a = next() * 6.283
    const r = innerRadius(a) - between(0.2, 2.6) * next() - 0.3
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    const s = between(0.35, 1.25)
    // Small ones lie where four squares meet, so that nobody has to stand in them.
    const [sx, sz] = s > 0.5 ? [x, z] : toMeters(...(toSquares(x, z).map(Math.round) as [number, number]))
    if (ground(sx, sz) >= -2.5 && inCave(sx, sz, 0.2) && free(sx, sz)) boulders.push(stone(sx, sz, s, [0.7, 1.1]))
  }
  for (const [x, z, s] of [[1.2, -3.2, 0.9], [-2.5, 6.6, 0.8], [-9.9, -6.6, 0.8], [9.5, -3.6, 1.1], [3.6, 7.9, 0.9], [-15, 4.9, 0.9], [-12.5, 2.2, 0.6], [12.6, 1.4, 1], [15.8, -4.4, 0.95]] as const) boulders.push(stone(x, z, s, [0.8, 1.1]))
  const spike = (x: number, z: number, width: number, height: number) => { if (free(x, z)) spikes.push({ x, z, width, height, turn: next() * 6 }) }
  for (const [x, z, w, h] of [
    [-10, -7.2, 0.75, 3.1], [-9.1, -7.7, 0.45, 1.7], [-10.9, -6.5, 0.4, 1.2], [12.5, -6.5, 0.8, 3], [13.4, -5.6, 0.5, 1.7], [-14.2, -9.2, 0.9, 5.2], [-1.5, -12.5, 0.9, 5], [-3, -13, 0.55, 3.6],
    [14.8, 4.6, 0.7, 2.4], [-4.4, 8.4, 0.6, 2.1], [-3.5, 8.9, 0.4, 1.2], [-18.2, -1, 0.7, 3.9]] as const) spike(x, z, w, h)
  for (let i = 0; i < 34; i++) {
    const a = next() * 6.283
    const r = innerRadius(a) - between(0.6, 2.4)
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    const [w, h] = [between(0.16, 0.42), between(0.6, 1.9)]
    if (ground(x, z) > -2) spike(x, z, w, h)
  }
  return (scattered = { boulders, pebbles, spikes })
}

// ---- what it means for a fight ----

/** Deeper than this nobody wades, in meters. */
const DEEP = -0.45
let bodies: { x: number; z: number; r: number }[] | null = null
export function blocks(x: number, y: number): 'none' | 'movement' | 'sight' {
  const [mx, mz] = toMeters(x, y)
  if (!inCave(mx, mz, 0)) return 'sight'
  if (onDeck(x, y)) return 'none'
  if (ground(mx, mz) < DEEP) return 'movement'
  bodies ??= [
    ...rocks().boulders.filter((b) => b.size[0] > 0.5).map((b) => ({ x: b.x, z: b.z, r: b.size[0] * 0.95 })),
    ...rocks().spikes.filter((s) => s.width > 0.35).map((s) => ({ x: s.x, z: s.z, r: s.width })),
  ]
  return bodies.some((b) => (b.x - mx) ** 2 + (b.z - mz) ** 2 < b.r * b.r) ? 'movement' : 'none'
}
/** Wading is slow. */
export function rough(x: number, y: number): boolean {
  if (onDeck(x, y)) return false
  const h = ground(...toMeters(x, y))
  return h < -0.02 && h >= DEEP
}
/** Height of the ground one stands on, in squares. */
export function height(x: number, y: number): number {
  return (onDeck(x, y) ? DECK : Math.max(-0.4, ground(...toMeters(x, y)))) / METERS
}
