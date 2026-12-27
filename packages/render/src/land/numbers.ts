// Numbers for shapes that look grown: noise, scattered points, soft steps. Always the same for the same place. No graphics in here.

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
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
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
