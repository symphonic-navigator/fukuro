// The only place that knows what a square is. Everything else asks here for distance, reach, cover and areas.
import { Refusal, type Query, type World } from './world.ts'
import { SPACE, sizeOf } from './stats.ts'
import type { BattleMap, Point } from './state.ts'

export const FEET = 5
/** "x,y" on layer 0, "x,y,layer" on the others. */
export const key = (x: number, y: number, layer = 0): string => (layer === 0 ? `${x},${y}` : `${x},${y},${layer}`)
export const keyOf = (p: Point): string => key(p.x, p.y, p.layer)
export const fromKey = (text: string): Point => {
  const [x, y, layer] = text.split(',').map(Number)
  return { x: x!, y: y!, layer: layer ?? 0 }
}
/** Every second diagonal counts double: 5, 10, 5, 10. */
export function gridDistance(dx: number, dy: number): number {
  const a = Math.abs(dx)
  const b = Math.abs(dy)
  const diagonal = Math.min(a, b)
  return (Math.max(a, b) - diagonal + diagonal + Math.floor(diagonal / 2)) * FEET
}

// ---- the map ----

interface Board {
  walls: Set<string>
  obstacles: Set<string>
  holes: Set<string>
  solid: Set<string>
  steep: Set<string>
  tight: Set<string>
  /** Borders nobody steps across, in both directions. */
  borders: Set<string>
  /** Thin walls, which also stop a look. */
  thin: Set<string>
  dim: Set<string>
  dark: Set<string>
  links: Map<string, { to: Point; cost: number; kind: string }[]>
  /** The floors above each other on a square, for squares above layer 0. */
  higher: Map<string, number[]>
  /** Nothing lies above anything, and nothing is thin. */
  flat: boolean
  /** The net of ways for each size, as far as somebody has asked for it. */
  nets: Map<number, Map<string, Node>>
}
/** A place where something of a certain size can be. It is worked out once for each map. */
interface Node { at: Point; key: string; squares: readonly Point[]; keys: readonly string[]; tight: boolean; /** Null: nobody has asked yet. */ exits: readonly Exit[] | null }
interface Exit { to: Node; diagonal: boolean; /** What it costs on easy ground, for a ladder or a jump. */ cost: number | null; /** Up a steep slope. */ up: boolean }
// A map never changes; whoever opens a door puts a new one into the state.
const boards = new WeakMap<BattleMap, Board>()
function boardOf(m: BattleMap): Board {
  const old = boards.get(m)
  if (old) return old
  const both = (list: string[]) => new Set(list.flatMap((pair) => { const [a, b] = pair.split('|'); return [pair, `${b}|${a}`] }))
  const board: Board = {
    walls: new Set(m.walls), obstacles: new Set(m.obstacles), holes: new Set(m.holes), solid: new Set(m.solid), steep: new Set(m.steep), tight: new Set(m.tight),
    borders: both([...(m.edges ?? []), ...(m.ledges ?? [])]), thin: both(m.edges ?? []), dim: new Set(m.dim), dark: new Set(m.dark), links: new Map(), higher: new Map(),
    flat: !m.heights && !m.holes && !m.edges && !m.ledges && !m.links, nets: new Map(),
  }
  const add = (from: string, to: string, cost: number, kind: string) => board.links.set(from, [...(board.links.get(from) ?? []), { to: fromKey(to), cost, kind }])
  for (const { from, to, cost, kind, oneWay } of m.links ?? []) {
    add(from, to, cost, kind)
    if (!oneWay) add(to, from, cost, kind)
  }
  for (const k of Object.keys(m.heights ?? {})) {
    const { x, y, layer } = fromKey(k)
    if (layer > 0) board.higher.set(key(x, y), [...(board.higher.get(key(x, y)) ?? []), layer].sort((a, b) => a - b))
  }
  boards.set(m, board)
  return board
}
export const wallsOf = (m: BattleMap): Set<string> => boardOf(m).walls
export const obstaclesOf = (m: BattleMap): Set<string> => boardOf(m).obstacles
/** Whoever is down in a pit is so many feet lower. */
export const heightOf = (m: BattleMap, p: Point): number => (m.heights?.[keyOf(p)] ?? 0) - (p.down?.feet ?? 0)
const topOf = (m: BattleMap, k: string): number => m.tops?.[k] ?? (m.heights?.[k] ?? 0) + 10

const inside = (m: BattleMap, x: number, y: number): boolean => {
  const [x0, y0] = m.origin ?? [0, 0]
  return x >= x0 && y >= y0 && x < x0 + m.width && y < y0 + m.height
}
/** Is this corner of the grid on the map, its rim included? */
export const contains = (m: BattleMap, p: Point): boolean => { const [x0, y0] = m.origin ?? [0, 0]; return p.x >= x0 && p.y >= y0 && p.x <= x0 + m.width && p.y <= y0 + m.height }
/** There is a floor, and no wall on it. Something low may stand there. */
export function isFloor(m: BattleMap, p: Point): boolean {
  const board = boardOf(m)
  const k = keyOf(p)
  return inside(m, p.x, p.y) && !board.walls.has(k) && (p.layer === 0 ? !board.holes.has(k) : m.heights?.[k] !== undefined)
}
/** The same place at the rim, for whoever is down in a pit. */
export const surface = ({ x, y, layer }: Point): Point => ({ x, y, layer })
export const isOpen = (m: BattleMap, p: Point): boolean => isFloor(m, p) && !boardOf(m).obstacles.has(keyOf(p))
/** The house a place lies in, or null outside. */
export const houseOf = (m: BattleMap, p: Point): number | null => m.houses?.[keyOf(surface(p))] ?? null
export const isTight = (m: BattleMap, p: Point): boolean => boardOf(m).tight.has(keyOf(p))
/** All floors above each other on a square, the lowest layer first. */
export function floorsAt(m: BattleMap, x: number, y: number): Point[] {
  const higher = boardOf(m).higher.get(key(x, y))
  return [0, ...(higher ?? [])].map((layer) => ({ x, y, layer })).filter((p) => isFloor(m, p))
}
/** Every floor of the map, column by column. */
export const allFloors = (m: BattleMap): Generator<Point> => floorsNear(m, [], Infinity)
/** Those of them that are at most so many feet away from one of these squares, on the map, and a few more. In the same order. */
export function* floorsNear(m: BattleMap, around: readonly Point[], feet: number): Generator<Point> {
  const [[x0, y0], far] = [m.origin ?? [0, 0], Math.ceil(feet / FEET)]
  const [xs, ys] = [around.map((p) => p.x), around.map((p) => p.y)]
  const [left, right] = around.length === 0 ? [-Infinity, Infinity] : [Math.min(...xs) - far, Math.max(...xs) + far]
  const [top, bottom] = around.length === 0 ? [-Infinity, Infinity] : [Math.min(...ys) - far, Math.max(...ys) + far]
  for (let x = Math.max(x0, left); x <= Math.min(x0 + m.width - 1, right); x++) for (let y = Math.max(y0, top); y <= Math.min(y0 + m.height - 1, bottom); y++) yield* floorsAt(m, x, y)
}
/** The square one step further, on whatever floor the step leads to, or null. Nobody cuts a corner. */
export function stepFrom(m: BattleMap, at: Point, dx: number, dy: number, open: (m: BattleMap, p: Point) => boolean = isOpen): Point | null {
  if (dx !== 0 && dy !== 0) {
    const [a, b] = [stepFrom(m, at, dx, 0, open), stepFrom(m, at, 0, dy, open)]
    if (!a || !b) return null
    const [c, d] = [stepFrom(m, a, 0, dy, open), stepFrom(m, b, dx, 0, open)]
    return c && d && c.layer === d.layer ? c : null
  }
  const board = boardOf(m)
  const to = { x: at.x + dx, y: at.y + dy, layer: at.layer }
  if (open(m, to) && (board.borders.size === 0 || !board.borders.has(`${keyOf(at)}|${keyOf(to)}`))) return to
  const link = board.links.get(keyOf(at))?.find((l) => l.kind === 'step' && l.to.x === to.x && l.to.y === to.y && open(m, l.to))
  return link ? { ...link.to } : null
}
/** The squares a creature covers. On stairs they lie on different floors. Null: they do not hang together. */
function footprint(m: BattleMap, at: Point, side: number, open: (m: BattleMap, p: Point) => boolean): Point[] | null {
  if (side === 1) return [at]
  const squares: Point[] = []
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const [left, above] = [x > 0 ? squares[y * side + x - 1]! : null, y > 0 ? squares[(y - 1) * side + x]! : null]
    const [a, b] = [left && stepFrom(m, left, 1, 0, open), above && stepFrom(m, above, 0, 1, open)]
    if ((left && !a) || (above && !b) || (a && b && a.layer !== b.layer)) return null
    squares.push(a ?? b ?? at)
  }
  return squares
}
export function squaresAt(m: BattleMap, at: Point, side: number): Point[] {
  const { down } = at
  if (down) return squaresAt(m, surface(at), side).map((p) => ({ ...p, down }))
  const found = side > 1 && !boardOf(m).flat ? footprint(m, at, side, isFloor) : null
  if (found) return found
  const squares: Point[] = []
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) squares.push({ x: at.x + x, y: at.y + y, layer: at.layer })
  return squares
}
/** The squares if something of this size can be here at all, never mind who stands there. */
function room(m: BattleMap, at: Point, side: number): Point[] | null {
  if (side === 1) return isOpen(m, at) ? [at] : null
  const squares = boardOf(m).flat ? squaresAt(m, at, side) : isOpen(m, at) ? footprint(m, at, side, isOpen) : null
  return squares?.every((p) => isOpen(m, p) && !isTight(m, p)) ? squares : null
}
export const sideOf = (w: World, id: string): number => SPACE[sizeOf(w, id)]
export function squaresOf(w: World, id: string, at = w.state.encounter?.positions[id]): Point[] {
  return at ? squaresAt(map(w), at, sideOf(w, id)) : []
}
export const map = (w: World): BattleMap => {
  if (!w.state.encounter) throw new Refusal('there is no fight going on')
  return w.state.encounter.map
}
/** Stuck in a gap that is too narrow for it. */
export const isSqueezing = (w: World, id: string): boolean => boardOf(map(w)).tight.size > 0 && squaresOf(w, id).some((p) => isTight(map(w), p))

// ---- distance ----

/** Full steps of 5 feet between the heights of two squares. */
const rise = (m: BattleMap, p: Point, q: Point): number => (m.heights || p.down || q.down ? Math.floor(Math.abs(heightOf(m, p) - heightOf(m, q)) / FEET + 1e-6) : 0)
/** Up and down counts like one more direction, with diagonals as on the map. */
const slanted = (flat: number, steps: number): number => (steps === 0 ? flat : gridDistance(flat / FEET, steps))
/** So many feet higher than somebody else, and one strikes down at them. */
const HIGHER = 1.5
export const isAbove = (w: World, id: string, other: string): boolean => {
  const { map: m, positions } = w.state.encounter!
  const [p, q] = [positions[id]!, positions[other]!]
  return (m.heights !== undefined || p.down !== undefined || q.down !== undefined) && heightOf(m, p) - heightOf(m, q) >= HIGHER
}
/** Closest distance between two groups of squares; neighbours are 5 feet apart. */
export function distanceOf(m: BattleMap, a: Point[], b: Point[]): number {
  let best = Infinity
  for (const p of a) for (const q of b) best = Math.min(best, slanted(gridDistance(p.x - q.x, p.y - q.y), rise(m, p, q)))
  return best
}
export function distanceBetween(w: World, a: string, b: string): number {
  if (!w.state.encounter) return 0
  return distanceOf(map(w), squaresOf(w, a), squaresOf(w, b))
}
export const isAdjacent = (m: BattleMap, a: Point[], b: Point[]): boolean => a.some((p) => b.some((q) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= 1 && rise(m, p, q) <= 1))

/** Can something with this reach touch the target? Reach 10 includes the second diagonal, as an exception to the counting. */
export function withinReach(m: BattleMap, from: Point[], to: Point[], reach: number): boolean {
  if (reach <= FEET) return reach > 0 ? isAdjacent(m, from, to) : from.some((p) => to.some((q) => keyOf(p) === keyOf(q)))
  return from.some((p) => to.some((q) => {
    const dx = Math.abs(p.x - q.x)
    const dy = Math.abs(p.y - q.y)
    const up = rise(m, p, q)
    return slanted(gridDistance(dx, dy), up) <= reach || (reach === 10 && dx === 2 && dy === 2 && up <= 1)
  }))
}

// ---- lines ----

/** Does the segment pass through the inside of the square? Touching an edge or corner does not count. */
function crosses(ax: number, ay: number, bx: number, by: number, x: number, y: number): boolean {
  const e = 1e-6
  let t0 = 0
  let t1 = 1
  for (const [from, delta, low, high] of [[ax, bx - ax, x + e, x + 1 - e], [ay, by - ay, y + e, y + 1 - e]] as const) {
    if (Math.abs(delta) < 1e-12) {
      if (from < low || from > high) return false
    } else {
      const near = (low - from) / delta
      const far = (high - from) / delta
      t0 = Math.max(t0, Math.min(near, far))
      t1 = Math.min(t1, Math.max(near, far))
    }
  }
  return t1 - t0 > 1e-6
}
/** The greatest number that divides both. */
const common = (a: number, b: number): number => (b === 0 ? a : common(b, a % b))
function lineBlocked(ax: number, ay: number, bx: number, by: number, blocked: Set<string>): boolean {
  const x0 = Math.floor(Math.min(ax, bx)) - 1
  const x1 = Math.ceil(Math.max(ax, bx))
  const y0 = Math.floor(Math.min(ay, by)) - 1
  const y1 = Math.ceil(Math.max(ay, by))
  for (let x = x0; x <= x1; x++) {
    // Only the part of the column that the line passes, and a square more on either side.
    const [ya, yb] = ax === bx ? [ay, by] : [x, x + 1].map((it) => ay + (by - ay) * Math.min(1, Math.max(0, (it - ax) / (bx - ax)))) as [number, number]
    const last = Math.min(y1, Math.ceil(Math.max(ya, yb)))
    for (let y = Math.max(y0, Math.floor(Math.min(ya, yb)) - 1); y <= last; y++) if (blocked.has(key(x, y)) && crosses(ax, ay, bx, by, x, y)) return true
  }
  // Along a grid line it only touches squares; a wall on both sides closes the gap.
  if ((ay === by && Number.isInteger(ay)) || (ax === bx && Number.isInteger(ax))) {
    const flat = ay === by
    const [low, high] = flat ? [Math.min(ax, bx), Math.max(ax, bx)] : [Math.min(ay, by), Math.max(ay, by)]
    for (let i = low; i < high; i++) {
      if (flat ? blocked.has(key(i, ay)) && blocked.has(key(i, ay - 1)) : blocked.has(key(ax, i)) && blocked.has(key(ax - 1, i))) return true
    }
  }
  // Two walls that only touch at a corner still leave no gap to look through.
  const [dx, dy] = [bx - ax, by - ay]
  if (dx !== 0 && dy !== 0 && [ax, ay, bx, by].every(Number.isInteger)) {
    const steps = common(Math.abs(dx), Math.abs(dy))
    for (let i = 1; i < steps; i++) {
      const [cx, cy] = [ax + (dx / steps) * i, ay + (dy / steps) * i]
      if (blocked.has(key(dx > 0 ? cx : cx - 1, dy > 0 ? cy - 1 : cy)) && blocked.has(key(dx > 0 ? cx - 1 : cx, dy > 0 ? cy : cy - 1))) return true
    }
  }
  return false
}
const corners = (p: Point): [number, number][] => [[p.x, p.y], [p.x + 1, p.y], [p.x, p.y + 1], [p.x + 1, p.y + 1]]

/** Deeper than this nobody looks into a pit from afar. */
const SHALLOW = 5
/** From so many feet away one still looks down to the bottom. */
const LOOKS_DOWN = 10
/** What the walls of a pit do to a line. Null: it is as if everybody stood on the floor. */
function throughPit(from: Point[], to: Point[]): 0 | 2 | null {
  const [a, b] = [from[0]?.down, to[0]?.down]
  if (!a && !b) return null
  if (a && b) return a.in === b.in ? 0 : 2
  if ((a ?? b)!.feet <= SHALLOW) return null
  return from.some((p) => to.some((q) => gridDistance(p.x - q.x, p.y - q.y) <= LOOKS_DOWN)) ? null : 2
}
/** 0: open, 1: cover, 2: nothing can pass. The attacker picks the best corner. */
export function coverBetween(m: BattleMap, from: Point[], to: Point[], softer: Set<string> = new Set()): 0 | 1 | 2 {
  if (from[0]?.down || to[0]?.down) return throughPit(from, to) ?? coverBetween(m, from.map(surface), to.map(surface), softer)
  const { flat, walls } = boardOf(m)
  if (!flat) return coverAbove(m, from, to, softer)
  if (walls.size === 0 && softer.size === 0) return 0
  let best: 0 | 1 | 2 = 2
  for (const p of from) {
    for (const [ax, ay] of corners(p)) {
      for (const q of to) {
        const target = corners(q)
        const open = target.filter(([bx, by]) => !lineBlocked(ax, ay, bx, by, walls)).length
        if (open === 0) continue
        if (open === 4 && (softer.size === 0 || target.every(([bx, by]) => !lineBlocked(ax, ay, bx, by, softer)))) return 0
        best = 1
      }
    }
  }
  return best
}

type Pillar = { bottom: number; top: number }
/** Where eyes and arrows are, in feet above the ground. */
const EYES = 4
/** The corners of a square, a little inside of it, so that it is clear on which side of a border they lie. */
const INSET = 0.01
const innerCorners = (p: { x: number; y: number }): [number, number][] => [[p.x + INSET, p.y + INSET], [p.x + 1 - INSET, p.y + INSET], [p.x + INSET, p.y + 1 - INSET], [p.x + 1 - INSET, p.y + 1 - INSET]]
/** Does something stop a line through the room? Walls, thin walls, and the floors between the storeys. */
function lineStops(m: BattleMap, a: [number, number, number], b: [number, number, number], soft?: Map<string, Pillar[]>): boolean {
  const { solid, thin, walls } = boardOf(m)
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  let [x, y] = [Math.floor(a[0]), Math.floor(a[1])]
  const [ex, ey] = [Math.floor(b[0]), Math.floor(b[1])]
  const z = (t: number) => a[2] + (b[2] - a[2]) * t
  let t = 0
  for (let guard = 0; guard < 4000; guard++) {
    const tx = dx === 0 ? Infinity : ((dx > 0 ? x + 1 : x) - a[0]) / dx
    const ty = dy === 0 ? Infinity : ((dy > 0 ? y + 1 : y) - a[1]) / dy
    const last = x === ex && y === ey
    const out = last ? 1 : Math.min(1, tx, ty)
    const [low, high] = [Math.min(z(t), z(out)), Math.max(z(t), z(out))]
    if (soft) {
      if (soft.get(key(x, y))?.some((s) => low < s.top && high > s.bottom)) return true
    } else for (const layer of [0, ...(boardOf(m).higher.get(key(x, y)) ?? [])]) {
      const p = { x, y, layer }
      const k = keyOf(p)
      if (walls.has(k)) { if (low < topOf(m, k) && high > heightOf(m, p)) return true }
      else if (solid.has(k) && low < heightOf(m, p) - 1e-6) return true
      else if (isFloor(m, p) && low < heightOf(m, p) - 1e-6 && high > heightOf(m, p) + 1e-6) return true
    }
    if (last || out >= 1) return false
    const next = tx < ty ? { x: x + Math.sign(dx), y } : { x, y: y + Math.sign(dy) }
    if (!soft && thin.size > 0) {
      const here = z(out)
      for (const p of floorsAt(m, x, y)) for (const q of floorsAt(m, next.x, next.y)) {
        const base = Math.max(heightOf(m, p), heightOf(m, q))
        if (here >= base && here < base + 10 && thin.has(`${keyOf(p)}|${keyOf(q)}`)) return true
      }
    }
    ;[x, y, t] = [next.x, next.y, out]
  }
  return false
}
function coverAbove(m: BattleMap, from: Point[], to: Point[], softer: Set<string>): 0 | 1 | 2 {
  const { thin } = boardOf(m)
  const soft = new Map<string, Pillar[]>()
  for (const k of softer) {
    const p = fromKey(k)
    const bottom = heightOf(m, p)
    soft.set(key(p.x, p.y), [...(soft.get(key(p.x, p.y)) ?? []), { bottom, top: bottom + 5 }])
  }
  let best: 0 | 1 | 2 = 2
  for (const p of from) for (const q of to) {
    // Two sides of a thin wall inside one square.
    if (p.x === q.x && p.y === q.y && thin.has(`${keyOf(p)}|${keyOf(q)}`)) continue
    const [az, bz] = [heightOf(m, p) + EYES, heightOf(m, q) + EYES]
    const target = innerCorners(q)
    for (const [ax, ay] of innerCorners(p)) {
      const open = target.filter(([bx, by]) => !lineStops(m, [ax, ay, az], [bx, by, bz])).length
      if (open === 0) continue
      if (open === 4 && (soft.size === 0 || target.every(([bx, by]) => !lineStops(m, [ax, ay, az], [bx, by, bz], soft)))) return 0
      best = 1
    }
  }
  return best
}
/** Whether anything gets from here to there: the same as less than full cover, but the first free line is enough. */
export function hasLine(m: BattleMap, from: Point[], to: Point[]): boolean {
  const { flat, walls } = boardOf(m)
  if (!flat || from[0]?.down || to[0]?.down) return coverBetween(m, from, to) < 2
  return walls.size === 0 || from.some((p) => to.some((q) => corners(p).some(([ax, ay]) => corners(q).some(([bx, by]) => !lineBlocked(ax, ay, bx, by, walls)))))
}
/** Every floor somebody can be reached on from where this one stands. `isBeyond` says what is too far, or too near. Empty where nothing on the map is: then there is no limit to show. */
export function withinLimits(w: World, id: string, isBeyond: (from: Point[], to: Point[]) => boolean): Point[] {
  const m = map(w)
  const from = squaresOf(w, id)
  const all = [...allFloors(m)]
  const within = all.filter((p) => !isBeyond(from, [p]))
  return within.length === all.length ? [] : within.filter((p) => hasLine(m, from, [p]))
}
/** Every floor within so many feet of somebody, through walls too. Empty where that is the whole map: then there is no limit to show. */
export function withinFeet(w: World, id: string, feet: number): Point[] {
  const m = map(w)
  const from = squaresOf(w, id)
  const within = [...floorsNear(m, from, feet)].filter((p) => distanceOf(m, from, [p]) <= feet)
  let all = 0
  for (const _ of allFloors(m)) if (++all > within.length) return within
  return []
}
/** Cover for an attack: walls and obstacles, and for ranged attacks also creatures in between. */
export function coverFor(w: World, attacker: string, target: string, ranged: boolean): 0 | 1 | 2 {
  const m = map(w)
  const from = squaresOf(w, attacker)
  const to = squaresOf(w, target)
  const own = new Set([...from, ...to].map(keyOf))
  const softer = new Set([...obstaclesOf(m)].filter((k) => !own.has(k)))
  if (ranged) {
    for (const id of w.present()) {
      if (id === attacker || id === target || w.creature(id).dead || w.rule(id, 'prone')) continue
      for (const p of squaresOf(w, id)) softer.add(keyOf(p))
    }
  }
  return coverBetween(m, from, to, softer)
}

/** Whether somebody stands in little light or in none. One square that is lit is enough. */
export function lightOn(w: World, id: string): 'dim' | 'dark' | null {
  const { dim, dark } = boardOf(map(w))
  if (dim.size + dark.size === 0) return null
  const squares = squaresOf(w, id).map(keyOf)
  return squares.some((k) => !dim.has(k) && !dark.has(k)) ? null : squares.some((k) => dim.has(k)) ? 'dim' : 'dark'
}

// ---- who is where ----

/** Whether somebody is only a body on the ground, dying or dead: one can walk over them and stop there. Creatures with `body-blocks` stay in the way, and a pit is no place to walk over somebody. */
export function isUnderfoot(w: World, id: string): boolean {
  if (w.isUp(id) || (!w.creature(id).dead && w.state.encounter?.positions[id]?.down)) return false
  return !w.rule(id, 'body-blocks')
}
/** Whoever stands there, or lies there and is in the way. */
export function occupants(w: World, square: Point, except?: string): string[] {
  return w.present().filter((id) => id !== except && !isUnderfoot(w, id) && squaresOf(w, id).some((p) => p.x === square.x && p.y === square.y && p.layer === square.layer))
}
/** Friends make room, and the helpless cannot stop anybody. A body that blocks stops friends too. */
const letsPast = (w: World, id: string, other: string): boolean => (w.isUp(other) ? w.isAlly(other, id) || Boolean(w.rule(other, 'helpless')) : !w.rule(other, 'body-blocks'))
/** Whoever is back on their feet rolls aside if somebody has stopped on top of them. */
export function rollAside(w: World, id: string): void {
  const at = w.state.encounter?.positions[id]
  if (!at || at.down || !w.isUp(id) || fits(w, id, at)) return
  const to = nearestFree(w, id, at)
  if (!to) return
  w.log({ type: 'moved', who: id, from: { ...at }, to: { ...to }, kind: 'pushed' })
  w.state.encounter!.positions[id] = to
  w.touch()
}
/** Could the creature stand here? */
export function fits(w: World, id: string, at: Point): boolean {
  return room(map(w), at, sideOf(w, id))?.every((p) => occupants(w, p, id).length === 0) ?? false
}
/** Every square over a pit, with the zone that is the pit. */
export function pits(w: World): Map<string, string> {
  const found = new Map<string, string>()
  for (const { id, squares } of Object.values(w.state.zones)) {
    const kind = w.state.instances[`${id}/effect`]?.feature
    if (kind?.startsWith('ground.') && w.content.ground(kind).deep) for (const square of squares) found.set(square, id)
  }
  return found
}
/** Nearest free place, for figures walking to their squares and for summoned creatures. Nobody is put over a pit, as long as there is anything else. */
export function nearestFree(w: World, id: string, around: Point, maxDistance = Infinity): Point | null {
  const at = surface(around)
  const open = pits(w)
  if (open.size > 0 && !w.rule(id, 'flies')) {
    const beside = nearest(w, id, at, maxDistance, (p) => !squaresAt(map(w), p, sideOf(w, id)).some((s) => open.has(keyOf(s))))
    if (beside) return beside
  }
  return nearest(w, id, at, maxDistance, () => true)
}
function nearest(w: World, id: string, at: Point, maxDistance: number, good: (p: Point) => boolean): Point | null {
  const m = map(w)
  const { flat, walls } = boardOf(m)
  const queue = [at]
  const seen = new Set([keyOf(at)])
  while (queue.length > 0) {
    const p = queue.shift()!
    if (good(p) && fits(w, id, p)) return p
    for (const [dx, dy] of NEIGHBOURS) {
      const next = flat ? { x: p.x + dx, y: p.y + dy, layer: p.layer } : stepFrom(m, p, dx, dy, isFloor)
      if (!next) continue
      const k = keyOf(next)
      if (seen.has(k) || !inside(m, next.x, next.y) || walls.has(k) || gridDistance(next.x - at.x, next.y - at.y) > maxDistance) continue
      seen.add(k)
      queue.push(next)
    }
  }
  if (flat) return null
  // On an island: whatever is closest, wherever it is.
  const far = (p: Point) => slanted(gridDistance(p.x - at.x, p.y - at.y), rise(m, p, at))
  return [...allFloors(m)].filter((p) => far(p) <= maxDistance).sort((a, b) => far(a) - far(b)).find((p) => good(p) && fits(w, id, p)) ?? null
}

/** The reach a creature threatens with: [from, to] in feet, or null if it threatens nothing. */
export type ThreatRange = { min: number; max: number } | null
export type ThreatOf = (w: World, id: string) => ThreatRange

export function threatens(w: World, id: string, squares: Point[], range: ThreatRange): boolean {
  if (!range) return false
  const own = squaresOf(w, id)
  const m = map(w)
  if (!withinReach(m, own, squares, range.max)) return false
  if (range.min > 0 && isAdjacent(m, own, squares)) return false
  return hasLine(m, own, squares)
}

// ---- movement ----

export const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const

function difficultSquares(w: World): Set<string> {
  const set = new Set(map(w).difficult)
  for (const zone of Object.values(w.state.zones)) if (zone.difficult) for (const square of zone.squares) set.add(square)
  return set
}
/** What is difficult for this one. */
export const roughFor = (w: World, id: string): ReadonlySet<string> => (w.rule(id, 'ignores-difficult-terrain') ? new Set<string>() : difficultSquares(w))
/** Squares on which steps cost nothing, for whoever touches the floor. */
function freeSquares(w: World, id: string): Set<string> {
  const set = new Set<string>()
  if (Object.keys(w.state.zones).length === 0 || w.rule(id, 'flies')) return set
  for (const { squares, id: zone } of Object.values(w.state.zones)) {
    const kind = w.state.instances[`${zone}/effect`]?.feature
    if (kind?.startsWith('ground.') && w.content.ground(kind).free) for (const square of squares) set.add(square)
  }
  return set
}
export interface Reached { at: Point; cost: number; path: Point[]; threats: number; /** Steps onto something bad. */ harm: number; canStop: boolean }

/** Every way to leave a square on foot, by a ladder or by a jump: where it leads and what it costs on easy ground. */
function* waysOut(m: BattleMap, at: Point, side: number): Generator<{ at: Point; squares: Point[]; diagonal: boolean; cost: number | null }> {
  const board = boardOf(m)
  const near = NEIGHBOURS.slice(0, 4).map(([dx, dy]) => { const to = board.flat ? { x: at.x + dx, y: at.y + dy, layer: at.layer } : stepFrom(m, at, dx, dy); return to && room(m, to, side) })
  const beside = (dx: number, dy: number) => near[dx === 1 ? 0 : dx === -1 ? 1 : dy === 1 ? 2 : 3]
  for (const [dx, dy] of NEIGHBOURS) {
    const diagonal = dx !== 0 && dy !== 0
    if (diagonal && !(beside(dx, 0) && beside(0, dy))) continue
    if (!diagonal) { const squares = beside(dx, dy); if (squares) yield { at: squares[0]!, squares, diagonal, cost: null }; continue }
    const to = board.flat ? { x: at.x + dx, y: at.y + dy, layer: at.layer } : stepFrom(m, at, dx, dy)
    const squares = to && room(m, to, side)
    if (squares) yield { at: to, squares, diagonal, cost: null }
  }
  for (const link of board.links.get(keyOf(at)) ?? []) {
    if (link.kind === 'step') continue
    const squares = room(m, link.to, side)
    if (squares) yield { at: { ...link.to }, squares, diagonal: false, cost: link.cost }
  }
}
/** Its points are shared by all who ask, so they cannot be changed. */
function nodeAt(m: BattleMap, at: Point, side: number): Node {
  const { nets } = boardOf(m)
  let net = nets.get(side)
  if (!net) nets.set(side, (net = new Map()))
  const k = keyOf(at)
  let node = net.get(k)
  if (!node) {
    const squares = (room(m, at, side) ?? squaresAt(m, at, side)).map(({ x, y, layer }) => Object.freeze({ x, y, layer }))
    net.set(k, (node = { at: squares[0]!, key: k, squares, keys: squares.map(keyOf), tight: squares.some((p) => isTight(m, p)), exits: null }))
  }
  return node
}
function exitsOf(m: BattleMap, node: Node, side: number): readonly Exit[] {
  if (node.exits) return node.exits
  const { steep } = boardOf(m)
  return (node.exits = [...waysOut(m, node.at, side)].map(({ at, diagonal, cost }) => {
    const to = nodeAt(m, at, side)
    return { to, diagonal, cost, up: steep.size > 0 && (steep.has(node.key) || steep.has(to.key)) && heightOf(m, at) > heightOf(m, node.at) }
  }))
}
/**
 * All squares within `feet`, with the cheapest path to each; of equally short paths the one that leaves the
 * fewest threatened squares. Allies can be passed, enemies and corners of walls cannot.
 */
export function reachable(w: World, id: string, feet: number, threatened: Set<string> = new Set(), shut: ReadonlySet<string> = new Set()): Map<string, Reached> {
  return waysOf(w, id, feet, threatened, shut).ways
}
/** What of a walk is already done. */
export interface Begun { feet: number; odd: 0 | 1 }
const AFRESH: Begun = { feet: 0, odd: 0 }
/** The same, and beside it the quickest ways, whatever they lead through. */
/** `begun`: feet they have already behind them on this walk, and whether the next diagonal is the second one. */
export function waysOf(w: World, id: string, feet: number, threatened: ReadonlySet<string>, shut: ReadonlySet<string>, begun: Begun = AFRESH): { ways: Map<string, Reached>; quick: Map<string, Reached> } {
  const quick = search(w, id, feet, threatened, shut, begun)
  if (shut.size === 0 || ![...quick.values()].some((way) => way.harm > 0)) return { ways: quick, quick }
  // Around it as far as that goes, and through as little of it as possible for what is left.
  const ways = search(w, id, feet, threatened, shut, begun, true)
  for (const [key, way] of quick) if (!ways.has(key)) ways.set(key, way)
  return { ways, quick }
}
/** `careful`: a way around comes before a short one. */
function search(w: World, id: string, feet: number, threatened: ReadonlySet<string>, shut: ReadonlySet<string>, begun: Begun, careful = false): Map<string, Reached> {
  const m = map(w)
  const start = w.state.encounter!.positions[id]!
  const side = sideOf(w, id)
  if (start.down) return new Map([[keyOf(start), { at: surface(start), cost: 0, path: [], threats: 0, harm: 0, canStop: true }]])
  const flies = Boolean(w.rule(id, 'flies'))
  const difficult = w.rule(id, 'ignores-difficult-terrain') ? new Set<string>() : difficultSquares(w)
  const free = freeSquares(w, id)
  const enemies = new Set<string>()
  const taken = new Set<string>()
  for (const other of w.present()) {
    if (other === id || isUnderfoot(w, other)) continue
    for (const p of squaresOf(w, other)) {
      taken.add(keyOf(p))
      // Nobody walks over the heads of those in a pit, and whoever flies does not mind them.
      if (p.down ? !flies : !letsPast(w, id, other)) enemies.add(keyOf(p))
    }
  }
  interface Step { node: Node; cost: number; odd: 0 | 1; threats: number; harm: number; from: Step | null; order: number }
  /** The best way to each place, once for each side of the count of diagonals, in the order in which the places were found. */
  const best = new Map<Node, [Step | null, Step | null]>()
  const found: [Step | null, Step | null][] = []
  const sides: (0 | 1)[] = []
  const known = (node: Node): [Step | null, Step | null] => {
    let both = best.get(node)
    if (!both) best.set(node, (both = [null, null]))
    return both
  }
  const first: Step = { node: nodeAt(m, start, side), cost: begun.feet, odd: begun.odd, threats: 0, harm: 0, from: null, order: 0 }
  const compare = (a: Step, b: Step): number => (careful ? a.harm - b.harm : 0) || a.cost - b.cost || a.harm - b.harm || a.threats - b.threats
  const queue = new Heap<Step>((a, b) => compare(a, b) || a.order - b.order)
  let order = 0
  const put = (step: Step, both: [Step | null, Step | null]): void => {
    if (!both[step.odd]) (found.push(both), sides.push(step.odd))
    both[step.odd] = step
    queue.push(step)
  }
  put(first, known(first.node))
  for (let step = queue.pop(); step; step = queue.pop()) {
    if (known(step.node)[step.odd] !== step) continue
    const threats = step.threats + (threatened.has(step.node.key) ? 1 : 0)
    for (const { to, diagonal, cost: own, up } of exitsOf(m, step.node, side)) {
      if (enemies.size > 0 && to.keys.some((k) => enemies.has(k))) continue
      const cost = step.cost + (own ?? stepCost(to, up, difficult, diagonal && step.odd === 1, free))
      if (cost > feet) continue
      const odd = diagonal ? ((1 - step.odd) as 0 | 1) : step.odd
      const harm = step.harm + (shut.size > 0 && to.keys.some((k) => shut.has(k)) ? 1 : 0)
      const next: Step = { node: to, cost, odd, from: step, threats, harm, order: 0 }
      const both = known(to)
      const old = both[odd]
      if (old && compare(next, old) >= 0) continue
      next.order = ++order
      put(next, both)
    }
  }
  const ends = new Map<Node, Step>()
  found.forEach((both, i) => {
    const step = both[sides[i]!]!
    const old = ends.get(step.node)
    if (!old || compare(step, old) < 0) ends.set(step.node, step)
  })
  const result = new Map<string, Reached>()
  for (const [{ at, key, keys }, step] of ends) {
    const path: Point[] = []
    for (let s: Step | null = step; s?.from; s = s.from) path.push(s.node.at)
    result.set(key, { at, cost: step.cost, path: path.reverse(), threats: step.threats, harm: step.harm, canStop: step.from === null || !keys.some((k) => taken.has(k)) })
  }
  return result
}
/** Feet for one step. Difficult ground counts double, squeezing too, going up a steep slope, and every second diagonal. */
function stepCost({ keys, tight }: Node, up: boolean, difficult: ReadonlySet<string>, second: boolean, free: ReadonlySet<string>): number {
  if (free.size > 0 && keys.every((k) => free.has(k))) return 0
  const rough = difficult.size > 0 && keys.some((k) => difficult.has(k))
  return (second ? 2 : 1) * (rough ? 2 : 1) * (tight ? 2 : 1) * (up ? 2 : 1) * FEET
}
class Heap<T> {
  #items: T[] = []
  #compare: (a: T, b: T) => number
  constructor(compare: (a: T, b: T) => number) { this.#compare = compare }
  push(item: T): void {
    const items = this.#items
    let i = items.length
    for (; i > 0; ) {
      const up = (i - 1) >> 1
      if (this.#compare(items[up]!, item) <= 0) break
      items[i] = items[up]!
      i = up
    }
    items[i] = item
  }
  pop(): T | undefined {
    const items = this.#items
    const top = items[0]
    const last = items.pop()
    if (items.length === 0 || last === undefined) return top
    let i = 0
    for (;;) {
      let child = 2 * i + 1
      if (child >= items.length) break
      if (child + 1 < items.length && this.#compare(items[child + 1]!, items[child]!) < 0) child++
      if (this.#compare(last, items[child]!) <= 0) break
      items[i] = items[child]!
      i = child
    }
    items[i] = last
    return top
  }
}
/** Cost of walking exactly this path, or null if it isn't possible. */
export function pathCost(w: World, id: string, path: Point[], begun: Begun = AFRESH): number | null {
  const m = map(w)
  const side = sideOf(w, id)
  if (w.state.encounter!.positions[id]!.down) return null
  const flies = Boolean(w.rule(id, 'flies'))
  const passes = (other: string): boolean => (w.state.encounter!.positions[other]!.down ? flies : letsPast(w, id, other))
  const difficult = w.rule(id, 'ignores-difficult-terrain') ? new Set<string>() : difficultSquares(w)
  const free = freeSquares(w, id)
  let at = nodeAt(m, w.state.encounter!.positions[id]!, side)
  let cost = begun.feet
  let diagonals: number = begun.odd
  for (const next of path) {
    const exit = exitsOf(m, at, side).find((e) => e.to.key === keyOf(next))
    if (!exit || !exit.to.squares.every((p) => occupants(w, p, id).every(passes))) return null
    cost += exit.cost ?? stepCost(exit.to, exit.up, difficult, exit.diagonal && diagonals++ % 2 === 1, free)
    at = exit.to
  }
  return cost
}

/**
 * Where somebody ends up who is pushed straight away from another creature: the squares on the way, and the fall if
 * it goes over an edge. A wall or another creature stops it.
 */
export function pushPath(w: World, id: string, by: string, squares: number): { path: Point[]; falls: { to: Point; feet: number } | null } {
  if (w.state.encounter!.positions[id]!.down) return { path: [], falls: null }
  const m = map(w)
  const side = sideOf(w, id)
  const middle = (who: string): [number, number] => { const { x, y } = w.state.encounter!.positions[who]!; const half = sideOf(w, who) / 2; return [x + half, y + half] }
  const [a, b] = [middle(by), middle(id)]
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const long = Math.max(Math.abs(dx), Math.abs(dy)) || 1
  const step = [Math.round(dx / long), Math.round(dy / long)] as const
  const path: Point[] = []
  let at = w.state.encounter!.positions[id]!
  for (let i = 0; i < squares; i++) {
    const next = stepFrom(m, at, step[0], step[1])
    if (next && fits(w, id, next)) { path.push(next); at = next; continue }
    // No floor on this height, no wall either: down it goes.
    const beyond = { x: at.x + step[0], y: at.y + step[1], layer: at.layer }
    const [here, there] = [keyOf(at), keyOf(beyond)]
    const wall = boardOf(m).walls.has(there) || boardOf(m).thin.has(`${here}|${there}`)
    const height = heightOf(m, at)
    const below = wall || next ? undefined : floorsAt(m, beyond.x, beyond.y).filter((p) => heightOf(m, p) <= height - FEET).sort((p, q) => heightOf(m, q) - heightOf(m, p))[0]
    if (!below || side > 1 && !room(m, below, side)) break
    const landing = fits(w, id, below) ? below : nearestFree(w, id, below)
    return { path, falls: landing ? { to: landing, feet: height - heightOf(m, landing) } : null }
  }
  return { path, falls: null }
}

// ---- areas ----

/**
 * Squares of a burst around a grid intersection (the corner with the lowest coordinates of `corner`),
 * counted by the book: a 20-foot radius covers 44 squares.
 */
export function burst(m: BattleMap, corner: Point, radius: number): Point[] {
  const reach = Math.ceil(radius / FEET)
  const squares: Point[] = []
  const height = heightOf(m, around(corner).find((p) => isFloor(m, p)) ?? corner)
  for (let dx = -reach; dx < reach; dx++) {
    for (let dy = -reach; dy < reach; dy++) {
      const far = gridDistance(dx >= 0 ? dx + 1 : -dx, dy >= 0 ? dy + 1 : -dy)
      if (far > radius) continue
      for (const p of floorsAt(m, corner.x + dx, corner.y + dy)) {
        const up = m.heights ? Math.floor(Math.abs(heightOf(m, p) - height) / FEET + 1e-6) : 0
        if (slanted(far, up) <= radius && openFrom(m, corner, height, p)) squares.push(p)
      }
    }
  }
  return squares
}
/** Does a burst up here also reach somebody down in a pit? As far as its radius goes, and only where one can look down from its middle. */
export function burstReachesDown(m: BattleMap, corner: Point, radius: number, own: Point[]): boolean {
  const height = heightOf(m, around(corner).find((p) => isFloor(m, p)) ?? surface(corner))
  return own.some((p) => {
    const [dx, dy] = [p.x - corner.x, p.y - corner.y]
    const far = gridDistance(dx >= 0 ? dx + 1 : -dx, dy >= 0 ? dy + 1 : -dy)
    return (p.down!.feet <= SHALLOW || far <= LOOKS_DOWN) && slanted(far, Math.floor(Math.abs(heightOf(m, p) - height) / FEET + 1e-6)) <= radius
  })
}
/** Cones and lines run along the floor: they reach whoever hangs just below the rim, or whoever is in the same pit. */
export const levelWith = (from: Point | undefined, to: Point | undefined): boolean => (from?.down ? from.down.in === to?.down?.in : !to?.down || to.down.feet <= SHALLOW)
/** The four squares that meet in a corner. */
export const around = (corner: Point): Point[] => [[-1, -1], [0, -1], [-1, 0], [0, 0]].map(([dx, dy]) => ({ x: corner.x + dx!, y: corner.y + dy!, layer: corner.layer }))
function openFrom(m: BattleMap, corner: Point, height: number, to: Point): boolean {
  const { flat, walls } = boardOf(m)
  if (flat) return walls.size === 0 || corners(to).some(([bx, by]) => !lineBlocked(corner.x, corner.y, bx, by, walls))
  const starts = around(corner).filter((p) => isFloor(m, p)).map((p): [number, number, number] => [corner.x + (p.x === corner.x ? INSET : -INSET), corner.y + (p.y === corner.y ? INSET : -INSET), height + EYES])
  return starts.some((a) => innerCorners(to).some(([bx, by]) => !lineStops(m, a, [bx, by, heightOf(m, to) + EYES])))
}
/** A burst around a creature reaches as far beyond its own squares as the radius says. */
export const burstAround = (w: World, id: string, radius: number): Point[] => burstFrom(map(w), squaresOf(w, id), radius)
export function burstFrom(m: BattleMap, own: Point[], radius: number): Point[] {
  return [...floorsNear(m, own, radius)].filter((p) => distanceOf(m, own, [p]) <= radius && hasLine(m, own, [p]))
}
/** A quarter circle from the edge of the caster's space towards `at`, in one of eight directions. */
export function cone(w: World, id: string, at: Point, length: number): Point[] {
  const m = map(w)
  const own = squaresOf(w, id).map(surface)
  const side = sideOf(w, id)
  const from = own[0]!
  const center = { x: from.x + side / 2, y: from.y + side / 2 }
  const turn = Math.round(Math.atan2(at.y + 0.5 - center.y, at.x + 0.5 - center.x) / (Math.PI / 4))
  const dx = Math.round(Math.cos(turn * Math.PI / 4))
  const dy = Math.round(Math.sin(turn * Math.PI / 4))
  const squares: Point[] = []
  for (const p of floorsNear(m, own, length)) {
    const { x, y } = p
    if (own.some((o) => o.x === x && o.y === y) || distanceOf(m, own, [p]) > length) continue
    // Position relative to the nearest edge of the caster's space.
    const rx = x < from.x ? x - from.x : x >= from.x + side ? x - (from.x + side - 1) : 0
    const ry = y < from.y ? y - from.y : y >= from.y + side ? y - (from.y + side - 1) : 0
    const within = dx !== 0 && dy !== 0 ? rx * dx > 0 && ry * dy > 0 : dx !== 0 ? rx * dx > 0 && Math.abs(ry) < Math.max(1, Math.abs(rx)) : ry * dy > 0 && Math.abs(rx) < Math.max(1, Math.abs(ry))
    if (within && hasLine(m, own, [p])) squares.push(p)
  }
  return squares
}
export function line(w: World, id: string, at: Point, length: number): Point[] {
  const m = map(w)
  const own = squaresOf(w, id).map(surface)
  const side = sideOf(w, id)
  const sx = own[0]!.x + side / 2
  const sy = own[0]!.y + side / 2
  const span = Math.hypot(at.x + 0.5 - sx, at.y + 0.5 - sy) || 1
  const ux = (at.x + 0.5 - sx) / span
  const uy = (at.y + 0.5 - sy) / span
  const [low, high] = [heightOf(m, own[0]!), heightOf(m, at)]
  const squares = new Map<string, Point>()
  for (let t = 0; t <= (length / FEET + side) * 10; t++) {
    const x = Math.floor(sx + (ux * t) / 10)
    const y = Math.floor(sy + (uy * t) / 10)
    if (own.some((o) => o.x === x && o.y === y)) continue
    // Whoever stands where the line passes, on whatever floor.
    const height = low + (high - low) * Math.min(1, t / 10 / span)
    const p = floorsAt(m, x, y).find((f) => Math.abs(heightOf(m, f) - height) <= FEET)
    if (!inside(m, x, y) || wallsOf(m).has(key(x, y, own[0]!.layer)) || (p && (distanceOf(m, own, [p]) > length || !(boardOf(m).flat || hasLine(m, own, [p]))))) break
    if (p) squares.set(keyOf(p), p)
  }
  return [...squares.values()]
}

/** Two opposite sides, both threatened by allies. */
export function flanks(w: World, attacker: string, target: string, threat: ThreatOf): boolean {
  return flankersWith(w, attacker, target, threat).next().done !== true
}
/** Everybody with whom the attacker has the target between them. */
export function* flankersWith(w: World, attacker: string, target: string, threat: ThreatOf): Generator<string> {
  if (w.rule(target, 'cannot-be-flanked')) return
  const side = sideOf(w, target)
  const base = w.state.encounter!.positions[target]!
  const targetSquares = squaresOf(w, target)
  const turned = (id: string) => Boolean(w.rule(id, 'flanks-for-enemies'))
  for (const ally of w.present()) {
    if (ally === attacker || ally === target || w.isAlly(ally, attacker) === (turned(ally) !== turned(attacker)) || !w.isUp(ally) || !threatens(w, ally, targetSquares, threat(w, ally))) continue
    if (squaresOf(w, attacker).some((a) => squaresOf(w, ally).some((b) => opposite(a, b, base, side)))) yield ally
  }
}
/** The line between the two centers passes through opposite sides or corners of the target's space. */
function opposite(a: Point, b: Point, base: Point, side: number): boolean {
  const ax = a.x + 0.5
  const ay = a.y + 0.5
  const bx = b.x + 0.5
  const by = b.y + 0.5
  const e = 1e-9
  const at = (t: number): [number, number] => [ax + (bx - ax) * t, ay + (by - ay) * t]
  const touches = (vertical: boolean, value: number): boolean => {
    const delta = vertical ? bx - ax : by - ay
    if (Math.abs(delta) < e) return false
    const t = (value - (vertical ? ax : ay)) / delta
    if (t < 0 || t > 1) return false
    const [px, py] = at(t)
    const other = vertical ? py - base.y : px - base.x
    return other >= -e && other <= side + e
  }
  return (touches(true, base.x) && touches(true, base.x + side)) || (touches(false, base.y) && touches(false, base.y + side))
}

export type { Query }
