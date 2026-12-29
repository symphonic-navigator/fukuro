// Finding a way: rooms and passages first, then cell by cell, then pulled tight.
import { type Ground, type Location, type ObjectStates, STEP, WAYS4, WAYS8 } from './grid.ts'
import { Heap } from './heap.ts'
import { netOf, standing } from './net.ts'
import { CELLS, coverOf, type Area, type Link } from './shapes.ts'

/** Something that lies on the ground for a while: a web, grease, fire. */
/** `shut`: nobody walks here who has another way. `of`: what it belongs to, for whoever asks what a way leads through. */
export interface CellEffect { area: Area; layer: number; rough?: boolean; danger?: number; shut?: boolean; of?: string; fog?: boolean; dark?: boolean; light?: number }
/** Whatever is not the same all the time. */
export interface Now { objects: ObjectStates; effects?: readonly CellEffect[]; /** Those who stand in the way. */ others?: readonly { at: Location; radius: number; /** Lets the one who walks through where there is no way around. */ yields?: boolean }[] }

/** Who walks. Widths are cells to the wall: `wide` for walking upright, `tight` for squeezing through at half the pace. */
export interface Walker {
  wide: number
  tight: number
  /** So many cells somebody keeps away from walls and things wherever there is room for it. It never makes a way too narrow. */
  apart: number
  /** In feet. */
  tall: number
  /** Doors somebody opens on the way: those in one of the states the gate names, and those with these keys. */
  opens: boolean
  keys: readonly string[]
  /** Jumps down edges. Nobody does that without being told. */
  drops: boolean
  /** How much longer a way may be for each point of danger. */
  careful: number
}
export const WALKER: Walker = { wide: 2, tight: 1, apart: 3, tall: 6, opens: true, keys: [], drops: false, careful: 10 }

export interface WayPoint extends Location {
  /** How one gets here from the point before, if not on foot. */
  by?: Link['kind'] | 'drop'
  /** What it costs to come here from the point before, in squares of easy ground. */
  cost: number
}
/** The first point is the start. */
export interface Way {
  points: WayPoint[]
  cost: number
  /** It leads through something that is shut, because there is no other. `spent`: how far one gets before that. `of`: through what, in order. */
  through?: { spent: number; of: string[] }
}

const DIAGONAL = Math.SQRT2
/** What a cell close to a wall counts more when looking for a way. The way itself does not take longer. */
const NEAR = 1
/** The same for a cell where somebody stands who makes room. */
const CROWD = 6
/** The same for a cell that is shut, if there is no way around: through as little of it as possible. */
const LAST = 400
const [RIGHT, LEFT, DOWN, UP] = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => WAYS4.findIndex(([dx, dy]) => dx === x && dy === y)) as [number, number, number, number]
/** Climbing goes at a quarter of the pace. */
export const CLIMB = 4

/** What a surface is like for somebody, right now. */
export class Footing {
  readonly ground: Ground
  readonly now: Now
  readonly walker: Walker
  #effects: Map<number, CellEffect[]> | null = null
  #taken: Set<number> | null = null
  #polite: Set<number> | null = null
  #gates: Uint8Array
  /** What is shut, if one goes through it anyway. */
  #bold: Set<number> | null = null
  /** `people`: with them, or as if nobody were there. `bold`: also through what is shut. */
  constructor(ground: Ground, now: Now, walker: Walker, people = true, bold = false) {
    this.ground = ground
    this.now = now
    this.walker = walker
    this.#gates = Uint8Array.from([0, ...ground.gates.map((gate, i) => {
      const state = now.objects[gate.object] ?? ''
      if (!gate.when.includes(state)) return 0
      const hands = walker.opens && (gate.opens?.includes(state) || walker.keys.includes(gate.object))
      return ground.gateIs(i + 1, now.objects) ? (hands ? 1 : 2) : 0
    })])
    for (const effect of now.effects ?? []) {
      if (effect.shut && bold) {
        this.#bold ??= new Set()
        for (const id of surfacesIn(ground, effect.area, effect.layer)) this.#bold.add(id)
      }
      this.#effects ??= new Map()
      for (const id of surfacesIn(ground, effect.area, effect.layer)) this.#effects.set(id, [...(this.#effects.get(id) ?? []), effect])
    }
    if (people && now.others?.length) {
      this.#taken = new Set()
      this.#polite = new Set()
      for (const { at, radius, yields } of now.others) {
        const height = ground.heightAt(at)
        // Two bodies need room for both.
        const area: Area = { at: [at.x, at.y], size: [2 * (radius + walker.tight / CELLS), 0], round: true }
        for (const id of surfacesIn(ground, area)) if (Math.abs(ground.heights[id]! - height) < HEIGHT) (yields ? this.#polite : this.#taken).add(id)
      }
    }
  }
  /** What it has been asked already, plus 1. Nothing changes while somebody looks for a way. */
  #costs: Float64Array | null = null
  /** 0: not passable. Otherwise what a step on it costs, 1 being easy ground. */
  cost(id: number): number {
    const costs = (this.#costs ??= new Float64Array(this.ground.heights.length))
    return (costs[id] ||= this.#cost(id) + 1) - 1
  }
  #cost(id: number): number {
    const { ground, walker } = this
    if (ground.clear[id]! < walker.tight || ground.room[id]! < walker.tall) return 0
    const [wall, floor] = [ground.wallGate[id]!, ground.floorGate[id]!]
    if (wall > 0 && this.#gates[wall] === 2) return 0
    if (floor > 0 && this.#gates[floor] === 0) return 0
    if (this.#taken?.has(id)) return 0
    let cost = ground.rough[id] ? 2 : 1
    let danger = 0
    for (const effect of this.#effects?.get(id) ?? []) {
      if (effect.shut && !this.#bold) return 0
      if (effect.rough) cost = 2
      danger += effect.danger ?? 0
    }
    if (ground.clear[id]! < walker.wide) cost *= 2
    return cost + danger * walker.careful
  }
  /** Somebody stands here who makes room if need be. Nobody stops here, and nobody comes this way who can go around. */
  polite(id: number): boolean { return this.#polite?.has(id) ?? false }
  /** What a step here counts more when looking for a way. The way itself does not take longer. */
  dislike(id: number): number { return (this.ground.clear[id]! < this.walker.apart ? NEAR : 0) + (this.polite(id) ? CROWD : 0) + (this.#bold?.has(id) ? LAST : 0) }
  /** The surface one step in a direction leads to, or -1. Nobody cuts a corner. */
  step(id: number, dx: number, dy: number): number {
    const { ground } = this
    if (dx === 0 || dy === 0) {
      const next = ground.beside(id, dx, dy)
      return next >= 0 && this.cost(next) > 0 ? next : -1
    }
    const a = this.step(id, dx, 0)
    const b = a < 0 ? -1 : this.step(id, 0, dy)
    return b < 0 ? -1 : this.meet(a, b, dx, dy)
  }
  /** Where two straight steps meet that begin with either half of a slanting one, or -1. */
  meet(a: number, b: number, dx: number, dy: number): number {
    const next = this.step(a, 0, dy)
    return next === this.step(b, dx, 0) ? next : -1
  }
  /** Where one lands when one goes over the edge here. */
  drop(id: number, dx: number, dy: number): number {
    const { ground, now } = this
    const cell = ground.cellOf[id]!
    const [x, y] = [(cell % ground.width) + dx, Math.floor(cell / ground.width) + dy]
    if (x < 0 || y < 0 || x >= ground.width || y >= ground.height) return -1
    const to = y * ground.width + x
    const from = ground.heights[id]!
    for (const b of ground.blocksOf(to)) if (b.top > from + STEP && b.bottom < from + HEIGHT && (b.gate === 0 || ground.gateIs(b.gate, now.objects))) return -1
    let landing = -1
    for (let s = ground.first[to]!; s < ground.first[to + 1]!; s++) {
      if (!ground.there(s, now.objects)) continue
      if (ground.heights[s]! > from + STEP) break
      landing = s
    }
    return landing >= 0 && ground.heights[landing]! < from - STEP && this.cost(landing) > 0 ? landing : -1
  }
}
/** Within this many feet of height, two bodies are in each other's way. */
const HEIGHT = 5

/** Surfaces of an area, on one layer or on all. */
export function surfacesIn(ground: Ground, area: Area, layer?: number): number[] {
  const cover = coverOf(area)
  const found: number[] = []
  for (let y = Math.max(0, Math.floor(cover.y0 * CELLS)); y <= Math.min(ground.height - 1, Math.ceil(cover.y1 * CELLS)); y++) {
    for (let x = Math.max(0, Math.floor(cover.x0 * CELLS)); x <= Math.min(ground.width - 1, Math.ceil(cover.x1 * CELLS)); x++) {
      if (cover.at((x + 0.5) / CELLS, (y + 0.5) / CELLS) === null) continue
      const cell = y * ground.width + x
      for (let s = ground.first[cell]!; s < ground.first[cell + 1]!; s++) if (layer === undefined || ground.layers[s] === layer) found.push(s)
    }
  }
  return found
}

/** The rooms somebody can get to, with the passage that leads into each. This is what knows at once that there is no way. */
export function roomsFrom(footing: Footing, start: number): Map<number, number> {
  const { ground, walker } = footing
  const net = netOf(ground)
  const first = net.roomOf[start]!
  const reached = new Map([[first, -1]])
  const queue = [first]
  for (const room of queue) for (const index of net.of[room]!) {
    const { rooms: [a, b], from, to, clear, link } = net.passages[index]!
    const other = a === room ? b : a
    if (reached.has(other) || clear < walker.tight || (link && ((link.oneWay && a !== room) || !linkIs(link, footing.now.objects)))) continue
    if (footing.cost(from) === 0 && footing.cost(to) === 0) continue
    if (!enterable(footing, other)) continue
    reached.set(other, index)
    queue.push(other)
  }
  return reached
}
function enterable(footing: Footing, room: number): boolean {
  const { wall, floor } = netOf(footing.ground).gates[room]!
  if (wall === 0 && floor === 0) return true
  const { objects } = footing.now
  const { walker, ground } = footing
  if (floor > 0 && !ground.gateIs(floor, objects)) return false
  if (wall === 0 || !ground.gateIs(wall, objects)) return true
  const gate = ground.gates[wall - 1]!
  return walker.opens && (Boolean(gate.opens?.includes(objects[gate.object] ?? '')) || walker.keys.includes(gate.object))
}
/** The rooms along the shortest way through the net, or null. */
function corridor(footing: Footing, start: number, goal: number): Set<number> | null {
  const { ground, walker } = footing
  const net = netOf(ground)
  const [first, last] = [net.roomOf[start]!, net.roomOf[goal]!]
  if (first === last) return new Set([first])
  const place = (id: number) => { const c = ground.cellOf[id]!; return [c % ground.width, Math.floor(c / ground.width)] as const }
  const far = (a: number, b: number) => { const [[ax, ay], [bx, by]] = [place(a), place(b)]; return Math.hypot(ax - bx, ay - by) }
  // Between passages one goes straight; that is only a guess, but a good one.
  const heap = new Heap<{ passage: number; room: number; at: number }>()
  const best = new Map<string, number>()
  const before = new Map<string, string | null>()
  const offer = (cost: number, room: number, at: number, came: string | null) => {
    for (const index of net.of[room]!) {
      const p = net.passages[index]!
      const forth = p.rooms[0] === room
      if (p.clear < walker.tight || (p.link && ((p.link.oneWay && !forth) || !linkIs(p.link, footing.now.objects)))) continue
      const [near, over] = forth ? [p.from, p.to] : [p.to, p.from]
      const other = forth ? p.rooms[1] : p.rooms[0]
      if (!enterable(footing, other)) continue
      const total = cost + far(at, near) + (p.link ? (Math.abs(ground.heights[near]! - ground.heights[over]!) / 5) * CELLS * CLIMB : 1)
      const key = `${index} ${other}`
      if (total >= (best.get(key) ?? Infinity)) continue
      best.set(key, total)
      before.set(key, came)
      heap.push(total, { passage: index, room: other, at: over })
    }
  }
  offer(0, first, start, null)
  for (let next = heap.pop(); next; next = heap.pop()) {
    const { passage, room, at } = next.value
    const key = `${passage} ${room}`
    if (next.at > best.get(key)!) continue
    if (room === last) {
      const rooms = new Set([first, last])
      for (let k: string | null = key; k !== null; k = before.get(k)!) rooms.add(Number(k.split(' ')[1]))
      return rooms
    }
    offer(next.at, room, at, key)
  }
  return null
}

interface Search { g: Float64Array; from: Int32Array; stamp: Uint32Array; round: number }
const searches = new WeakMap<Ground, Search>()
function searchOf(ground: Ground): Search {
  let search = searches.get(ground)
  if (!search) searches.set(ground, (search = { g: new Float64Array(ground.heights.length), from: new Int32Array(ground.heights.length), stamp: new Uint32Array(ground.heights.length), round: 0 }))
  search.round++
  return search
}
/** Surfaces from start to goal, cell by cell. `rooms`: where to look. */
function cellWay(footing: Footing, start: number, goal: number, rooms: Set<number> | null): number[] | null {
  const { ground, walker } = footing
  const net = netOf(ground)
  const { g, from, stamp, round } = searchOf(ground)
  const [gx, gy] = [ground.cellOf[goal]! % ground.width, Math.floor(ground.cellOf[goal]! / ground.width)]
  const links = new Map<number, { to: number; cost: number }[]>()
  let teleports = false
  for (const p of net.passages) {
    if (!p.link || !linkIs(p.link, footing.now.objects)) continue
    if (p.link.kind === 'teleport') teleports = true
    const cost = linkCost(ground, p.link, p.from, p.to) * CELLS
    links.set(p.from, [...(links.get(p.from) ?? []), { to: p.to, cost }])
    if (!p.link.oneWay) links.set(p.to, [...(links.get(p.to) ?? []), { to: p.from, cost }])
  }
  const guess = (id: number) => {
    if (teleports) return 0
    const c = ground.cellOf[id]!
    const [dx, dy] = [Math.abs((c % ground.width) - gx), Math.abs(Math.floor(c / ground.width) - gy)]
    return Math.max(dx, dy) + (DIAGONAL - 1) * Math.min(dx, dy)
  }
  const sides = [-1, -1, -1, -1]
  const heap = new Heap<number>()
  const reach = (id: number, cost: number, came: number) => {
    if (stamp[id] === round && g[id]! <= cost + 1e-9) return
    stamp[id] = round
    g[id] = cost
    from[id] = came
    heap.push(cost + guess(id), id)
  }
  reach(start, 0, -1)
  for (let next = heap.pop(); next; next = heap.pop()) {
    const id = next.value
    if (next.at > g[id]! + guess(id) + 1e-6) continue
    if (id === goal) {
      const way = [id]
      for (let s = from[id]!; s >= 0; s = from[s]!) way.push(s)
      return way.reverse()
    }
    // The four straight steps are half of every slanting one, so they are looked at once.
    for (let k = 0; k < 4; k++) sides[k] = footing.step(id, WAYS4[k]![0], WAYS4[k]![1])
    for (const [dx, dy] of WAYS8) {
      const [across, along] = [dx === 0 ? -1 : sides[dx > 0 ? RIGHT : LEFT]!, dy === 0 ? -1 : sides[dy > 0 ? DOWN : UP]!]
      const to = dy === 0 ? across : dx === 0 ? along : across < 0 || along < 0 ? -1 : footing.meet(across, along, dx, dy)
      if (to < 0 || (rooms && !rooms.has(net.roomOf[to]!))) continue
      // A step away from the wall looks better, and costs next to nothing.
      reach(to, g[id]! + (dx !== 0 && dy !== 0 ? DIAGONAL : 1) * (footing.cost(to) + footing.dislike(to)), id)
    }
    for (const { to, cost } of links.get(id) ?? []) if (footing.cost(to) > 0) reach(to, g[id]! + cost, id)
    if (walker.drops) for (const [dx, dy] of WAYS4) {
      const to = footing.step(id, dx, dy) < 0 ? footing.drop(id, dx, dy) : -1
      if (to >= 0) reach(to, g[id]! + 1, id)
    }
  }
  return null
}
/** Can the link be used right now? */
export const linkIs = ({ needs }: Link, objects: ObjectStates): boolean => !needs || needs.states.includes(objects[needs.object] ?? '')
function linkCost(ground: Ground, link: Link, from: number, to: number): number {
  if (link.kind === 'teleport') return 0
  const [a, b] = [ground.spot(from), ground.spot(to)]
  const flat = Math.hypot(a.x - b.x, a.y - b.y)
  return link.kind === 'jump' ? Math.max(1, flat) : Math.max(1, (Math.abs(ground.heights[from]! - ground.heights[to]!) / 5) * CLIMB)
}

/** Goes straight from a surface, and says what it costs. Null: something is in the way. */
function straight(footing: Footing, from: number, to: number, spot: (id: number) => Location): { cost: number; near: number; turns: { x: number; y: number; layer: number; cost: number }[] } | null {
  const { ground } = footing
  const [a, b] = [spot(from), spot(to)]
  const long = Math.hypot(b.x - a.x, b.y - a.y)
  const point = (share: number) => [a.x + (b.x - a.x) * share, a.y + (b.y - a.y) * share] as const
  const steps = Math.max(1, Math.ceil(long * CELLS * 3))
  const turns: { x: number; y: number; layer: number; cost: number }[] = []
  let [here, cost, since, near] = [from, 0, 0, 0]
  for (let i = 1; i <= steps; i++) {
    const cell = ground.cellOf[here]!
    const [hx, hy] = [cell % ground.width, Math.floor(cell / ground.width)]
    const [x, y] = point(i / steps)
    const [dx, dy] = [Math.floor(x * CELLS) - hx, Math.floor(y * CELLS) - hy]
    if (dx !== 0 || dy !== 0) {
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return null
      const next = footing.step(here, dx, dy)
      if (next < 0) return null
      if (ground.layers[next] !== ground.layers[here]) {
        // Exactly where the line leaves the cell, so that nobody is on the wrong floor for a hair's breadth.
        let [low, high] = [(i - 1) / steps, i / steps]
        for (let k = 0; k < 40; k++) {
          const middle = (low + high) / 2
          const [mx, my] = point(middle)
          if (Math.floor(mx * CELLS) === hx && Math.floor(my * CELLS) === hy) low = middle
          else high = middle
        }
        const [tx, ty] = point(high)
        turns.push({ x: tx, y: ty, layer: ground.layers[next]!, cost: cost - since })
        since = cost
      }
      here = next
    }
    cost += (long / steps) * footing.cost(here)
    near += (long / steps) * footing.dislike(here)
  }
  return here === to ? { cost, near, turns } : null
}
/** Takes out every corner that is not needed. */
function pullTight(footing: Footing, cells: number[], ends: [Location, Location]): Way {
  const { ground } = footing
  // It begins and ends exactly where it should, not in the middle of a cell.
  const spot = (id: number): Location => (id === cells[0] ? ends[0] : id === cells.at(-1) ? ends[1] : ground.spot(id))
  const along = [0]
  const close = [0]
  const walked: boolean[] = [true]
  for (let i = 1; i < cells.length; i++) {
    const [a, b] = [spot(cells[i - 1]!), spot(cells[i]!)]
    const long = Math.hypot(b.x - a.x, b.y - a.y)
    const [c, d] = [ground.cellOf[cells[i - 1]!]!, ground.cellOf[cells[i]!]!]
    const [dx, dy] = [(d % ground.width) - (c % ground.width), Math.floor(d / ground.width) - Math.floor(c / ground.width)]
    const foot = Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && footing.step(cells[i - 1]!, dx, dy) === cells[i]
    walked.push(foot)
    along.push(along[i - 1]! + (foot ? long * footing.cost(cells[i]!) : 0))
    close.push(close[i - 1]! + long * footing.dislike(cells[i]!))
  }
  const points: WayPoint[] = [{ ...spot(cells[0]!), cost: 0 }]
  let i = 0
  while (i < cells.length - 1) {
    if (!walked[i + 1]) {
      const [from, to] = [cells[i]!, cells[i + 1]!]
      const link = (ground.plan.links ?? []).find((l) => [standing(ground, l.from), standing(ground, l.to)].every((s) => s === from || s === to))
      points.push({ ...spot(to), by: link?.kind ?? 'drop', cost: link ? linkCost(ground, link, from, to) : 1 })
      i++
      continue
    }
    // Doubling the reach and then closing in keeps this short on long ways.
    let last = i + 1
    while (last < cells.length - 1 && walked[last + 1]) last++
    // A shorter line does not lead closer along the wall than the cells did.
    const good = (j: number) => { const s = straight(footing, cells[i]!, cells[j]!, spot); return s && s.cost <= along[j]! - along[i]! + 0.02 && s.near <= close[j]! - close[i]! + 0.15 ? s : null }
    let [low, high] = [i + 1, i + 2]
    while (high <= last && good(high)) { low = high; high = i + 2 * (high - i) }
    high = Math.min(high, last + 1)
    while (high - low > 1) { const middle = (low + high) >> 1; if (good(middle)) low = middle; else high = middle }
    const line = good(low) ?? straight(footing, cells[i]!, cells[low]!, spot)
    let spent = 0
    for (const turn of line?.turns ?? []) { points.push(turn); spent += turn.cost }
    points.push({ ...spot(cells[low]!), cost: Math.max(0, (line?.cost ?? along[low]! - along[i]!) - spent) })
    i = low
  }
  return { points, cost: points.reduce((sum, p) => sum + p.cost, 0) }
}

/** Everything a way depends on, besides the ground. Plain data. */
export interface WayQuery { from: Location; to: Location; now: Now; walker: Walker }
const known = new WeakMap<Ground, { query: string; way: Way | null }>()
/** Somebody has found this way elsewhere, such as in a worker. Whoever asks for exactly the same gets it without a search. */
export function rememberWay(ground: Ground, query: WayQuery, way: Way | null): void { known.set(ground, { query: JSON.stringify(query), way }) }
/** What is shut lies on these cells. */
function shutIn(ground: Ground, now: Now): Map<number, string[]> {
  const shut = new Map<number, string[]>()
  for (const effect of now.effects ?? []) if (effect.shut) for (const id of surfacesIn(ground, effect.area, effect.layer)) shut.set(id, [...(shut.get(id) ?? []), effect.of ?? ''])
  return shut
}
/** Does somebody who stands here stand in something that is shut? In what? */
export function shutAt(ground: Ground, at: Location, now: Now): string[] {
  const id = ground.surfaceAt(at)
  return (now.effects ?? []).filter((e) => e.shut && e.layer === ground.layers[id]).filter(({ area }) => { const cell = ground.cellOf[id]!; return id >= 0 && coverOf(area).at(((cell % ground.width) + 0.5) / CELLS, (Math.floor(cell / ground.width) + 0.5) / CELLS) !== null }).map((e) => e.of ?? '')
}
/** What a way leads through from `spent` on that is shut now. Whoever stands in it already is not kept from leaving it. `within`: only so far ahead. */
export function shutOn(ground: Ground, way: Way, now: Now, spent = 0, within = Infinity): Way['through'] | undefined {
  if (!now.effects?.some((e) => e.shut)) return undefined
  const shut = shutIn(ground, now)
  const what = (at: Location) => shut.get(ground.surfaceAt(at)) ?? []
  let inside = what(along(way, spent).at).length > 0
  let [free, first] = [spent, -1]
  const of = new Set<string>()
  for (let far = spent; ; far = Math.min(way.cost, far + 1 / CELLS / 3)) {
    const here = what(along(way, far).at)
    if (here.length === 0) { inside = false; if (first < 0) free = far } else if (!inside) { if (first < 0) first = free; here.forEach((it) => of.add(it)) }
    if (far >= way.cost || far - spent >= within) break
  }
  return first < 0 ? undefined : { spent: first, of: [...of] }
}
/** Only the first part of a way. */
export function cutWay(way: Way, spent: number): Way {
  const { at, next } = along(way, spent)
  const points = way.points.slice(0, Math.min(next, way.points.length))
  const before = points.reduce((sum, p) => sum + p.cost, 0)
  return { points: [...points, { ...at, cost: Math.max(0, Math.min(spent, way.cost) - before) }], cost: Math.min(spent, way.cost) }
}
/**
 * The way from one place to another, or null if there is none. Without people in the way, if there is only one through them.
 * It leads around what is shut, however long that is. If there is no way around, it leads through, and says so.
 */
export function findWay(ground: Ground, from: Location, to: Location, now: Now, walker: Walker = WALKER): Way | null {
  const found = known.get(ground)
  if (found && found.query === JSON.stringify({ from, to, now, walker })) return found.way
  const way = search(ground, from, to, new Footing(ground, now, walker))
  if (way || !now.effects?.some((e) => e.shut)) return way
  const bold = search(ground, from, to, new Footing(ground, now, walker, true, true))
  if (!bold) return null
  const through = shutOn(ground, bold, now)
  return through ? { ...bold, through } : bold
}
function search(ground: Ground, from: Location, to: Location, footing: Footing): Way | null {
  const { walker } = footing
  const [start, goal] = [ground.surfaceAt(from), ground.surfaceAt(to)]
  if (start < 0 || goal < 0 || footing.cost(goal) === 0) return null
  if (start === goal) return { points: [{ ...from, cost: 0 }, { ...to, cost: Math.hypot(to.x - from.x, to.y - from.y) }], cost: Math.hypot(to.x - from.x, to.y - from.y) }
  const rooms = netOf(ground).roomOf[start]! < 0 ? null : corridor(footing, start, goal)
  if (!rooms && !walker.drops && netOf(ground).roomOf[start]! >= 0) return null
  const cells = (walker.drops ? null : cellWay(footing, start, goal, rooms)) ?? cellWay(footing, start, goal, null)
  if (!cells) return null
  return pullTight(footing, cells, [from, to])
}
/** Where one is after spending this much on a way, and what is left of the last step. */
export function along(way: Way, spent: number): { at: Location; by?: WayPoint['by']; share: number; next: number; done: boolean } {
  let left = spent
  for (let i = 1; i < way.points.length; i++) {
    const [a, b] = [way.points[i - 1]!, way.points[i]!]
    if (left < b.cost) {
      const share = left / b.cost
      const at = b.by ? { x: a.x, y: a.y, layer: a.layer } : { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share, layer: a.layer }
      return { at, ...(b.by ? { by: b.by } : {}), share, next: i, done: false }
    }
    left -= b.cost
  }
  const { x, y, layer } = way.points.at(-1)!
  return { at: { x, y, layer }, share: 1, next: way.points.length, done: true }
}
/** The closest place to stand, by the straight line. `from`: only where this one can get to. */
export function placeNear(ground: Ground, to: Location, now: Now, walker: Walker = WALKER, options: { from?: Location; within?: number; height?: number; /** Of places about equally close, the one nearer to here. */ toward?: Location; suits?: (at: Location) => boolean } = {}): Location | null {
  const footing = new Footing(ground, now, walker)
  const start = options.from ? ground.surfaceAt(options.from) : -1
  const net = netOf(ground)
  const rooms = start >= 0 && net.roomOf[start]! >= 0 ? roomsFrom(footing, start) : null
  const wanted = options.height ?? ground.heightAt(to)
  const [cx, cy] = [Math.floor(to.x * CELLS), Math.floor(to.y * CELLS)]
  const limit = Math.ceil((options.within ?? Math.hypot(ground.width, ground.height) / CELLS) * CELLS)
  // The middle of a square lies where cells meet, so it may belong to the one further from the wall as well.
  const even = (s: number) => [-1e-6, 1e-6].some((x) => [-1e-6, 1e-6].some((y) => { const other = ground.surfaceAt({ x: to.x + x, y: to.y + y, layer: ground.layers[s]! }); return other >= 0 && ground.clear[other]! >= walker.apart }))
  let [best, least] = [null as Location | null, Infinity]
  for (let ring = 0; ring <= limit && ring <= least + (options.toward ? 4 : 1); ring++) {
    for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx += Math.abs(dy) === ring || ring === 0 ? 1 : 2 * ring) {
      const [x, y] = [cx + dx, cy + dy]
      if (x < 0 || y < 0 || x >= ground.width || y >= ground.height) continue
      const cell = y * ground.width + x
      for (let s = ground.first[cell]!; s < ground.first[cell + 1]!; s++) {
        // Another floor is further away than it looks.
        const far = Math.hypot(dx, dy) + Math.abs(ground.heights[s]! - wanted) * 2 + (options.toward ? 0.2 * CELLS * Math.hypot((x + 0.5) / CELLS - options.toward.x, (y + 0.5) / CELLS - options.toward.y) : 0) + (ground.clear[s]! < walker.apart && !(ring === 0 && even(s)) ? 2 : 0)
        if (far >= least || footing.cost(s) === 0 || footing.polite(s) || (rooms && !rooms.has(net.roomOf[s]!))) continue
        if (ground.wallGate[s]! > 0 || ground.clear[s]! < walker.wide) continue
        const spot = dx === 0 && dy === 0 ? { x: to.x, y: to.y, layer: ground.layers[s]! } : ground.spot(s)
        if (options.suits && !options.suits(spot)) continue
        ;[best, least] = [spot, far]
      }
    }
  }
  return best
}
/** So far ahead somebody looks for a door, and to both sides for its posts. In squares. */
const AHEAD = 1.5
/** Goes straight ahead and says which surfaces that leads over, up to the first thing in the way. */
function ahead(footing: Footing, id: number, from: Location, angle: number, reach = AHEAD): { ids: number[]; free: boolean } {
  const { ground } = footing
  const ids = [id]
  for (let far = 1 / CELLS / 2; far <= reach; far += 1 / CELLS / 2) {
    const cell = ground.cellOf[id]!
    const [sx, sy] = [Math.floor((from.x + Math.cos(angle) * far) * CELLS) - (cell % ground.width), Math.floor((from.y + Math.sin(angle) * far) * CELLS) - Math.floor(cell / ground.width)]
    if (sx === 0 && sy === 0) continue
    id = footing.step(id, sx, sy)
    if (id < 0) return { ids, free: false }
    ids.push(id)
  }
  return { ids, free: true }
}
/** Is there a narrow place ahead that leads on, such as a door? A wall or a corner has something on one side only. */
function door(footing: Footing, id: number, from: Location, angle: number): boolean {
  const { ground } = footing
  const { ids, free } = ahead(footing, id, from, angle)
  if (!free) return false
  const least = Math.min(...ids.map((at) => ground.clear[at]!))
  return ids.some((at) => ground.clear[at] === least && [-1, 1].every((side) => !ahead(footing, at, ground.spot(at), angle + (side * Math.PI) / 2).free))
}
/** The surface that a short step leads to, or -1. */
function cellTo(footing: Footing, id: number, to: { x: number; y: number }): number {
  const { ground } = footing
  const cell = ground.cellOf[id]!
  const [sx, sy] = [Math.floor(to.x * CELLS) - (cell % ground.width), Math.floor(to.y * CELLS) - Math.floor(cell / ground.width)]
  return sx === 0 && sy === 0 ? id : footing.step(id, sx, sy)
}
/** Up to a square and a half to the side there is a way on with enough room: a step towards it. */
function sidestep(footing: Footing, id: number, from: Location, angle: number, pace: number): { x: number; y: number } | null {
  const { ground, walker } = footing
  for (let far = 1; far <= 1.5 * CELLS; far++) for (const side of [Math.PI / 2, -Math.PI / 2]) {
    const { ids, free } = ahead(footing, id, from, angle + side, far / CELLS)
    const there = ids.at(-1)!
    if (!free || ground.clear[there]! < walker.apart) continue
    const on = ahead(footing, there, { x: from.x + (Math.cos(angle + side) * far) / CELLS, y: from.y + (Math.sin(angle + side) * far) / CELLS, layer: ground.layers[there]! }, angle, 0.5)
    if (!on.free || on.ids.some((at) => ground.clear[at]! < walker.apart || footing.polite(at))) continue
    // Ahead as well, if that does not lead closer.
    const steps = [side * (2 / 3), side, side * 1.3].map((turn) => ({ x: from.x + Math.cos(angle + turn) * pace, y: from.y + Math.sin(angle + turn) * pace }))
    return steps.find((to) => { const next = cellTo(footing, id, to); return next >= 0 && ground.clear[next]! >= ground.clear[id]! }) ?? steps[1]!
  }
  return null
}
const TURNS = [...[0, 20, -20, 40, -40, 60, -60, 80, -80].map((turn) => [turn, false] as const), ...[0, 20, -20, 40, -40].map((turn) => [turn, true] as const)]
/** Walks in a direction by hand, and slides along whatever is in the way. */
export function steer(ground: Ground, from: Location, [dx, dy]: readonly [number, number], distance: number, now: Now, walker: Walker = WALKER): Location {
  const long = Math.hypot(dx, dy)
  if (long < 1e-6 || distance <= 0) return from
  const footing = new Footing(ground, now, walker)
  const angle = Math.atan2(dy, dx)
  const PACE = 1 / CELLS / 2
  const [wide, deep, RIM] = [ground.width / CELLS, ground.height / CELLS, 0.4]
  let here = from
  let id = ground.surfaceAt(from)
  if (id < 0) return from
  for (let left = distance; left > 1e-9; left -= PACE) {
    let isDoor: boolean | undefined
    let room: [ReturnType<typeof sidestep>] | undefined
    const among = footing.polite(id)
    const pace = Math.min(PACE, left)
    let moved = false
    // First around everybody, and only if that does not work, past those who make room.
    let close = false
    for (const [turn, past] of TURNS) {
      // Too close straight on, and room beside it: aside, rather than back and forth along it.
      if (close && turn === 60 && (room ??= [sidestep(footing, id, here, angle, pace)])[0]) break
      const a = angle + (turn * Math.PI) / 180
      // Along a wall one is slower, or it would push around corners.
      const far = pace * Math.cos((turn * Math.PI) / 180)
      const to = { x: here.x + Math.cos(a) * far, y: here.y + Math.sin(a) * far }
      // Not half over the rim of the world.
      if ((to.x < RIM && to.x < here.x) || (to.y < RIM && to.y < here.y) || (to.x > wide - RIM && to.x > here.x) || (to.y > deep - RIM && to.y > here.y)) continue
      const cell = ground.cellOf[id]!
      const [sx, sy] = [Math.floor(to.x * CELLS) - (cell % ground.width), Math.floor(to.y * CELLS) - Math.floor(cell / ground.width)]
      const next = sx === 0 && sy === 0 ? id : footing.step(id, sx, sy)
      if (next >= 0 && footing.polite(next) && !past && !among) continue
      if (next >= 0 && ground.clear[next]! < walker.apart && (ground.clear[next]! < ground.clear[id]! || (ground.clear[next]! === ground.clear[id]! && (room ??= [sidestep(footing, id, here, angle, pace)])[0] !== null)) && !(isDoor ??= door(footing, id, here, angle)) && !(Math.abs(turn) <= 40 && door(footing, id, here, a))) { close = true; continue }
      if (next < 0 || (next !== id && ground.clear[next]! < walker.wide && ground.clear[id]! >= walker.wide && Math.abs(turn) > 0)) continue
      here = { ...to, layer: ground.layers[next]! }
      id = next
      moved = true
      break
    }
    if (!moved) {
      // Half a step aside there may be room, as beside a tree. If not, the place is as narrow as it is.
      const aside = (room ?? [sidestep(footing, id, here, angle, pace)])[0]
      const on = aside ?? (ahead(footing, id, here, angle, 0.75).free ? { x: here.x + Math.cos(angle) * pace, y: here.y + Math.sin(angle) * pace } : null)
      if (!on || on.x < RIM || on.y < RIM || on.x > wide - RIM || on.y > deep - RIM) break
      const next = cellTo(footing, id, on)
      if (next < 0) break
      here = { ...on, layer: ground.layers[next]! }
      id = next
      continue
    }
    // Whoever is close to a wall, as after a door, drifts away from it while walking along.
    if (ground.clear[id]! >= walker.apart) continue
    for (const side of [Math.PI / 2, -Math.PI / 2]) {
      const [cos, sin] = [Math.cos(angle + side), Math.sin(angle + side)]
      const beside = footing.step(id, Math.round(cos), Math.round(sin))
      if (beside < 0 || footing.polite(beside) || ground.clear[beside]! <= ground.clear[id]!) continue
      const to = { x: here.x + (cos * pace) / 2, y: here.y + (sin * pace) / 2 }
      const cell = ground.cellOf[id]!
      const [sx, sy] = [Math.floor(to.x * CELLS) - (cell % ground.width), Math.floor(to.y * CELLS) - Math.floor(cell / ground.width)]
      const next = sx === 0 && sy === 0 ? id : footing.step(id, sx, sy)
      if (next < 0) continue
      here = { ...to, layer: ground.layers[next]! }
      id = next
      break
    }
  }
  return here
}
