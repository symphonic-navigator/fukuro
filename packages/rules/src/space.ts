// The only place that knows what a square is. Everything else asks here for distance, reach, cover and areas.
import type { Query, World } from './world.ts'
import { SPACE, sizeOf } from './stats.ts'
import type { BattleMap, Point } from './state.ts'

export const FEET = 5
export const key = (x: number, y: number): string => `${x},${y}`
export const fromKey = (text: string): Point => {
  const [x, y] = text.split(',').map(Number)
  return { x: x!, y: y!, elevation: 0 }
}
/** Every second diagonal counts double: 5, 10, 5, 10. */
export function gridDistance(dx: number, dy: number): number {
  const a = Math.abs(dx)
  const b = Math.abs(dy)
  const diagonal = Math.min(a, b)
  return (Math.max(a, b) - diagonal + diagonal + Math.floor(diagonal / 2)) * FEET
}

export function squaresAt(at: Point, side: number): Point[] {
  const squares: Point[] = []
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) squares.push({ x: at.x + x, y: at.y + y, elevation: at.elevation })
  return squares
}
export const sideOf = (w: World, id: string): number => SPACE[sizeOf(w, id)]
export function squaresOf(w: World, id: string, at = w.state.encounter?.positions[id]): Point[] {
  return at ? squaresAt(at, sideOf(w, id)) : []
}
export const map = (w: World): BattleMap => {
  if (!w.state.encounter) throw new Error('there is no fight going on')
  return w.state.encounter.map
}

/** Closest distance between two groups of squares; neighbours are 5 feet apart. */
export function distanceOf(a: Point[], b: Point[]): number {
  let best = Infinity
  for (const p of a) for (const q of b) best = Math.min(best, gridDistance(p.x - q.x, p.y - q.y))
  return best
}
export function distanceBetween(w: World, a: string, b: string): number {
  if (!w.state.encounter) return 0
  return distanceOf(squaresOf(w, a), squaresOf(w, b))
}
export const isAdjacent = (a: Point[], b: Point[]): boolean => a.some((p) => b.some((q) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= 1))

/** Can something with this reach touch the target? Reach 10 includes the second diagonal, as an exception to the counting. */
export function withinReach(from: Point[], to: Point[], reach: number): boolean {
  if (reach <= FEET) return reach > 0 ? isAdjacent(from, to) : from.some((p) => to.some((q) => p.x === q.x && p.y === q.y))
  return from.some((p) => to.some((q) => {
    const dx = Math.abs(p.x - q.x)
    const dy = Math.abs(p.y - q.y)
    return gridDistance(dx, dy) <= reach || (reach === 10 && dx === 2 && dy === 2)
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
function lineBlocked(ax: number, ay: number, bx: number, by: number, blocked: Set<string>): boolean {
  const x0 = Math.floor(Math.min(ax, bx)) - 1
  const x1 = Math.ceil(Math.max(ax, bx))
  const y0 = Math.floor(Math.min(ay, by)) - 1
  const y1 = Math.ceil(Math.max(ay, by))
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) if (blocked.has(key(x, y)) && crosses(ax, ay, bx, by, x, y)) return true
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
  if (Math.abs(bx - ax) === Math.abs(by - ay)) {
    const steps = Math.abs(bx - ax)
    const sx = Math.sign(bx - ax)
    const sy = Math.sign(by - ay)
    for (let i = 1; i < steps; i++) {
      const cx = ax + sx * i
      const cy = ay + sy * i
      if (Number.isInteger(cx) && Number.isInteger(cy) && blocked.has(key(sx > 0 ? cx : cx - 1, sy > 0 ? cy - 1 : cy)) && blocked.has(key(sx > 0 ? cx - 1 : cx, sy > 0 ? cy : cy - 1))) return true
    }
  }
  return false
}
const corners = (p: Point): [number, number][] => [[p.x, p.y], [p.x + 1, p.y], [p.x, p.y + 1], [p.x + 1, p.y + 1]]

const wallCache = new WeakMap<string[], Set<string>>()
function setOf(list: string[]): Set<string> {
  let set = wallCache.get(list)
  if (!set) wallCache.set(list, (set = new Set(list)))
  return set
}
export const wallsOf = (m: BattleMap): Set<string> => setOf(m.walls)
export const obstaclesOf = (m: BattleMap): Set<string> => setOf(m.obstacles)

/** 0: open, 1: cover, 2: nothing can pass. The attacker picks the best corner. */
export function coverBetween(from: Point[], to: Point[], blocking: Set<string>, softer: Set<string> = new Set()): 0 | 1 | 2 {
  if (blocking.size === 0 && softer.size === 0) return 0
  let best: 0 | 1 | 2 = 2
  for (const p of from) {
    for (const [ax, ay] of corners(p)) {
      for (const q of to) {
        const target = corners(q)
        const open = target.filter(([bx, by]) => !lineBlocked(ax, ay, bx, by, blocking)).length
        if (open === 0) continue
        if (open === 4 && (softer.size === 0 || target.every(([bx, by]) => !lineBlocked(ax, ay, bx, by, softer)))) return 0
        best = 1
      }
    }
  }
  return best
}
export function hasLine(m: BattleMap, from: Point[], to: Point[]): boolean {
  return coverBetween(from, to, wallsOf(m)) < 2
}
/** Cover for an attack: walls and obstacles, and for ranged attacks also creatures in between. */
export function coverFor(w: World, attacker: string, target: string, ranged: boolean): 0 | 1 | 2 {
  const m = map(w)
  const from = squaresOf(w, attacker)
  const to = squaresOf(w, target)
  const own = new Set([...from, ...to].map((p) => key(p.x, p.y)))
  const softer = new Set([...obstaclesOf(m)].filter((k) => !own.has(k)))
  if (ranged) {
    for (const id of w.present()) {
      if (id === attacker || id === target || w.creature(id).dead || w.rule(id, 'prone')) continue
      for (const p of squaresOf(w, id)) softer.add(key(p.x, p.y))
    }
  }
  return coverBetween(from, to, wallsOf(m), softer)
}

// ---- who is where ----

export function occupants(w: World, square: Point, except?: string): string[] {
  return w.present().filter((id) => id !== except && !w.creature(id).dead && squaresOf(w, id).some((p) => p.x === square.x && p.y === square.y))
}
const inside = (m: BattleMap, x: number, y: number): boolean => x >= 0 && y >= 0 && x < m.width && y < m.height
export function isOpen(m: BattleMap, x: number, y: number): boolean {
  return inside(m, x, y) && !wallsOf(m).has(key(x, y)) && !obstaclesOf(m).has(key(x, y))
}
/** Could the creature stand here? */
export function fits(w: World, id: string, at: Point): boolean {
  const m = map(w)
  return squaresOf(w, id, at).every((p) => isOpen(m, p.x, p.y) && occupants(w, p, id).length === 0)
}
/** Nearest free place, for figures walking to their squares and for summoned creatures. */
export function nearestFree(w: World, id: string, at: Point, maxDistance = Infinity): Point | null {
  const m = map(w)
  const start = key(at.x, at.y)
  const queue = [at]
  const seen = new Set([start])
  while (queue.length > 0) {
    const p = queue.shift()!
    if (fits(w, id, p)) return p
    for (const [dx, dy] of NEIGHBOURS) {
      const next = { x: p.x + dx, y: p.y + dy, elevation: p.elevation }
      const k = key(next.x, next.y)
      if (seen.has(k) || !inside(m, next.x, next.y) || wallsOf(m).has(k) || gridDistance(next.x - at.x, next.y - at.y) > maxDistance) continue
      seen.add(k)
      queue.push(next)
    }
  }
  return null
}

/** The reach a creature threatens with: [from, to] in feet, or null if it threatens nothing. */
export type ThreatRange = { min: number; max: number } | null
export type ThreatOf = (w: World, id: string) => ThreatRange

export function threatens(w: World, id: string, squares: Point[], range: ThreatRange): boolean {
  if (!range) return false
  const own = squaresOf(w, id)
  if (!withinReach(own, squares, range.max)) return false
  if (range.min > 0 && isAdjacent(own, squares)) return false
  return coverBetween(own, squares, wallsOf(map(w))) === 0 || hasLine(map(w), own, squares)
}

// ---- movement ----

export const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const

function difficultSquares(w: World): Set<string> {
  const set = new Set(map(w).difficult)
  for (const zone of Object.values(w.state.zones)) if (zone.difficult) for (const square of zone.squares) set.add(square)
  return set
}
export interface Reached { at: Point; cost: number; path: Point[]; threats: number; canStop: boolean }

/**
 * All squares within `feet`, with the cheapest path to each; of equally short paths the one that leaves the
 * fewest threatened squares. Allies can be passed, enemies and corners of walls cannot.
 */
export function reachable(w: World, id: string, feet: number, threatened: Set<string> = new Set()): Map<string, Reached> {
  const m = map(w)
  const start = w.state.encounter!.positions[id]!
  const side = sideOf(w, id)
  const difficult = w.rule(id, 'ignores-difficult-terrain') ? new Set<string>() : difficultSquares(w)
  const enemies = new Set<string>()
  const taken = new Set<string>()
  for (const other of w.present()) {
    if (other === id || w.creature(other).dead) continue
    for (const p of squaresOf(w, other)) {
      taken.add(key(p.x, p.y))
      if (!w.isAlly(other, id) && !w.rule(other, 'helpless')) enemies.add(key(p.x, p.y))
    }
  }
  const every = (at: Point, test: (k: string, x: number, y: number) => boolean) => squaresAt(at, side).every((p) => test(key(p.x, p.y), p.x, p.y))
  const open = (at: Point) => every(at, (k, x, y) => isOpen(m, x, y) && !enemies.has(k))
  interface Step { at: Point; cost: number; odd: 0 | 1; threats: number; from: Step | null }
  const best = new Map<string, Step>()
  const queue: Step[] = [{ at: start, cost: 0, odd: 0, threats: 0, from: null }]
  best.set(`${key(start.x, start.y)}/0`, queue[0]!)
  const better = (a: Step, b: Step) => a.cost < b.cost || (a.cost === b.cost && a.threats < b.threats)
  while (queue.length > 0) {
    let index = 0
    for (let i = 1; i < queue.length; i++) if (better(queue[i]!, queue[index]!)) index = i
    const step = queue.splice(index, 1)[0]!
    if (best.get(`${key(step.at.x, step.at.y)}/${step.odd}`) !== step) continue
    for (const [dx, dy] of NEIGHBOURS) {
      const at = { x: step.at.x + dx, y: step.at.y + dy, elevation: step.at.elevation }
      if (!open(at)) continue
      const diagonal = dx !== 0 && dy !== 0
      if (diagonal && !(every({ ...step.at, x: at.x }, (_, x, y) => isOpen(m, x, y)) && every({ ...step.at, y: at.y }, (_, x, y) => isOpen(m, x, y)))) continue
      const rough = squaresAt(at, side).some((p) => difficult.has(key(p.x, p.y)))
      const cost = step.cost + (diagonal && step.odd === 1 ? 2 : 1) * (rough ? 2 : 1) * FEET
      if (cost > feet) continue
      const next: Step = {
        at, cost, odd: diagonal ? ((1 - step.odd) as 0 | 1) : step.odd, from: step,
        threats: step.threats + (threatened.has(key(step.at.x, step.at.y)) ? 1 : 0),
      }
      const k = `${key(at.x, at.y)}/${next.odd}`
      const known = best.get(k)
      if (known && !better(next, known)) continue
      best.set(k, next)
      queue.push(next)
    }
  }
  const result = new Map<string, Reached>()
  for (const step of best.values()) {
    const k = key(step.at.x, step.at.y)
    const known = result.get(k)
    if (known && (known.cost < step.cost || (known.cost === step.cost && known.threats <= step.threats))) continue
    const path: Point[] = []
    for (let s: Step | null = step; s?.from; s = s.from) path.unshift(s.at)
    result.set(k, { at: step.at, cost: step.cost, path, threats: step.threats, canStop: step.cost === 0 || every(step.at, (square) => !taken.has(square)) })
  }
  return result
}
/** Cost of walking exactly this path, or null if it isn't possible. */
export function pathCost(w: World, id: string, path: Point[]): number | null {
  const m = map(w)
  const side = sideOf(w, id)
  const difficult = w.rule(id, 'ignores-difficult-terrain') ? new Set<string>() : difficultSquares(w)
  let at = w.state.encounter!.positions[id]!
  let cost = 0
  let diagonals = 0
  for (const next of path) {
    const dx = next.x - at.x
    const dy = next.y - at.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return null
    const squares = squaresAt(next, side)
    if (!squares.every((p) => isOpen(m, p.x, p.y) && occupants(w, p, id).every((o) => w.isAlly(o, id) || w.rule(o, 'helpless')))) return null
    const diagonal = dx !== 0 && dy !== 0
    if (diagonal && ![{ ...at, x: next.x }, { ...at, y: next.y }].every((c) => squaresAt(c, side).every((p) => isOpen(m, p.x, p.y)))) return null
    const rough = squares.some((p) => difficult.has(key(p.x, p.y)))
    cost += (diagonal && diagonals++ % 2 === 1 ? 2 : 1) * (rough ? 2 : 1) * FEET
    at = next
  }
  return cost
}

// ---- areas ----

/**
 * Squares of a burst around a grid intersection (the corner with the lowest coordinates of `corner`),
 * counted by the book: a 20-foot radius covers 44 squares.
 */
export function burst(m: BattleMap, corner: { x: number; y: number }, radius: number): Point[] {
  const reach = Math.ceil(radius / FEET)
  const squares: Point[] = []
  for (let dx = -reach; dx < reach; dx++) {
    for (let dy = -reach; dy < reach; dy++) {
      const far = gridDistance(dx >= 0 ? dx + 1 : -dx, dy >= 0 ? dy + 1 : -dy)
      const x = corner.x + dx
      const y = corner.y + dy
      if (far <= radius && inside(m, x, y) && !wallsOf(m).has(key(x, y)) && openFrom(m, corner, x, y)) squares.push({ x, y, elevation: 0 })
    }
  }
  return squares
}
function openFrom(m: BattleMap, corner: { x: number; y: number }, x: number, y: number): boolean {
  const walls = wallsOf(m)
  return walls.size === 0 || corners({ x, y, elevation: 0 }).some(([bx, by]) => !lineBlocked(corner.x, corner.y, bx, by, walls))
}
/** A burst around a creature reaches as far beyond its own squares as the radius says. */
export function burstAround(w: World, id: string, radius: number): Point[] {
  const m = map(w)
  const own = squaresOf(w, id)
  const squares: Point[] = []
  for (let x = 0; x < m.width; x++) {
    for (let y = 0; y < m.height; y++) {
      const p = { x, y, elevation: 0 }
      if (!wallsOf(m).has(key(x, y)) && distanceOf(own, [p]) <= radius && hasLine(m, own, [p])) squares.push(p)
    }
  }
  return squares
}
/** A quarter circle from the edge of the caster's space towards `at`, in one of eight directions. */
export function cone(w: World, id: string, at: Point, length: number): Point[] {
  const m = map(w)
  const own = squaresOf(w, id)
  const side = sideOf(w, id)
  const from = own[0]!
  const center = { x: from.x + side / 2, y: from.y + side / 2 }
  const turn = Math.round(Math.atan2(at.y + 0.5 - center.y, at.x + 0.5 - center.x) / (Math.PI / 4))
  const dx = Math.round(Math.cos(turn * Math.PI / 4))
  const dy = Math.round(Math.sin(turn * Math.PI / 4))
  const squares: Point[] = []
  for (let x = 0; x < m.width; x++) {
    for (let y = 0; y < m.height; y++) {
      const p = { x, y, elevation: 0 }
      if (wallsOf(m).has(key(x, y)) || own.some((o) => o.x === x && o.y === y) || distanceOf(own, [p]) > length) continue
      // Position relative to the nearest edge of the caster's space.
      const rx = x < from.x ? x - from.x : x >= from.x + side ? x - (from.x + side - 1) : 0
      const ry = y < from.y ? y - from.y : y >= from.y + side ? y - (from.y + side - 1) : 0
      const within = dx !== 0 && dy !== 0 ? rx * dx > 0 && ry * dy > 0 : dx !== 0 ? rx * dx > 0 && Math.abs(ry) < Math.max(1, Math.abs(rx)) : ry * dy > 0 && Math.abs(rx) < Math.max(1, Math.abs(ry))
      if (within && hasLine(m, own, [p])) squares.push(p)
    }
  }
  return squares
}
export function line(w: World, id: string, at: Point, length: number): Point[] {
  const m = map(w)
  const own = squaresOf(w, id)
  const side = sideOf(w, id)
  const sx = own[0]!.x + side / 2
  const sy = own[0]!.y + side / 2
  const span = Math.hypot(at.x + 0.5 - sx, at.y + 0.5 - sy) || 1
  const ux = (at.x + 0.5 - sx) / span
  const uy = (at.y + 0.5 - sy) / span
  const squares = new Map<string, Point>()
  for (let t = 0; t <= (length / FEET + side) * 10; t++) {
    const x = Math.floor(sx + (ux * t) / 10)
    const y = Math.floor(sy + (uy * t) / 10)
    if (own.some((o) => o.x === x && o.y === y)) continue
    const p = { x, y, elevation: 0 }
    if (!inside(m, x, y) || wallsOf(m).has(key(x, y)) || distanceOf(own, [p]) > length) break
    squares.set(key(x, y), p)
  }
  return [...squares.values()]
}

/** Two opposite sides, both threatened by allies. */
export function flanks(w: World, attacker: string, target: string, threat: ThreatOf): boolean {
  if (w.rule(target, 'cannot-be-flanked')) return false
  const side = sideOf(w, target)
  const base = w.state.encounter!.positions[target]!
  const targetSquares = squaresOf(w, target)
  return w.present().some((ally) => {
    if (ally === attacker || ally === target || !w.isAlly(ally, attacker) || !w.isUp(ally) || !threatens(w, ally, targetSquares, threat(w, ally))) return false
    return squaresOf(w, attacker).some((a) => squaresOf(w, ally).some((b) => opposite(a, b, base, side)))
  })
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
