// Opens the closed mouth of a head: cuts it along the line where the lips meet, puts teeth, a tongue and a dark inside behind it, and
// adds morph targets with the usual names, so that it can speak.
// node tools/open-mouth.ts <in.glb> <points.json> <out.glb>
// The points: docs/cookbook/let-lips-move.md
import { type Accessor, type Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

export type Vec = [number, number, number]
export interface MouthPoints {
  metres_per_unit: number
  /** In the groove between the lips, from one corner to the other. */
  lips_corner_to_corner: Vec[]
  chin: Vec
  /** Both eyes, in any order. */
  eyes_right_left: [Vec, Vec]
  nose_tip: Vec
}
/** Everybody else calls them this way too. */
export const TARGETS = ['jawOpen', 'mouthUpperUp', 'mouthLowerDown', 'mouthPucker', 'mouthStretch', 'mouthPress', 'mouthRollLower', 'mouthSmile'] as const
export type Target = (typeof TARGETS)[number]

/** Points of a mesh that lie at the same place are one, whatever their pictures say. */
export function weld(place: ArrayLike<number>): { of: Uint32Array; at: Vec[] } {
  const known = new Map<string, number>()
  const [of, at] = [new Uint32Array(place.length / 3), [] as Vec[]]
  for (let i = 0; i < of.length; i++) {
    const p: Vec = [place[i * 3]!, place[i * 3 + 1]!, place[i * 3 + 2]!]
    const key = p.map((n) => Math.round(n * 1e6)).join()
    let n = known.get(key)
    if (n === undefined) { known.set(key, (n = at.length)); at.push(p) }
    of[i] = n
  }
  return { of, at }
}
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const far = (a: Vec, b: Vec): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
const bell = (x: number, wide: number) => Math.exp(-0.5 * (x / wide) ** 2)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

type Around = Map<number, number>[]
function neighbours(faces: Uint32Array, at: Vec[]): Around {
  const all: Around = at.map(() => new Map())
  for (let i = 0; i < faces.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
    const [p, q] = [faces[i + a]!, faces[i + b]!]
    if (p === q) continue
    const long = far(at[p]!, at[q]!)
    all[p]!.set(q, long)
    all[q]!.set(p, long)
  }
  return all
}
/** How far everybody is from the nearest of `from`, along the edges. `cost` makes a way longer than it is. Ends at `most`. */
function ways(around: Around, from: readonly number[], most = Infinity, cost: (a: number, b: number, long: number) => number = (_, __, long) => long): { far: Float64Array; before: Int32Array } {
  const [long, before] = [new Float64Array(around.length).fill(Infinity), new Int32Array(around.length).fill(-1)]
  const heap: [number, number][] = []
  const put = (it: [number, number]) => {
    let i = heap.push(it) - 1
    while (i > 0) { const up = (i - 1) >> 1; if (heap[up]![0] <= it[0]) break; heap[i] = heap[up]!; i = up }
    heap[i] = it
  }
  const take = () => {
    const [first, last] = [heap[0]!, heap.pop()!]
    if (heap.length > 0) {
      let i = 0
      for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1]![0] < heap[k]![0]) k++; if (heap[k]![0] >= last[0]) break; heap[i] = heap[k]!; i = k }
      heap[i] = last
    }
    return first
  }
  for (const it of from) { long[it] = 0; put([0, it]) }
  while (heap.length > 0) {
    const [d, p] = take()
    if (d > long[p]!) continue
    for (const [q, edge] of around[p]!) {
      const next = d + cost(p, q, edge)
      if (next < long[q]! && next <= most) { long[q] = next; before[q] = p; put([next, q]) }
    }
  }
  return { far: long, before }
}
/** The points of the mesh along the deep of the groove, from one corner to the other. */
export function grooveOf(at: Vec[], around: Around, points: readonly Vec[], mm: number): number[] {
  const [first, last] = [points[0]!, points.at(-1)!]
  const line = (x: number): Vec => {
    const i = Math.max(1, points.findIndex((it) => it[0] >= x) === -1 ? points.length - 1 : points.findIndex((it) => it[0] >= x))
    const [a, b] = [points[i - 1]!, points[i]!]
    const t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0] || 1)))
    return [x, mix(a[1], b[1], t), mix(a[2], b[2], t)]
  }
  const near = at.flatMap((p, i) => (p[0] > first[0] - 8 * mm && p[0] < last[0] + 8 * mm && Math.abs(p[1] - line(p[0])[1]) < 6 * mm && Math.abs(p[2] - line(p[0])[2]) < 14 * mm ? [i] : []))
  // How far each of them is in front of the deepest place above and below it.
  const deep = new Map(near.map((i) => [i, at[i]![2] - Math.min(...near.filter((k) => Math.abs(at[k]![0] - at[i]![0]) < 1.2 * mm).map((k) => at[k]![2]))]))
  const corner = (p: Vec) => near.reduce((best, i) => { const worth = (k: number) => far(at[k]!, p) + 2 * deep.get(k)!; return worth(i) < worth(best) ? i : best }, near[0]!)
  const [from, to] = [corner(first), corner(last)]
  const { before } = ways(around, [from], Infinity, (a, b, long) => (deep.has(a) && deep.has(b) ? long * (0.15 + (deep.get(a)! + deep.get(b)!) / mm) : Infinity))
  const way = [to]
  while (way[0] !== from) { const next = before[way[0]!]!; if (next < 0) throw new Error('there is no way along the lips from corner to corner. Do the points lie on the mesh?'); way.unshift(next) }
  return way
}
/** Which triangles at the line lie below it. The two sides of the line hang together only at its ends. */
function belowLine(faces: Uint32Array, at: Vec[], line: readonly number[]): Set<number> {
  const inner = new Map(line.map((p, i) => [p, i]))
  const edges = new Map<string, number[]>()
  const touching: number[] = []
  const key = (a: number, b: number) => (a < b ? `${a} ${b}` : `${b} ${a}`)
  const cut = new Set(line.slice(1).map((p, i) => key(line[i]!, p)))
  for (let f = 0; f < faces.length; f += 3) {
    const corners = [faces[f]!, faces[f + 1]!, faces[f + 2]!]
    if (!corners.some((p) => { const i = inner.get(p); return i !== undefined && i > 0 && i < line.length - 1 })) continue
    touching.push(f)
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) { const k = key(corners[a]!, corners[b]!); edges.set(k, [...(edges.get(k) ?? []), f]) }
  }
  // Around each point of the line the triangles are two fans, and the line runs between them.
  const side = new Map<number, number>()
  const parts: number[][] = []
  for (const start of touching) {
    if (side.has(start)) continue
    const part = [start]
    side.set(start, parts.length)
    for (const f of part) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
      const k = key(faces[f + a]!, faces[f + b]!)
      if (cut.has(k)) continue
      // Only across edges that end at the line: anywhere else one could walk around its end.
      if (![faces[f + a]!, faces[f + b]!].some((p) => { const i = inner.get(p); return i !== undefined && i > 0 && i < line.length - 1 })) continue
      for (const next of edges.get(k)!) if (!side.has(next)) { side.set(next, parts.length); part.push(next) }
    }
    parts.push(part)
  }
  // A triangle on the lower side, on its way along the line, has the line on the other hand than one above it.
  const below = new Set<number>()
  for (const part of parts) {
    let vote = 0
    for (const f of part) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
      const [i, k] = [inner.get(faces[f + a]!), inner.get(faces[f + b]!)]
      if (i !== undefined && k !== undefined && Math.abs(i - k) === 1) vote += Math.sign(k - i)
    }
    // Triangles turn to the left as seen from the front, and the line runs to the right: whoever has it as their lower edge lies above.
    if (vote < 0) for (const f of part) below.add(f)
  }
  return below
}

export interface Cut {
  /** Points of the welded mesh, with those of the lower lip added at the end. */
  at: Vec[]
  faces: Uint32Array
  upper: number[]
  /** The same places as `upper`, in the same order. At both ends it is the same point. */
  lower: number[]
  /** Which point each of the added ones was. */
  twin: Map<number, number>
}
export function cutLips(at: Vec[], faces: Uint32Array, points: readonly Vec[], mm: number): Cut {
  const line = grooveOf(at, neighbours(faces, at), points, mm)
  const below = belowLine(faces, at, line)
  const [all, next] = [[...at], faces.slice()]
  const twin = new Map<number, number>()
  const lower = line.map((p, i) => { if (i === 0 || i === line.length - 1) return p; twin.set(all.length, p); return all.push([...at[p]!]) - 1 })
  const other = new Map(line.map((p, i) => [p, lower[i]!]))
  for (const f of below) for (let k = 0; k < 3; k++) next[f + k] = other.get(next[f + k]!) ?? next[f + k]!
  return { at: all, faces: next, upper: line, lower, twin }
}

/** Where each point goes at the full strength of each target. */
export function targetsOf({ at, faces, upper, lower }: Cut, { chin, eyes_right_left: eyes, nose_tip: nose }: MouthPoints, mm: number): Record<Target, Float32Array> {
  const around = neighbours(faces, at)
  const [left, right] = [at[upper[0]!]!, at[upper.at(-1)!]!]
  const middle: Vec = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2, (left[2] + right[2]) / 2]
  const half = (right[0] - left[0]) / 2
  const reach = 45 * mm
  const [toUpper, toLower] = [ways(around, upper, reach).far, ways(around, lower, reach).far]
  // Whatever hangs on the jaw goes along with it, and what is between it and the rest of the head stretches.
  const eye = (eyes[0][1] + eyes[1][1]) / 2
  const joint: Vec = [0, mix(middle[1], eye, 0.55), middle[2] - 85 * mm]
  const jaw = new Float32Array(at.length).fill(-1)
  const chinHigh = middle[1] - chin[1]
  at.forEach((p, i) => {
    const under = chin[1] - 0.25 * chinHigh
    if (p[1] > mix(middle[1], nose[1], 0.75) || p[2] < joint[2] + 12 * mm || p[1] < under - 45 * mm) jaw[i] = 0
    else if (far(p, chin) < 17 * mm) jaw[i] = 1
  })
  for (const i of upper) jaw[i] = 0
  for (const i of lower.slice(1, -1)) jaw[i] = 1
  for (const i of [upper[0]!, upper.at(-1)!]) jaw[i] = 0.4
  relax(jaw, around)
  const out = Object.fromEntries(TARGETS.map((name) => [name, new Float32Array(at.length * 3)])) as Record<Target, Float32Array>
  const add = (name: Target, i: number, x: number, y: number, z: number) => { const to = out[name]; to[i * 3]! += x * mm; to[i * 3 + 1]! += y * mm; to[i * 3 + 2]! += z * mm }
  const turn = 0.2
  at.forEach((p, i) => {
    const [y, z] = [p[1] - joint[1], p[2] - joint[2]]
    const w = jaw[i]!
    if (w > 0.0005) {
      const a = turn * w
      add('jawOpen', i, 0, (y * Math.cos(a) - z * Math.sin(a) - y) / mm, (y * Math.sin(a) + z * Math.cos(a) - z) / mm)
    }
    const near = Math.min(toUpper[i]!, toLower[i]!)
    if (near >= reach) return
    const x = (p[0] - middle[0]) / half
    const aside = Math.abs(x)
    const isLower = toLower[i]! < toUpper[i]!
    const soft = near / mm
    // Nothing moves at the nose and below the chin.
    const [along, calm] = [Math.max(0, 1 - x * x), smooth(reach, reach * 0.55, near)]
    const lip = bell(soft, 7) * calm
    if (!isLower) add('mouthUpperUp', i, 0, 6 * lip * Math.sqrt(along), 1.2 * lip * along)
    else add('mouthLowerDown', i, 0, -7 * lip * Math.sqrt(along), 1 * lip * along)
    const round = bell(soft, 11) * calm * smooth(1.9, 0.9, aside)
    // The corners come in most, and the lips turn out a little.
    add('mouthPucker', i, -Math.sign(x) * half / mm * 0.42 * round * Math.min(1, aside) * (aside > 1 ? 1 : aside ** 0.6), (isLower ? -1 : 1) * 1.4 * bell(soft, 5) * along, 6.5 * round * mix(0.55, 1, along))
    const corner = bell((aside - 1) * half / mm, 9) * bell((p[1] - middle[1]) / mm, 10) * calm
    add('mouthStretch', i, Math.sign(x) * 6 * corner, -1.2 * corner, -2.5 * corner)
    add('mouthSmile', i, Math.sign(x) * 5 * corner, 6 * corner, -2.5 * corner)
    const edge = bell(soft, 4.5) * calm * Math.sqrt(along)
    add('mouthPress', i, 0, (isLower ? 0.5 : -0.5) * edge, -1.8 * edge)
    if (isLower) add('mouthRollLower', i, 0, 4.5 * lip * Math.sqrt(along), -4.5 * bell(soft, 6) * calm * along)
  })
  return out
}
/** Fills in whoever is below 0, so that they lie between those around them. */
function relax(value: Float32Array, around: Around): void {
  const open = [...value.keys()].filter((i) => value[i]! < 0)
  const seeds = [...value.keys()].filter((i) => value[i]! >= 0)
  // Begins with the nearest one who knows, and that is soon smooth.
  const { far: long, before } = ways(around, seeds)
  for (const i of open.sort((a, b) => long[a]! - long[b]!)) value[i] = before[i]! >= 0 ? value[before[i]!]! : 0
  for (let round = 0; round < 500; round++) for (const i of round % 2 ? open : [...open].reverse()) {
    let [sum, all] = [0, 0]
    for (const [k, long] of around[i]!) { sum += value[k]! / long; all += 1 / long }
    if (all > 0) value[i] = value[i]! + 1.7 * (sum / all - value[i]!)
  }
  for (const i of open) value[i] = Math.min(1, Math.max(0, value[i]!))
}

export interface Part { place: number[]; color: number[]; faces: number[]; /** Target → where each point goes. */ moves: Record<Target, number[]> }
/** What is behind the lips: the inside of the lips and of the cheeks, both rows of teeth with gums, and the tongue. */
export function insideOf({ at, upper, lower }: Cut, targets: Record<Target, Float32Array>, points: MouthPoints, mm: number): Part {
  const part: Part = { place: [], color: [], faces: [], moves: Object.fromEntries(TARGETS.map((name) => [name, []])) as unknown as Part['moves'] }
  const [left, right] = [at[upper[0]!]!, at[upper.at(-1)!]!]
  const [cx, half] = [(left[0] + right[0]) / 2, (right[0] - left[0]) / 2]
  const middle = [cx, (left[1] + right[1]) / 2] as const
  /** The line of the lips at the middle: teeth lie behind it. */
  const front = upper.reduce((best, i) => (Math.abs(at[i]![0] - cx) < Math.abs(at[best]![0] - cx) ? i : best), upper[0]!)
  const lips = at[front]!
  const eye = (points.eyes_right_left[0][1] + points.eyes_right_left[1][1]) / 2
  const joint: Vec = [0, mix(middle[1], eye, 0.55), (left[2] + right[2]) / 2 - 85 * mm]
  const put = (p: Vec, color: Vec, move: (name: Target) => Vec): number => {
    part.place.push(...p)
    part.color.push(...color)
    for (const name of TARGETS) part.moves[name].push(...move(name))
    return part.place.length / 3 - 1
  }
  const withJaw = (p: Vec) => (name: Target): Vec => {
    if (name !== 'jawOpen') return [0, 0, 0]
    const [y, z] = [p[1] - joint[1], p[2] - joint[2]]
    return [0, y * Math.cos(0.2) - z * Math.sin(0.2) - y, y * Math.sin(0.2) + z * Math.cos(0.2) - z]
  }
  const quad = (a: number, b: number, c: number, d: number) => part.faces.push(a, b, c, a, c, d)

  // The inside, as a bag from the upper lip around the back to the lower one.
  const RINGS = 13
  const flesh: Vec = [0.1, 0.02, 0.018]
  const dark: Vec = [0.012, 0.003, 0.003]
  const rows = upper.map((u, i) => {
    const l = lower[i]!
    const p = at[u]!
    const t = (p[0] - cx) / half
    // Flat at the corners, deep in the middle.
    const room = Math.sqrt(Math.max(0, 1 - t * t))
    return Array.from({ length: RINGS }, (_, k) => {
      const s = k / (RINGS - 1)
      const angle = s * Math.PI
      const deep = Math.sin(angle) ** 0.7
      const high = Math.cos(angle) * Math.sin(angle) * 2
      const q: Vec = [p[0] - (p[0] - cx) * 0.12 * deep, p[1] + high * 15 * mm * room, p[2] - deep * 45 * mm * room]
      const by = smooth(0.12, 0.88, s)
      return put(q, [0, 1, 2].map((n) => mix(flesh[n]!, dark[n]!, smooth(0, 0.2, Math.min(s, 1 - s)))) as Vec, (name) => {
        const [a, b] = [targets[name].subarray(u * 3, u * 3 + 3), targets[name].subarray(l * 3, l * 3 + 3)]
        // Only the lips themselves are pushed around by the lips.
        const share = name === 'jawOpen' ? 1 : 1 - smooth(0, 0.35, Math.min(s, 1 - s))
        return [0, 1, 2].map((n) => mix(a[n]!, b[n]!, by) * share) as Vec
      })
    })
  })
  for (let i = 1; i < rows.length; i++) for (let k = 1; k < RINGS; k++) quad(rows[i - 1]![k - 1]!, rows[i]![k - 1]!, rows[i]![k]!, rows[i - 1]![k]!)

  // Teeth stand on a bow: flat in front, then backward. `along` is the way on it from the middle, in millimeters.
  const bow = (along: number, wide: number, back: number): { x: number; z: number; turn: number } => {
    let [x, z] = [0, 0]
    const steps = 24
    const turnAt = (s: number) => 1.42 * (1 - Math.exp(-((s / wide) ** 1.7)))
    for (let k = 0; k < steps; k++) { const a = turnAt((Math.abs(along) * (k + 0.5)) / steps); x += (Math.cos(a) * Math.abs(along)) / steps; z -= (Math.sin(a) * Math.abs(along)) / steps }
    return { x: Math.sign(along) * x, z: z - back, turn: Math.sign(along) * turnAt(Math.abs(along)) }
  }
  const enamel: Vec = [0.66, 0.6, 0.5]
  const gum: Vec = [0.36, 0.1, 0.095]
  /** How far back the line of the lips is at a place beside the middle, in millimeters. */
  const lineAt = (x: number): number => {
    const next = upper.findIndex((i) => at[i]![0] >= cx + x * mm)
    if (next <= 0) return Infinity
    const [a, b] = [at[upper[next - 1]!]!, at[upper[next]!]!]
    return (mix(a[2], b[2], (cx + x * mm - a[0]) / (b[0] - a[0] || 1)) - lips[2]) / mm
  }
  /** Teeth never stand out between the closed lips: a narrow mouth gets a narrower bow. */
  const fits = (long: number, thick: number, wide: number, back: number) => {
    for (let s = -long; s <= long; s += 1) { const { x, z, turn } = bow(s, wide, back); if (Math.abs(x) < half / mm * 0.98 && z + (Math.cos(turn) * thick) / 2 > lineAt(x + (Math.sin(turn) * thick) / 2) - 1.5) return false }
    return true
  }
  const row = (sizes: readonly (readonly [wide: number, tall: number, thick: number])[], wide: number, back: number, edge: number, up: 1 | -1, move: (p: Vec) => (name: Target) => Vec) => {
    const [long, most] = [sizes.reduce((sum, [w]) => sum + w, 0), 7]
    while (wide > 17 && !fits(long, most, wide, back)) wide -= 1
    while (back < 14 && !fits(long, most, wide, back)) back += 0.5
    for (const side of [-1, 1]) {
      let from = 0
      sizes.forEach(([w, tall, thick], n) => {
        const spot = bow(side * (from + w / 2), wide, back)
        from += w
        const [out, across]: [Vec, Vec] = [[Math.sin(spot.turn), 0, Math.cos(spot.turn)], [Math.cos(spot.turn), 0, -Math.sin(spot.turn)]]
        const shade = (up > 0 ? 1 : 0.75) * (1 - 0.1 * n)
        const [COLS, HIGH] = [9, 8]
        const grid: number[][] = []
        for (let r = 0; r <= HIGH; r++) {
          const v = r / HIGH
          grid.push(Array.from({ length: COLS + 1 }, (_, c) => {
            // Around the tooth: over its front from side to side, and a little around the corner.
            const u = (c / COLS) * 2 - 1
            const plump = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 5))
            const narrow = mix(1.01, 0.84, v ** 1.6) * (r === 0 ? 0.94 : 1)
            // The biting edge is thin and a little round, the neck goes into the gum.
            const bulge = Math.sin(Math.min(1, v * 0.85 + 0.15) * Math.PI) ** 0.5
            const depth = thick * 0.5 * plump * (0.55 + 0.45 * bulge) - (r === 0 ? thick * 0.35 : 0)
            const y = edge + up * (tall * v + (r <= 1 ? 0.35 * Math.abs(u) ** 4 : 0))
            const p: Vec = [cx + (spot.x + across[0] * u * w * 0.5 * narrow + out[0] * depth) * mm, lips[1] + y * mm, lips[2] + (spot.z + across[2] * u * w * 0.5 * narrow + out[2] * depth) * mm]
            const cavity = shade * mix(0.5, 1, plump ** 0.5) * mix(1, 0.85, v)
            return put(p, enamel.map((it) => it * cavity) as Vec, move(p))
          }))
        }
        for (let r = 1; r <= HIGH; r++) for (let c = 1; c <= COLS; c++) up > 0 ? quad(grid[r - 1]![c - 1]!, grid[r - 1]![c]!, grid[r]![c]!, grid[r]![c - 1]!) : quad(grid[r - 1]![c - 1]!, grid[r]![c - 1]!, grid[r]![c]!, grid[r - 1]![c]!)
      })
      // The gum runs over all of them in arches.
      const N = 64
      let last: number[] | null = null
      for (let i = 0; i <= N; i++) {
        const s = (from * i) / N
        const spot = bow(side * s, wide, back)
        let [sum, tall, inTooth] = [0, sizes[0]![1], 0]
        for (const [w, t] of sizes) { if (s <= sum + w || w === sizes.at(-1)![0]) { tall = t; inTooth = Math.min(1, Math.max(0, (s - sum) / w)); if (s <= sum + w) break } sum += w }
        const arch = Math.sin(inTooth * Math.PI) ** 0.6
        const ring = [0, 1, 2, 3, 4].map((k) => {
          const y = edge + up * (tall * 0.8 - 1.5 * (1 - arch) + k * mix(1.9, 0.9, s / from) + (k === 0 ? 0 : 0.3))
          const thick = (k === 0 ? 1 : mix(2.7, 1.6, s / from) - 0.35 * (k - 1)) + 0.35 * arch
          const p: Vec = [cx + (spot.x + Math.sin(spot.turn) * thick) * mm, lips[1] + y * mm, lips[2] + (spot.z + Math.cos(spot.turn) * thick) * mm]
          return put(p, gum.map((it) => it * (1 - 0.55 * (s / from)) * (1 - 0.1 * k)) as Vec, move(p))
        })
        if (last) for (let k = 1; k < ring.length; k++) (side > 0) === (up > 0) ? quad(last[k - 1]!, ring[k - 1]!, ring[k]!, last[k]!) : quad(last[k - 1]!, last[k]!, ring[k]!, ring[k - 1]!)
        last = ring
      }
    }
  }
  const still = () => (): Vec => [0, 0, 0]
  // Sizes of grown people, in millimeters, from the middle outward.
  row([[8.5, 10, 6.5], [6.6, 9, 6], [7.6, 10, 7], [7, 8.2, 8], [6.8, 8, 8], [10, 7.5, 10]], 27, 6.5, -1.6, 1, still)
  row([[5.4, 8.6, 5.6], [5.9, 8.8, 5.8], [6.9, 9.6, 6.6], [7, 8, 7.4], [7.1, 7.8, 7.8], [11, 7, 10]], 23, 9.4, -1.8, -1, withJaw)

  // The tongue lies behind the lower teeth.
  const [LONG, WIDE] = [18, 14]
  const tongue: number[][] = []
  for (let i = 0; i <= LONG; i++) {
    const s = i / LONG
    const w = 19 * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, s * 2.4)) ** 2)) * mix(0.92, 1.05, s)
    tongue.push(Array.from({ length: WIDE + 1 }, (_, k) => {
      const u = (k / WIDE) * 2 - 1
      const hump = Math.sqrt(Math.max(0, 1 - u * u))
      const y = -6.5 + 4.5 * Math.sin(Math.min(1, s * 1.3) * Math.PI * 0.62) * hump - 1.1 * bell(u, 0.12) * smooth(0.05, 0.3, s) - 4 * (1 - hump)
      const p: Vec = [cx + u * w * mm, lips[1] + (y - 2 * (1 - smooth(0, 0.12, s))) * mm, lips[2] - (14.5 + s * 38) * mm]
      const far_ = 1 - 0.75 * smooth(0.15, 1, s)
      return put(p, [0.42 * far_, 0.12 * far_, 0.115 * far_], withJaw(p))
    }))
  }
  for (let i = 1; i <= LONG; i++) for (let k = 1; k <= WIDE; k++) quad(tongue[i - 1]![k - 1]!, tongue[i - 1]![k]!, tongue[i]![k]!, tongue[i]![k - 1]!)
  return part
}

/** How a surface is turned at each point. */
function normalsOf(place: ArrayLike<number>, faces: ArrayLike<number>): Float32Array<ArrayBuffer> {
  const all = new Float32Array(place.length)
  const point = (i: number): Vec => [place[i * 3]!, place[i * 3 + 1]!, place[i * 3 + 2]!]
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [faces[f]!, faces[f + 1]!, faces[f + 2]!]
    const n = cross(minus(point(b), point(a)), minus(point(c), point(a)))
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) all[i * 3 + k]! += n[k]!
  }
  for (let i = 0; i < all.length; i += 3) { const long = Math.hypot(all[i]!, all[i + 1]!, all[i + 2]!) || 1; for (let k = 0; k < 3; k++) all[i + k]! /= long }
  return all
}
const moved = (place: ArrayLike<number>, by: ArrayLike<number>): Float32Array<ArrayBuffer> => Float32Array.from(place, (n, i) => n + by[i]!)

export function openMouth(document: Document, points: MouthPoints): Cut {
  const mm = 0.001 / points.metres_per_unit
  const [node] = document.getRoot().listNodes().filter((it) => it.getMesh())
  const prim = node?.getMesh()?.listPrimitives()[0]
  if (!node || !prim) throw new Error('there is no mesh in the file')
  const [buffer] = document.getRoot().listBuffers()
  const read = (it: Accessor) => it.getArray()!
  const place = read(prim.getAttribute('POSITION')!)
  const index = Uint32Array.from(read(prim.getIndices()!))
  const { of, at } = weld(place)
  const cut = cutLips(at, index.map((i) => of[i]!), points.lips_corner_to_corner, mm)
  const targets = targetsOf(cut, points, mm)

  // The points of the lower lip need corners of their own.
  const corners = new Map<string, number>()
  const source = [...Array(of.length).keys()]
  const owner = [...of]
  index.forEach((corner, i) => {
    const now = cut.faces[i]!
    if (now === of[corner]) return
    const key = `${corner} ${now}`
    if (!corners.has(key)) { corners.set(key, source.length); source.push(corner); owner.push(now) }
    index[i] = corners.get(key)!
  })
  for (const name of prim.listSemantics()) {
    const old = prim.getAttribute(name)!
    const [size, from] = [old.getElementSize(), read(old)]
    const more = new (from.constructor as Float32ArrayConstructor)(source.length * size)
    source.forEach((corner, i) => { for (let k = 0; k < size; k++) more[i * size + k] = from[corner * size + k]! })
    prim.setAttribute(name, old.clone().setArray(more as Float32Array<ArrayBuffer>))
  }
  prim.setIndices(prim.getIndices()!.clone().setArray(index))
  const flat = Float32Array.from(cut.at.flat())
  const rest = normalsOf(flat, cut.faces)
  for (const name of TARGETS) {
    const turned = normalsOf(moved(flat, targets[name]), cut.faces)
    const [by, turn] = [new Float32Array(source.length * 3), new Float32Array(source.length * 3)]
    owner.forEach((p, i) => { for (let k = 0; k < 3; k++) { by[i * 3 + k] = targets[name][p * 3 + k]!; const d = turned[p * 3 + k]! - rest[p * 3 + k]!; turn[i * 3 + k] = Math.abs(d) < 1e-3 ? 0 : d } })
    prim.addTarget(targetFrom(document, name, by, turn, buffer!))
  }
  const names = { targetNames: [...TARGETS] }
  node.getMesh()!.setExtras({ ...node.getMesh()!.getExtras(), ...names }).setWeights(TARGETS.map(() => 0))

  const inside = insideOf(cut, targets, points, mm)
  const accessor = (type: 'VEC3' | 'SCALAR', array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>): Accessor => document.createAccessor().setType(type).setArray(array as Float32Array<ArrayBuffer>).setBuffer(buffer!)
  const [spot, normal] = [Float32Array.from(inside.place), normalsOf(inside.place, inside.faces)]
  const mouth = document.createPrimitive().setIndices(accessor('SCALAR', Uint32Array.from(inside.faces)))
    .setAttribute('POSITION', accessor('VEC3', spot)).setAttribute('NORMAL', accessor('VEC3', normal)).setAttribute('COLOR_0', accessor('VEC3', Float32Array.from(inside.color)))
    .setMaterial(document.createMaterial('mouth').setRoughnessFactor(0.42).setMetallicFactor(0).setDoubleSided(true))
  for (const name of TARGETS) {
    const by = Float32Array.from(inside.moves[name])
    const turned = normalsOf(moved(spot, by), inside.faces)
    mouth.addTarget(targetFrom(document, name, by, Float32Array.from(turned, (n, i) => n - normal[i]!), buffer!))
  }
  const mesh = document.createMesh('mouth').addPrimitive(mouth).setExtras(names).setWeights(TARGETS.map(() => 0))
  node.addChild(document.createNode('mouth').setMesh(mesh))
  return cut
}
/**
 * A picture of the relief is often broken where the lips touched: it says that the skin looks inward there, and the open mouth shows
 * a grey patch. Around the lips such places become even. `wide`: how far from the line, in millimeters. Says how many texels it was.
 */
export async function calmRelief(document: Document, cut: Cut, mm: number, wide = 10): Promise<number> {
  const prim = document.getRoot().listNodes().find((it) => it.getMesh() && it.getMesh()!.getName() !== 'mouth')!.getMesh()!.listPrimitives()[0]!
  const picture = prim.getMaterial()?.getNormalTexture()
  const uv = prim.getAttribute('TEXCOORD_0')?.getArray()
  if (!picture?.getImage() || !uv) return 0
  const index = prim.getIndices()!.getArray()!
  const near = ways(neighbours(cut.faces, cut.at), [...cut.upper, ...cut.lower], wide * mm).far
  const { data, info } = await sharp(picture.getImage()!).raw().toBuffer({ resolveWithObject: true })
  const { width: W, height: H, channels: C } = info
  // How much each texel has to become even: 255 is all of it.
  const mask = new Map<number, number>()
  const SOFT = 3
  for (let f = 0; f < index.length; f += 3) {
    if (![0, 1, 2].every((k) => near[cut.faces[f + k]!]! < wide * mm)) continue
    const [a, b, c] = [0, 1, 2].map((k) => [uv[index[f + k]! * 2]! * W, uv[index[f + k]! * 2 + 1]! * H] as const) as [readonly [number, number], readonly [number, number], readonly [number, number]]
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (area === 0) continue
    const edge = (p: readonly [number, number], q: readonly [number, number], x: number, y: number) => ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / area
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])) - 1); y <= Math.min(H - 1, Math.max(a[1], b[1], c[1]) + 1); y++)
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - 1); x <= Math.min(W - 1, Math.max(a[0], b[0], c[0]) + 1); x++) {
        // A little over the edge too, because the neighbours are mixed in when the picture is drawn.
        const over = -1.5 * Math.max(far([...a, 0], [...b, 0]), far([...b, 0], [...c, 0]), far([...c, 0], [...a, 0])) / Math.abs(area)
        if (Math.min(edge(a, b, x + 0.5, y + 0.5), edge(b, c, x + 0.5, y + 0.5), edge(c, a, x + 0.5, y + 0.5)) < over) continue
        const up = data[(y * W + x) * C + 2]! / 127.5 - 1
        if (up > 0.55) continue
        for (let j = -SOFT; j <= SOFT; j++) for (let i = -SOFT; i <= SOFT; i++) {
          const [u, v] = [x + i, y + j]
          if (u < 0 || v < 0 || u >= W || v >= H) continue
          const much = 1 - smooth(1, SOFT + 1, Math.hypot(i, j))
          if (much > (mask.get(v * W + u) ?? 0)) mask.set(v * W + u, much)
        }
      }
  }
  if (mask.size === 0) return 0
  for (const [at, much] of mask) for (let k = 0; k < 3; k++) data[at * C + k] = Math.round(mix(data[at * C + k]!, k === 2 ? 255 : 128, much))
  const type = picture.getMimeType()
  const next = sharp(data, { raw: { width: W, height: H, channels: C } })
  picture.setImage(new Uint8Array(await (type === 'image/webp' ? next.webp({ quality: 92, alphaQuality: 100 }) : type === 'image/jpeg' ? next.jpeg({ quality: 94 }) : next.png()).toBuffer()))
  return mask.size
}

const targetFrom = (document: Document, name: string, by: Float32Array<ArrayBuffer>, turn: Float32Array<ArrayBuffer>, buffer: Parameters<Accessor['setBuffer']>[0]) => {
  const accessor = (array: Float32Array<ArrayBuffer>) => document.createAccessor().setType('VEC3').setArray(array).setBuffer(buffer).setSparse(true)
  return document.createPrimitiveTarget(name).setAttribute('POSITION', accessor(by)).setAttribute('NORMAL', accessor(turn))
}

if (import.meta.main) {
  const [from, points, to] = process.argv.slice(2)
  if (!from || !points || !to) throw new Error('node tools/open-mouth.ts <in.glb> <points.json> <out.glb>')
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const document = await io.read(from)
  const known = JSON.parse(readFileSync(points, 'utf8')) as MouthPoints
  const cut = openMouth(document, known)
  const even = await calmRelief(document, cut, 0.001 / known.metres_per_unit)
  await io.write(to, document)
  console.log(`${to}: cut along ${cut.upper.length} points, ${even} texels of the relief made even`)
}
