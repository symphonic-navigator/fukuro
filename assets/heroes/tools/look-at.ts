// A small eye for tools: which triangle one sees where, from any side. It has no light and needs no graphics chip.
import type { Vec } from '@fukuro/body'

/** Something to look at. `clear` says that there is nothing at a place of the picture, although a triangle lies there. */
export interface Thing { place: Float32Array; triangles: ArrayLike<number>; uv?: ArrayLike<number>; clear?: (u: number, v: number) => boolean }
export interface View { /** Where the eye looks. */ to: Vec; /** Which way it is above. */ up?: Vec; middle: Vec; /** So much of the world is as wide as the picture. */ wide: number; size: number }
export interface Seen { /** Which triangle of all things together, or -1. */ id: Int32Array; far: Float32Array; size: number; /** Where the triangles of each thing begin. */ first: number[] }

export function see(things: readonly Thing[], { to, up = [0, 1, 0], middle, wide, size }: View): Seen {
  const unit = (v: Vec): Vec => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
  const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const look = unit(to)
  const right = unit(cross(look, Math.abs(look[1]) > 0.99 ? [0, 0, 1] : up))
  const above = cross(right, look)
  const id = new Int32Array(size * size).fill(-1)
  const far = new Float32Array(size * size).fill(Infinity)
  const first: number[] = []
  let count = 0
  const scale = size / wide
  for (const { place, triangles, uv, clear } of things) {
    first.push(count)
    const flat = new Float32Array(place.length)
    for (let i = 0; i < place.length; i += 3) {
      const [x, y, z] = [place[i]! - middle[0], place[i + 1]! - middle[1], place[i + 2]! - middle[2]]
      flat[i] = (x * right[0] + y * right[1] + z * right[2]) * scale + size / 2
      flat[i + 1] = size / 2 - (x * above[0] + y * above[1] + z * above[2]) * scale
      flat[i + 2] = x * look[0] + y * look[1] + z * look[2]
    }
    for (let t = 0; t < triangles.length; t += 3) {
      const [a, b, c] = [triangles[t]!, triangles[t + 1]!, triangles[t + 2]!]
      const ax = flat[a * 3]!, ay = flat[a * 3 + 1]!, az = flat[a * 3 + 2]!, bx = flat[b * 3]!, by = flat[b * 3 + 1]!, bz = flat[b * 3 + 2]!, cx = flat[c * 3]!, cy = flat[c * 3 + 1]!, cz = flat[c * 3 + 2]!
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
      if (Math.abs(area) < 1e-9) continue
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(size - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(size - 1, Math.floor(Math.max(ay, by, cy) - 0.5))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const [px, py] = [x + 0.5, y + 0.5]
        const v = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area
        const w = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area
        if (v < 0 || w < 0 || v + w > 1) continue
        const [z, at] = [az + (bz - az) * v + (cz - az) * w, y * size + x]
        if (z >= far[at]!) continue
        if (clear && uv && clear(uv[a * 2]! * (1 - v - w) + uv[b * 2]! * v + uv[c * 2]! * w, uv[a * 2 + 1]! * (1 - v - w) + uv[b * 2 + 1]! * v + uv[c * 2 + 1]! * w)) continue
        far[at] = z
        id[at] = count + t / 3
      }
    }
    count += triangles.length / 3
  }
  return { id, far, size, first }
}
/** Directions all around, evenly. */
export function around(count: number): Vec[] {
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - ((i + 0.5) / count) * 2
    const [r, a] = [Math.sqrt(1 - y * y), i * Math.PI * (3 - Math.sqrt(5))]
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  })
}
