// The ground as cells of a quarter square. It is worked out from the shapes and never saved.
import { CELLS, coverOf, type Area, type Gate, type GroundPlan, type Shape } from './shapes.ts'

/** x and y count squares, with fractions. A layer only tells floors apart that lie above each other; it says nothing about height. */
export interface Location { x: number; y: number; layer: number }
/** Object → its state. Whoever is not named is in no state that any gate knows. */
export type ObjectStates = Readonly<Record<string, string>>

/** The highest step one takes without climbing, in feet. A slope of 45 degrees rises 1.25 per cell. */
export const STEP = 1.5
/** Lower than this nobody walks upright. */
export const HEADROOM = 6
const THICK = 1
/** As thick as the ground itself: there is nothing below it. */
export const FAR = 1e4
export const WAYS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
export const WAYS8 = [...WAYS4, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const

/** Nothing is so thin that it slips between two cells. */
const tightly = (area: Area): Area => ({ ...area, size: [Math.max(area.size[0], 0.26), Math.max(area.size[1], 0.26)] })
interface Block { bottom: number; top: number; sight: boolean; gate: number }
/**
 * Every cell has a list of surfaces to stand on, the lowest first. A surface is a number; all arrays below go by it.
 * Doors change nothing here: what a gate decides is looked up when somebody asks.
 */
export class Ground {
  readonly plan: GroundPlan
  /** In cells. */
  readonly width: number
  readonly height: number
  /** The surfaces of cell c are first[c] to first[c + 1] - 1. */
  readonly first: Uint32Array
  readonly cellOf: Uint32Array
  readonly heights: Float32Array
  readonly layers: Uint8Array
  /** Cells to the next wall or edge, itself included. 0: nobody stands here, or not even squeezes through. */
  readonly clear: Uint8Array
  /** Feet up to what is above. */
  readonly room: Float32Array
  readonly rough: Uint8Array
  /** How far the floor reaches down, in feet. */
  readonly thick: Float32Array
  /** The surface is part of a gate (index + 1). */
  readonly floorGate: Uint8Array
  /** A gate stands on the surface (index + 1). */
  readonly wallGate: Uint8Array
  readonly gates: readonly Gate[]
  readonly layerCount: number
  #blocks: (Block[] | undefined)[]

  constructor(plan: GroundPlan) {
    this.plan = plan
    this.gates = plan.gates ?? []
    if (this.gates.length > 254) throw new Error('more than 254 gates in one ground')
    const [w, h] = [Math.round(plan.size[0] * CELLS), Math.round(plan.size[1] * CELLS)]
    this.width = w
    this.height = h
    type Surface = { height: number; thick: number; gate: number; order: number }
    const found: Surface[][] = Array.from({ length: w * h }, () => [])
    const blocks: (Block[] | undefined)[] = (this.#blocks = new Array(w * h))
    const roughAt: { cell: number; height: number | undefined }[] = []
    const block = (cell: number, b: Block) => (blocks[cell] ??= []).push(b)
    const paint = (shape: Shape, gate: number, order: number) => {
      const cover = coverOf(shape.kind === 'solid' ? tightly(shape.area) : shape.area)
      const [x0, x1] = [Math.max(0, Math.floor(cover.x0 * CELLS)), Math.min(w - 1, Math.ceil(cover.x1 * CELLS))]
      const [y0, y1] = [Math.max(0, Math.floor(cover.y0 * CELLS)), Math.min(h - 1, Math.ceil(cover.y1 * CELLS))]
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const along = cover.at((x + 0.5) / CELLS, (y + 0.5) / CELLS)
        if (along === null) continue
        const cell = y * w + x
        if (shape.kind === 'floor') found[cell]!.push({ height: shape.height, thick: shape.thickness ?? THICK, gate, order })
        else if (shape.kind === 'slope') found[cell]!.push({ height: shape.from + (shape.to - shape.from) * along, thick: shape.thickness ?? THICK, gate, order })
        else if (shape.kind === 'solid') block(cell, { bottom: shape.bottom, top: shape.top, sight: shape.blocks === 'sight', gate })
        else if (shape.kind === 'hole') found[cell] = found[cell]!.filter((s) => s.gate > 0 || Math.abs(s.height - shape.height) > STEP)
        else roughAt.push({ cell, height: shape.height })
      }
    }
    const { terrain } = plan
    if (terrain) for (let c = 0; c < w * h; c++) {
      found[c]!.push({ height: terrain.height[c]!, thick: FAR, gate: 0, order: -1 })
      if (terrain.blocks[c]) block(c, { bottom: -FAR, top: terrain.blocks[c] === 2 ? FAR : terrain.height[c]! + 3, sight: terrain.blocks[c] === 2, gate: 0 })
      if (terrain.rough[c]) roughAt.push({ cell: c, height: undefined })
    }
    plan.shapes.forEach((shape, i) => paint(shape, 0, i))
    this.gates.forEach((gate, i) => paint(gate.shape, i + 1, plan.shapes.length + i))

    this.first = new Uint32Array(w * h + 1)
    let count = 0
    for (let c = 0; c < w * h; c++) {
      const here = found[c]!.sort((a, b) => a.height - b.height || a.order - b.order)
      // What lies buried in the thickness of something else is no ground, and of two at the same height one is enough.
      found[c] = here.filter((s, i) => !here.some((o, j) => j !== i && o.gate === 0 && ((o.height > s.height && o.height - o.thick <= s.height) || (o.height === s.height && j < i))))
      this.first[c] = count
      count += found[c]!.length
    }
    this.first[w * h] = count
    this.cellOf = new Uint32Array(count)
    this.heights = new Float32Array(count)
    this.layers = new Uint8Array(count)
    this.clear = new Uint8Array(count)
    this.room = new Float32Array(count)
    this.rough = new Uint8Array(count)
    this.thick = new Float32Array(count)
    this.floorGate = new Uint8Array(count)
    this.wallGate = new Uint8Array(count)
    const orders = new Int32Array(count)
    const free = new Uint8Array(count)
    for (let c = 0; c < w * h; c++) {
      for (const [i, s] of found[c]!.entries()) {
        const id = this.first[c]! + i
        this.cellOf[id] = c
        this.heights[id] = s.height
        this.floorGate[id] = s.gate
        this.thick[id] = s.thick
        orders[id] = s.order
        const above = found[c]![i + 1]
        let room = above ? above.height - above.thick - s.height : FAR
        let stands = true
        for (const b of blocks[c] ?? []) {
          if (b.top <= s.height + STEP) continue
          if (b.bottom >= s.height + HEADROOM) room = Math.min(room, b.bottom - s.height)
          else if (b.gate > 0) this.wallGate[id] = b.gate
          else stands = false
        }
        this.room[id] = room
        free[id] = stands && room >= HEADROOM ? 1 : 0
      }
    }
    for (const { cell, height } of roughAt) for (let id = this.first[cell]!; id < this.first[cell + 1]!; id++) if (height === undefined || Math.abs(this.heights[id]! - height) <= STEP) this.rough[id] = 1
    this.layerCount = this.#findLayers(orders)
    this.#measure(free)
  }

  /** The closest surface at this height next to a cell that can be stepped on, whether something stands there or not. */
  beside(id: number, dx: number, dy: number): number {
    const cell = this.cellOf[id]!
    const [x, y] = [(cell % this.width) + dx, Math.floor(cell / this.width) + dy]
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return -1
    return this.closest(y * this.width + x, this.heights[id]!, STEP)
  }
  closest(cell: number, height: number, within: number): number {
    let [best, least] = [-1, within + 1e-3]
    for (let s = this.first[cell]!; s < this.first[cell + 1]!; s++) {
      const far = Math.abs(this.heights[s]! - height)
      if (far < least) [best, least] = [s, far]
    }
    return best
  }
  /**
   * Surfaces spread to where one can step, and begin a new layer where they would come to lie above themselves.
   * Doors and whatever stands around have no say, so the numbers do not change with them.
   */
  #findLayers(orders: Int32Array): number {
    const count = this.heights.length
    const NONE = 255
    this.layers.fill(NONE)
    const seeds = Array.from({ length: count }, (_, id) => id).sort((a, b) => orders[a]! - orders[b]! || a - b)
    const mark = new Int32Array(this.width * this.height).fill(-1)
    let layers = 0
    let sheet = 0
    for (const seed of seeds) {
      if (this.layers[seed] !== NONE) continue
      const members = [seed]
      mark[this.cellOf[seed]!] = sheet
      for (let i = 0; i < members.length; i++) for (const [dx, dy] of WAYS4) {
        const next = this.beside(members[i]!, dx, dy)
        if (next < 0 || this.layers[next] !== NONE || mark[this.cellOf[next]!] === sheet) continue
        mark[this.cellOf[next]!] = sheet
        members.push(next)
      }
      sheet++
      // The lowest number that none of these cells has given away yet.
      const used = new Set<number>()
      for (const id of members) { const c = this.cellOf[id]!; for (let s = this.first[c]!; s < this.first[c + 1]!; s++) if (this.layers[s] !== NONE) used.add(this.layers[s]!) }
      let layer = 0
      while (used.has(layer)) layer++
      if (layer >= NONE) throw new Error('more than 254 floors above each other')
      for (const id of members) this.layers[id] = layer
      layers = Math.max(layers, layer + 1)
    }
    return layers
  }
  #measure(free: Uint8Array): void {
    const { clear } = this
    const next = (id: number, dx: number, dy: number) => { const n = this.beside(id, dx, dy); return n >= 0 && free[n] ? n : -1 }
    // Where not even two cells lie side by side, nobody squeezes through.
    for (let id = 0; id < clear.length; id++) {
      if (!free[id]) continue
      for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const [a, b] = [next(id, dx, 0), next(id, 0, dy)]
        if (a >= 0 && b >= 0 && next(a, 0, dy) >= 0 && next(a, 0, dy) === next(b, dx, 0)) { clear[id] = 255; break }
      }
    }
    let edge: number[] = []
    for (let id = 0; id < clear.length; id++) if (clear[id] && WAYS4.some(([dx, dy]) => { const n = next(id, dx, dy); return n < 0 || clear[n] === 0 })) { clear[id] = 1; edge.push(id) }
    for (let far = 2; edge.length > 0; far++) {
      const further: number[] = []
      for (const id of edge) for (const [dx, dy] of far % 2 === 0 ? WAYS8 : WAYS4) {
        const n = next(id, dx, dy)
        if (n >= 0 && clear[n] === 255 && far < 255) { clear[n] = far; further.push(n) }
      }
      edge = further
    }
  }

  // ---- questions ----

  surfaceAt({ x, y, layer }: Location): number {
    const [cx, cy] = [Math.floor(x * CELLS), Math.floor(y * CELLS)]
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) return -1
    const cell = cy * this.width + cx
    for (let s = this.first[cell]!; s < this.first[cell + 1]!; s++) if (this.layers[s] === layer) return s
    return -1
  }
  /** The middle of the cell of a surface. */
  spot(id: number): Location {
    const cell = this.cellOf[id]!
    return { x: ((cell % this.width) + 0.5) / CELLS, y: (Math.floor(cell / this.width) + 0.5) / CELLS, layer: this.layers[id]! }
  }
  heightAt(at: Location): number { const s = this.surfaceAt(at); return s < 0 ? 0 : this.heights[s]! }
  /** The floor at this place that is closest to a height, for saves of a scene that has changed and for spots an author has given. */
  locate(x: number, y: number, height = 0): Location | null {
    const [cx, cy] = [Math.floor(x * CELLS), Math.floor(y * CELLS)]
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) return null
    const s = this.closest(cy * this.width + cx, height, FAR)
    return s < 0 ? null : { x, y, layer: this.layers[s]! }
  }
  /** Is the gate (index + 1) in the way, or its floor there? */
  gateIs(gate: number, objects: ObjectStates): boolean {
    const { object, when } = this.gates[gate - 1]!
    return when.includes(objects[object] ?? '')
  }
  /** Is there a floor right now? */
  there(id: number, objects: ObjectStates): boolean { return this.floorGate[id] === 0 || this.gateIs(this.floorGate[id]!, objects) }
  /** Somebody can stand here right now: there is a floor, room above it, and nothing in the way. */
  open(id: number, objects: ObjectStates): boolean {
    return this.clear[id]! > 0 && this.there(id, objects) && (this.wallGate[id] === 0 || !this.gateIs(this.wallGate[id]!, objects))
  }
  blocksOf(cell: number): readonly Readonly<Block>[] { return this.#blocks[cell] ?? [] }
}
export const buildGround = (plan: GroundPlan): Ground => new Ground(plan)
