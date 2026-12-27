// Three tiling textures, worked out once: rock, ground and moving water.
// Red and green hold the slope of the relief, blue its height, alpha a variation (for water: the bright net on the bottom).
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three/webgpu'
import { smooth } from './shape.ts'

const SIDE = 512
const lattice = new Float32Array(65536).map((_, i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) })
// These functions run millions of times while a place is built. So they make no objects, and they count in whole numbers:
// a remainder of fractions costs many times as much.
/** Place in the table of random numbers for a cell that has been wrapped already. */
const cell = (x: number, y: number, salt: number) => (Math.imul(x + salt * 57, 1597) + Math.imul(y + salt * 131, 51749)) & 65535
/** Tiling gradient noise. */
export function swirl(x: number, y: number, period: number, salt = 0): number {
  const i = Math.floor(x * period) | 0
  const j = Math.floor(y * period) | 0
  const a = x * period - i
  const b = y * period - j
  const u = a * a * a * (a * (a * 6 - 15) + 10)
  const v = b * b * b * (b * (b * 6 - 15) + 10)
  const [side, turn] = [period | 0, salt | 0]
  let left = (i % side) | 0
  if (left < 0) left = (left + side) | 0
  let top = (j % side) | 0
  if (top < 0) top = (top + side) | 0
  const right = left + 1 === side ? 0 : left + 1
  const below = top + 1 === side ? 0 : top + 1
  const p = cell(left, top, turn)
  const q = cell(right, top, turn)
  const r = cell(left, below, turn)
  const s = cell(right, below, turn)
  const n00 = (lattice[p]! * 2 - 1) * a + (lattice[(p + 7919) & 65535]! * 2 - 1) * b
  const n10 = (lattice[q]! * 2 - 1) * (a - 1) + (lattice[(q + 7919) & 65535]! * 2 - 1) * b
  const n01 = (lattice[r]! * 2 - 1) * a + (lattice[(r + 7919) & 65535]! * 2 - 1) * (b - 1)
  const n11 = (lattice[s]! * 2 - 1) * (a - 1) + (lattice[(s + 7919) & 65535]! * 2 - 1) * (b - 1)
  const up = n00 + (n10 - n00) * u
  const low = n01 + (n11 - n01) * u
  return up + (low - up) * v
}
export function cloudy(x: number, y: number, period: number, octaves = 5): number {
  let sum = 0
  let level = 0.5
  for (let i = 0; i < octaves; i++, period *= 2, level *= 0.5) sum += level * swirl(x, y, period)
  return sum
}
function ridges(x: number, y: number, period: number): number {
  let [sum, level] = [0, 0.5]
  for (let i = 0; i < 5; i++, period *= 2, level *= 0.5) sum += level * (1 - Math.abs(swirl(x, y, period, 3)) * 2.4)
  return sum
}
/** Nearest and second nearest scattered point, and a number that belongs to the nearest. */
export function pebbles(x: number, y: number, period: number, salt = 0): [number, number, number] {
  x *= period
  y *= period
  const i = Math.floor(x) | 0
  const j = Math.floor(y) | 0
  const side = period | 0
  let a = 81
  let b = 81
  let id = 0
  for (let q = j - 1; q < j + 2; q++) {
    let row = (q % side) | 0
    if (row < 0) row = (row + side) | 0
    for (let p = i - 1; p < i + 2; p++) {
      let column = (p % side) | 0
      if (column < 0) column = (column + side) | 0
      const k = cell(column, row, (salt + 9) | 0)
      const r = lattice[k]!
      const dx = p + r - x
      const dy = q + lattice[(k + 7919) & 65535]! - y
      const d = dx * dx + dy * dy
      if (d < a) {
        b = a
        a = d
        id = r
      } else if (d < b) b = d
    }
  }
  return [Math.sqrt(a), Math.sqrt(b), id]
}
const down = (a: number, b: number, x: number) => 1 - smooth(b, a, x)

export type Relief = (x: number, y: number) => [height: number, variation: number]
const rock: Relief = (x, y) => {
  const w = [x + cloudy(x, y, 5, 3) * 0.07, y + cloudy(x + 0.37, y, 5, 3) * 0.07] as const
  const [c, d] = [pebbles(...w, 7), pebbles(...w, 19, 1)]
  const h = 0.45 * ridges(...w, 4) + 0.5 * cloudy(x, y, 8) + 0.16 * (1 - c[0]) * (0.5 + c[2]) + 0.05 * (1 - d[0]) - 0.16 * (1 - smooth(0, 0.07, c[1] - c[0])) - (d[2] > 0.4 ? 0.05 * (1 - smooth(0, 0.09, d[1] - d[0])) : 0)
  return [h, 0.5 + cloudy(x + 0.2, y, 3, 4) * 1.1]
}
const gravel: Relief = (x, y) => {
  const w = [x + cloudy(x, y, 5, 3) * 0.07, y + cloudy(x + 0.37, y, 5, 3) * 0.07] as const
  const [a, b, c] = [pebbles(...w, 11), pebbles(...w, 26, 1), pebbles(x, y, 60, 2)]
  const big = a[2] > 0.55 ? down(0.5, 0.1, a[0]) : 0
  const small = b[2] > 0.35 ? down(0.5, 0.08, b[0]) : 0
  const grain = down(0.55, 0.1, c[0])
  return [0.3 + 0.55 * cloudy(x, y, 4) + 0.35 * Math.max(big * 0.8, small * 0.5, grain * 0.22), 0.5 + cloudy(x + 0.6, y, 4, 4) * 0.9 + (a[2] - 0.6) * big * 0.8 + (b[2] - 0.6) * small * 0.5]
}
const water: Relief = (x, y) => {
  const w = [x + cloudy(x, y, 5, 3) * 0.07, y + cloudy(x + 0.37, y, 5, 3) * 0.07] as const
  const c = pebbles(x + swirl(x, y, 9, 5) * 0.035, y + swirl(x, y, 9, 6) * 0.035, 9)
  return [0.5 + 0.9 * (swirl(...w, 6) * 0.5 + swirl(...w, 13) * 0.28 + swirl(...w, 27) * 0.13 + swirl(x, y, 51) * 0.05), Math.pow(1 - smooth(0, 0.55, c[1] - c[0]), 2.4)]
}
/** Works out a tile as bytes: slope, height and variation. */
export function tile(relief: Relief, strength: number, side = SIDE): Uint8Array<ArrayBuffer> {
  const [heights, data] = [new Float32Array(side * side), new Uint8Array(side * side * 4)]
  const byte = (n: number) => Math.max(0, Math.min(255, Math.round(n * 255)))
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const [h, v] = relief((i + 0.5) / side, (j + 0.5) / side)
    heights[j * side + i] = h
    data[(j * side + i) * 4 + 3] = byte(v)
  }
  const mask = side - 1
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const o = (j * side + i) * 4
    data[o] = byte(0.5 - (heights[j * side + ((i + 1) & mask)]! - heights[j * side + ((i - 1) & mask)]!) * strength * 0.5)
    data[o + 1] = byte(0.5 - (heights[((j + 1) & mask) * side + i]! - heights[((j - 1) & mask) * side + i]!) * strength * 0.5)
    data[o + 2] = byte(heights[j * side + i]!)
  }
  return data
}
function bake(relief: Relief, strength: number): DataTexture {
  const data = tile(relief, strength)
  const map = new DataTexture(data, SIDE, SIDE, RGBAFormat, UnsignedByteType)
  map.wrapS = map.wrapT = RepeatWrapping
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
let baked: { rock: DataTexture; gravel: DataTexture; water: DataTexture } | null = null
/** Sharper at flat angles, for a price: on a weak machine this alone is a third of the cave. */
export function sharpen(samples: number): void {
  for (const map of Object.values(caveTextures())) {
    if (map.anisotropy === samples) continue
    map.anisotropy = samples
    map.needsUpdate = true
  }
}
export const caveTextures = () => (baked ??= { rock: bake(rock, 6.5), gravel: bake(gravel, 5.5), water: bake(water, 13) })
