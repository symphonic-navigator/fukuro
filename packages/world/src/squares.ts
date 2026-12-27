// The squares of a fight: a window into the ground, as plain data for whoever knows the rules of moving on it.
// Whoever can walk through somewhere can also fight through it.
import { FAR, type Ground, type Location } from './grid.ts'
import { STEEP } from './hills.ts'
import { CELLS } from './shapes.ts'
import { sees } from './sight.ts'
import { Footing, linkIs, WALKER, type Now } from './ways.ts'

/** "x,y" on layer 0, "x,y,layer" on the others. */
export const squareKey = (x: number, y: number, layer = 0): string => (layer === 0 ? `${x},${y}` : `${x},${y},${layer}`)

export interface SquareMap {
  width: number
  height: number
  /** Nothing passes, no step and no look. */
  walls: string[]
  /** One can look over it. */
  obstacles: string[]
  difficult: string[]
  /** The corner of the window with the lowest numbers. Without it: 0, 0. */
  origin?: [number, number]
  /** In feet. A square on a higher layer only exists if it stands here; on layer 0 everything without a height lies at 0. */
  heights?: Record<string, number>
  /** How high walls reach, where it is not 10 feet above their ground. */
  tops?: Record<string, number>
  /** Hills: ground all the way down, so nothing passes below them. */
  solid?: string[]
  /** Slopes on which every step up counts double. */
  steep?: string[]
  /** No floor, but nothing in the way of a look. */
  holes?: string[]
  /** "3,4|4,4": between these two neighbours stands a thin wall. */
  edges?: string[]
  /** The same, but one can look across: an edge, a railing. */
  ledges?: string[]
  /** Only by squeezing. */
  tight?: string[]
  /** Neighbours on different layers, and what is climbed or jumped. The cost counts feet. */
  links?: { from: string; to: string; kind: string; cost: number; oneWay?: boolean }[]
}
interface Patch { x: number; y: number; layer: number; key: string; cells: number[]; open: boolean }
export interface Squares {
  map: SquareMap
  /** Where somebody stands who is on a square. */
  spots: Map<string, Location>
  /** The square somebody stands on, or the closest one that shares their floor. */
  squareOf(at: Location): { x: number; y: number; layer: number } | null
}

/** `window` in squares: from the corner, so many. Without it: everything. */
export function cutSquares(ground: Ground, now: Now, window?: { at: [number, number]; size: [number, number] }): Squares {
  const [allX, allY] = [Math.ceil(ground.width / CELLS), Math.ceil(ground.height / CELLS)]
  const [x0, y0] = window ? [Math.max(0, window.at[0]), Math.max(0, window.at[1])] : [0, 0]
  const [x1, y1] = window ? [Math.min(allX, window.at[0] + window.size[0]), Math.min(allY, window.at[1] + window.size[1])] : [allX, allY]
  // People are left out: the rules know who stands where.
  const footing = new Footing(ground, { objects: now.objects, ...(now.effects ? { effects: now.effects } : {}) }, { ...WALKER, tight: 1, opens: false, tall: 5 }, false)
  const patchOf = new Map<number, Patch>()
  const bySquare = new Map<string, Patch[]>()
  const patches: Patch[] = []
  const cellsOf = function* (x: number, y: number) {
    for (let cy = y * CELLS; cy < (y + 1) * CELLS && cy < ground.height; cy++) for (let cx = x * CELLS; cx < (x + 1) * CELLS && cx < ground.width; cx++) yield { cell: cy * ground.width + cx, middle: [1, 2].includes(cx - x * CELLS) && [1, 2].includes(cy - y * CELLS) }
  }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const inside = new Map<number, boolean>()
    for (const { cell, middle } of cellsOf(x, y)) for (let s = ground.first[cell]!; s < ground.first[cell + 1]!; s++) if (footing.cost(s) > 0) inside.set(s, middle)
    const groups: number[][] = []
    const seen = new Set<number>()
    for (const seed of inside.keys()) {
      if (seen.has(seed)) continue
      const group = [seed]
      seen.add(seed)
      for (const id of group) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = footing.step(id, dx, dy)
        if (inside.has(next) && !seen.has(next)) { seen.add(next); group.push(next) }
      }
      groups.push(group)
    }
    const here: Patch[] = []
    for (const cells of groups.sort((a, b) => b.length - a.length)) {
      const count = new Map<number, number>()
      for (const id of cells) count.set(ground.layers[id]!, (count.get(ground.layers[id]!) ?? 0) + (inside.get(id) ? 1.5 : 1))
      let layer = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([l]) => l).find((l) => !here.some((p) => p.layer === l))
      // Two sides of a thin wall inside one square: the smaller one gets a number nobody else has.
      if (layer === undefined) for (layer = Math.max(1, ground.layerCount); here.some((p) => p.layer === layer);) layer++
      const middle = cells.filter((id) => inside.get(id)).length
      const patch: Patch = { x, y, layer, key: squareKey(x, y, layer), cells, open: cells.length >= (CELLS * CELLS) / 2 && middle >= 3 }
      here.push(patch)
      patches.push(patch)
      for (const id of cells) patchOf.set(id, patch)
    }
    if (here.length > 0) bySquare.set(`${x},${y}`, here)
  }

  // Two squares are neighbours if somebody can step across.
  const beside = new Map<Patch, Set<Patch>>()
  for (const patch of patches) for (const id of patch.cells) for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
    const other = patchOf.get(footing.step(id, dx, dy))
    if (!other || other === patch) continue
    for (const [a, b] of [[patch, other], [other, patch]] as const) beside.set(a, (beside.get(a) ?? new Set<Patch>()).add(b))
  }
  const neighbours = (p: Patch): Patch[] => [...(beside.get(p) ?? [])]
  const tight = openTight(patches, neighbours)

  const map: SquareMap = { width: x1 - x0, height: y1 - y0, walls: [], obstacles: [], difficult: [] }
  if (x0 !== 0 || y0 !== 0) map.origin = [x0, y0]
  const heights: Record<string, number> = {}
  const tops: Record<string, number> = {}
  const [holes, edges, ledges, solid, steep]: string[][] = [[], [], [], [], []] as [string[], string[], string[], string[], string[]]
  const links: NonNullable<SquareMap['links']> = []
  const spots = new Map<string, Location>()
  const usable = patches.filter((p) => p.open || tight.has(p))
  for (const patch of usable) {
    const { key, cells, layer, x, y } = patch
    const height = Math.round(cells.reduce((sum, id) => sum + ground.heights[id]!, 0) / cells.length * 2) / 2
    if (layer > 0 || Math.abs(height) >= 0.5) heights[key] = height
    if (height >= 0.5 && ground.thick[cells[0]!]! >= FAR) {
      solid.push(key)
      if (slopeOf(ground, cells) >= STEEP - 1e-3) steep.push(key)
    }
    if (cells.filter((id) => ground.rough[id] || (now.effects && footing.cost(id) >= 2 && ground.clear[id]! >= WALKER.wide)).length > cells.length / 4) map.difficult.push(key)
    const middle = ground.surfaceAt({ x: x + 0.5, y: y + 0.5, layer: ground.layers[cells[0]!]! })
    const best = cells.reduce((a, b) => (ground.clear[b]! > ground.clear[a]! ? b : a))
    spots.set(key, cells.includes(middle) && ground.clear[middle]! >= WALKER.wide ? { x: x + 0.5, y: y + 0.5, layer: ground.layers[middle]! } : ground.spot(best))
  }
  const layers = Math.max(1, ground.layerCount)
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let layer = 0; layer < layers; layer++) {
    const key = squareKey(x, y, layer)
    if (spots.has(key)) continue
    let [floor, sight, middle, low, base, top] = [0, 0, false, 0, NaN, -Infinity]
    for (const { cell, middle: isMiddle } of cellsOf(x, y)) {
      let height = layer === 0 ? 0 : NaN
      for (let s = ground.first[cell]!; s < ground.first[cell + 1]!; s++) if (ground.layers[s] === layer && ground.there(s, now.objects)) { height = ground.heights[s]!; floor++ }
      if (Number.isNaN(height)) continue
      for (const b of ground.blocksOf(cell)) {
        if (b.bottom >= height + 5 || b.top <= height + 2 || (b.gate > 0 && !ground.gateIs(b.gate, now.objects))) continue
        if (b.sight && b.top > height + 5) { sight++; middle ||= isMiddle } else low++
        base = Number.isNaN(base) ? height : Math.min(base, height)
        top = Math.max(top, b.top)
        break
      }
    }
    const wall = sight > (CELLS * CELLS) / 2 || middle
    if (wall) map.walls.push(key)
    else if (layer === 0) (floor === 0 && low === 0 ? holes : map.obstacles).push(key)
    else if (low > 0 || floor > 0) map.obstacles.push(key)
    else continue
    const lowest = Number.isNaN(base) ? 0 : base
    if (layer > 0 || Math.abs(lowest) >= 0.5) heights[key] = lowest
    if (wall && Math.abs(top - lowest - 10) >= 0.5) tops[key] = Math.min(top, 1e4)
  }
  for (const patch of usable) {
    const near = neighbours(patch)
    for (const other of near) if (other.layer !== patch.layer && usable.includes(other) && patches.indexOf(patch) < patches.indexOf(other)) links.push({ from: patch.key, to: other.key, kind: 'step', cost: 5 })
    for (const other of bySquare.get(`${patch.x},${patch.y}`)!) if (other.layer > patch.layer && other.layer >= layers && usable.includes(other)) edges.push(`${patch.key}|${other.key}`)
    for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
      const other = bySquare.get(`${patch.x + dx},${patch.y + dy}`)?.find((p) => p.layer === patch.layer && (p.open || tight.has(p)))
      if (other && !near.includes(other)) (sees(ground, spots.get(patch.key)!, spots.get(other.key)!, now) === 'blocked' ? edges : ledges).push(`${patch.key}|${other.key}`)
    }
  }
  const squareOf: Squares['squareOf'] = (at) => {
    const id = ground.surfaceAt(at)
    const own = patchOf.get(id)
    if (own && spots.has(own.key)) return { x: own.x, y: own.y, layer: own.layer }
    // Somebody stands at the edge of a square that does not count: the closest one next to it.
    const height = id < 0 ? 0 : ground.heights[id]!
    let [best, least] = [null as Patch | null, Infinity]
    for (const patch of usable) {
      if (Math.abs(patch.x + 0.5 - at.x) > 3 || Math.abs(patch.y + 0.5 - at.y) > 3) continue
      const spot = spots.get(patch.key)!
      const far = Math.hypot(spot.x - at.x, spot.y - at.y) + Math.abs(ground.heightAt(spot) - height) + (sees(ground, at, spot, now) === 'blocked' ? 10 : 0)
      if (far < least) [best, least] = [patch, far]
    }
    return best && { x: best.x, y: best.y, layer: best.layer }
  }
  for (const link of ground.plan.links ?? []) {
    if (!linkIs(link, now.objects)) continue
    const [a, b] = [link.from, link.to].map(([x, y, h]) => { const at = ground.locate(x, y, h); return at && squareOf(at) })
    if (!a || !b) continue
    const climb = Math.abs(link.from[2] - link.to[2])
    links.push({ from: squareKey(a.x, a.y, a.layer), to: squareKey(b.x, b.y, b.layer), kind: link.kind, cost: link.kind === 'teleport' ? 5 : Math.max(5, link.kind === 'jump' ? 5 : climb * 4), ...(link.oneWay ? { oneWay: true } : {}) })
  }
  if (Object.keys(heights).length > 0) map.heights = heights
  if (Object.keys(heights).length > 0 && Object.keys(tops).length > 0) map.tops = tops
  for (const [name, list] of Object.entries({ solid, steep, holes, edges, ledges, tight: [...tight].map((p) => p.key) })) if (list.length > 0) Object.assign(map, { [name]: list })
  if (links.length > 0) map.links = links
  return { map, spots, squareOf }
}

/** How many feet the ground rises over one square, wherever it leans. */
function slopeOf(ground: Ground, cells: readonly number[]): number {
  const own = new Set(cells)
  const [across, down] = ([[1, 0], [0, 1]] as const).map(([dx, dy]) => {
    const rises = cells.flatMap((id) => { const next = ground.beside(id, dx, dy); return own.has(next) ? [ground.heights[next]! - ground.heights[id]!] : [] })
    return rises.length === 0 ? 0 : (rises.reduce((a, b) => a + b, 0) / rises.length) * CELLS
  }) as [number, number]
  return Math.hypot(across, down)
}

/**
 * Where one can walk but no square is free enough, such as in a door that stands askew, the squares along the way
 * are opened for squeezing. Only where there is no other way close by.
 */
function openTight(patches: Patch[], neighbours: (p: Patch) => Patch[]): Set<Patch> {
  const tight = new Set<Patch>()
  const done = new Set<Patch>()
  for (const seed of patches) {
    if (seed.open || done.has(seed)) continue
    const cluster = [seed]
    done.add(seed)
    const rim = new Set<Patch>()
    for (const p of cluster) for (const n of neighbours(p)) {
      if (n.open) rim.add(n)
      else if (!done.has(n)) { done.add(n); cluster.push(n) }
    }
    /** Everybody close by who can be reached from here over squares that are open already. */
    const around = (from: Patch): Set<Patch> => {
      const reached = new Map([[from, 0]])
      for (const [p, steps] of reached) if (steps < 4) for (const n of neighbours(p)) if ((n.open || tight.has(n)) && !reached.has(n)) reached.set(n, steps + 1)
      return new Set(reached.keys())
    }
    for (const from of rim) {
      const known = around(from)
      if ([...rim].every((p) => known.has(p))) continue
      // The shortest way through the cluster to somebody who is still missing.
      const before = new Map<Patch, Patch | null>([[from, null]])
      for (const [p] of before) {
        if (p !== from && p.open) {
          if (known.has(p)) continue
          for (let q = before.get(p)!; q !== null && q !== from; q = before.get(q)!) tight.add(q)
          around(from).forEach((q) => known.add(q))
          continue
        }
        for (const n of neighbours(p)) if (!before.has(n) && (n.open ? rim.has(n) : true)) before.set(n, p)
      }
    }
  }
  return tight
}
