// Hills and cliffs of plain ground: only where it rises it is made of many small pieces.
import { hillsAt, reachOf, type Hill } from '@fukuro/world'
import { FOOT } from './actors.ts'
import { BufferAttribute, BufferGeometry, Mesh, type Material } from 'three/webgpu'

export const unitsAt = (hills: readonly Hill[], x: number, y: number): number => (hills.length === 0 ? 0 : hillsAt(hills, x, y) * FOOT)
/** Points along a square, and squares along a piece that is drawn or left out as one. */
const FINE = 4
const PIECE = 16
/** What leans more than this is a cliff: about where nobody walks any more. */
const UPRIGHT = Math.cos((52 * Math.PI) / 180)
type Rect = { at: [number, number]; size: [number, number] }

/** The hilly part of a plain floor from x0, y0 to x1, y1 as meshes, and rectangles for all that is flat. */
export function hillsIn(hills: readonly Hill[], [x0, y0, x1, y1]: readonly [number, number, number, number], material: Material, cliffs: () => Material): { meshes: Mesh[]; flat: Rect[] } {
  const near = hills.map(reachOf).filter(([a, b, c, d]) => c > x0 && d > y0 && a < x1 && b < y1)
  if (near.length === 0) return { meshes: [], flat: [{ at: [x0, y0], size: [x1 - x0, y1 - y0] }] }
  const rises = (x: number, y: number) => near.some(([a, b, c, d]) => c > x && d > y && a < x + 1 && b < y + 1)
  const flat: Rect[] = []
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (rises(x, y)) continue
    const last = flat.at(-1)
    if (last && last.at[1] === y && last.at[0] + last.size[0] === x) last.size[0]++
    else flat.push({ at: [x, y], size: [1, 1] })
  }
  // Rows of the same width become one rectangle.
  const joined: Rect[] = []
  for (const row of flat) {
    const over = joined.find((it) => it.at[0] === row.at[0] && it.size[0] === row.size[0] && it.at[1] + it.size[1] === row.at[1])
    if (over) over.size[1]++
    else joined.push(row)
  }
  const meshes: Mesh[] = []
  let rock: Material | null = null
  for (let py = y0; py < y1; py += PIECE) for (let px = x0; px < x1; px += PIECE) {
    const ground = new Pieces()
    const steep = new Pieces()
    for (let y = py; y < Math.min(y1, py + PIECE); y++) for (let x = px; x < Math.min(x1, px + PIECE); x++) if (rises(x, y)) square(hills, x, y, ground, steep)
    for (const [pieces, of] of [[ground, () => material], [steep, () => (rock ??= cliffs())]] as const) {
      const geometry = pieces.build()
      if (!geometry) continue
      const mesh = new Mesh(geometry, of())
      mesh.castShadow = mesh.receiveShadow = true
      meshes.push(mesh)
    }
  }
  return { meshes, flat: joined }
}
function square(hills: readonly Hill[], x: number, y: number, ground: Pieces, steep: Pieces): void {
  const at = (i: number, j: number): Point => [x + i / FINE, unitsAt(hills, x + i / FINE, y + j / FINE), y + j / FINE]
  const all = Array.from({ length: (FINE + 1) ** 2 }, (_, n) => at(n % (FINE + 1), Math.floor(n / (FINE + 1))))
  // A flat top needs no more than two triangles.
  const step = all.every((p) => p[1] === all[0]![1]) ? FINE : 1
  for (let j = 0; j < FINE; j += step) for (let i = 0; i < FINE; i += step) {
    const [a, b, c, d] = [[i, j], [i, j + step], [i + step, j + step], [i + step, j]].map(([m, n]) => all[n! * (FINE + 1) + m!]!) as [Point, Point, Point, Point]
    // Along the edge between the corners that are closer in height: ridges stay ridges.
    for (const three of Math.abs(a[1] - c[1]) <= Math.abs(b[1] - d[1]) ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) (upright(three as Triangle) < UPRIGHT ? steep : ground).add(three as Triangle)
  }
}
type Point = [number, number, number]
type Triangle = [Point, Point, Point]
/** 1 for flat ground, 0 for a wall. */
function upright([a, b, c]: Triangle): number {
  const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]] as [Point, Point]
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const
  return n[1] / Math.hypot(...n)
}
/** Triangles that share their corners, so that light runs smoothly over them. */
class Pieces {
  #points: number[] = []
  #index: number[] = []
  #known = new Map<string, number>()
  add(three: Triangle): void {
    for (const p of three) {
      const key = p.join()
      let i = this.#known.get(key)
      if (i === undefined) {
        this.#known.set(key, (i = this.#known.size))
        this.#points.push(...p)
      }
      this.#index.push(i)
    }
  }
  build(): BufferGeometry | null {
    if (this.#index.length === 0) return null
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(this.#points), 3))
    geometry.setIndex(this.#index)
    geometry.computeVertexNormals()
    return geometry
  }
}
