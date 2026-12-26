// The large picture: rooms, and the passages between them. Found by the engine at narrow places.
// It knows at once when there is no way.
import { type Ground, WAYS4 } from './grid.ts'
import type { Link } from './shapes.ts'

export interface Passage {
  rooms: [number, number]
  /** A surface on either side. */
  from: number
  to: number
  /** How wide it is, as cells to the wall at its best spot. */
  clear: number
  /** Not walked but climbed, jumped or something else. */
  link: Link | null
}
export interface Net {
  /** Surface → room. -1: nobody ever stands there. */
  roomOf: Int32Array
  /** For each room the gate it stands on or under (index + 1), or 0. Doorways are rooms of their own. */
  gates: { wall: number; floor: number }[]
  passages: Passage[]
  /** Room → indices of passages. */
  of: number[][]
}

/** From this distance to the wall on, a place is a room and not a passage. */
const CORE = 4
/** Smaller cores are only a bulge, in cells. */
const SMALL = 32
const nets = new WeakMap<Ground, Net>()

export function netOf(ground: Ground): Net {
  const old = nets.get(ground)
  if (old) return old
  const { clear, wallGate, floorGate } = ground
  const roomOf = new Int32Array(clear.length).fill(-1)
  const gates: Net['gates'] = []
  const plain = (id: number) => clear[id]! > 0 && wallGate[id] === 0 && floorGate[id] === 0
  /** Floods from a surface over everything that fits, and gives back who was reached. */
  const flood = (seed: number, room: number, fits: (id: number) => boolean): number[] => {
    const members = [seed]
    roomOf[seed] = room
    for (let i = 0; i < members.length; i++) for (const [dx, dy] of WAYS4) {
      const next = ground.beside(members[i]!, dx, dy)
      if (next < 0 || roomOf[next] !== -1 || !fits(next)) continue
      roomOf[next] = room
      members.push(next)
    }
    return members
  }
  const grown: number[] = []
  const bulges: number[] = []
  for (let id = 0; id < clear.length; id++) {
    if (roomOf[id] !== -1 || !plain(id) || clear[id]! < CORE) continue
    const members = flood(id, gates.length, (n) => plain(n) && clear[n]! >= CORE)
    if (members.length < SMALL) { for (const m of members) roomOf[m] = -2; bulges.push(...members); continue }
    gates.push({ wall: 0, floor: 0 })
    for (const m of members) grown.push(m)
  }
  for (const m of bulges) roomOf[m] = -1
  // The cores grow into the narrow places until they meet.
  for (let i = 0; i < grown.length; i++) for (const [dx, dy] of WAYS4) {
    const next = ground.beside(grown[i]!, dx, dy)
    if (next < 0 || roomOf[next] !== -1 || !plain(next)) continue
    roomOf[next] = roomOf[grown[i]!]!
    grown.push(next)
  }
  // Whatever is left is a narrow corridor by itself, or belongs to a gate.
  for (let id = 0; id < clear.length; id++) {
    if (roomOf[id] !== -1 || clear[id] === 0) continue
    const [wall, floor] = [wallGate[id]!, floorGate[id]!]
    flood(id, gates.length, (n) => clear[n]! > 0 && wallGate[n] === wall && floorGate[n] === floor)
    gates.push({ wall, floor })
  }

  // Where two rooms touch, the widest spot is the passage. Two doors between the same rooms are two passages.
  const passages: Passage[] = []
  const seen = new Set<string>()
  for (let id = 0; id < clear.length; id++) {
    if (roomOf[id]! < 0) continue
    for (const [dx, dy] of WAYS4) {
      const other = ground.beside(id, dx, dy)
      if (other < 0 || roomOf[other]! <= roomOf[id]! || seen.has(`${id} ${other}`)) continue
      const pair: [number, number] = [roomOf[id]!, roomOf[other]!]
      const border: [number, number][] = [[id, other]]
      seen.add(`${id} ${other}`)
      for (let i = 0; i < border.length; i++) {
        const [a, b] = border[i]!
        for (const start of [a, b]) for (const [ex, ey] of [[0, 0], ...WAYS4]) {
          const near = ex === 0 && ey === 0 ? start : ground.beside(start, ex!, ey!)
          if (near < 0) continue
          for (const [fx, fy] of WAYS4) {
            const far = ground.beside(near, fx, fy)
            if (far < 0) continue
            const [low, high] = roomOf[near]! < roomOf[far]! ? [near, far] : [far, near]
            if (roomOf[low] !== pair[0] || roomOf[high] !== pair[1] || seen.has(`${low} ${high}`)) continue
            seen.add(`${low} ${high}`)
            border.push([low, high])
          }
        }
      }
      const best = border.reduce((a, b) => (Math.min(clear[b[0]]!, clear[b[1]]!) > Math.min(clear[a[0]]!, clear[a[1]]!) ? b : a))
      passages.push({ rooms: pair, from: best[0], to: best[1], clear: Math.min(clear[best[0]]!, clear[best[1]]!), link: null })
    }
  }
  for (const link of ground.plan.links ?? []) {
    const [from, to] = [standing(ground, link.from), standing(ground, link.to)]
    if (from < 0 || to < 0) continue
    passages.push({ rooms: [roomOf[from]!, roomOf[to]!], from, to, clear: 255, link })
  }
  const of: number[][] = gates.map(() => [])
  passages.forEach(({ rooms: [a, b] }, i) => { of[a]!.push(i); if (b !== a) of[b]!.push(i) })
  const net: Net = { roomOf, gates, passages, of }
  nets.set(ground, net)
  return net
}
/** The surface an author means: at this height, on ground that carries, not more than a square away. */
export function standing(ground: Ground, [x, y, height]: readonly [number, number, number]): number {
  const [cx, cy] = [Math.floor(x * 4), Math.floor(y * 4)]
  for (let ring = 0; ring <= 4; ring++) {
    let [best, least] = [-1, Infinity]
    for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue
      const [px, py] = [cx + dx, cy + dy]
      if (px < 0 || py < 0 || px >= ground.width || py >= ground.height) continue
      const cell = py * ground.width + px
      for (let s = ground.first[cell]!; s < ground.first[cell + 1]!; s++) {
        const off = Math.abs(ground.heights[s]! - height)
        if (ground.clear[s]! > 0 && off <= 2.5 && off + Math.hypot(dx, dy) / 100 < least) [best, least] = [s, off + Math.hypot(dx, dy) / 100]
      }
    }
    if (best >= 0) return best
  }
  return -1
}
