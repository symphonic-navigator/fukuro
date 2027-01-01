// Stones, worked out from a few numbers: flat breaks that time has rounded, cracks, layers, moss on top, a wet foot.
// No graphics in here, only lists of numbers. Each place puts them into its own mesh and its own light.
import { clamp, layers, mix, noise, random, smooth } from './numbers.ts'

type Rgb = readonly [number, number, number]
type V = [number, number, number]
export interface StoneKind {
  /** Two tones of its surface, in linear light. */
  tones: readonly [Rgb, Rgb]
  /** How it breaks: `chunk` any which way, `slab` in flat plates, `column` with six sides, `block` squared by somebody. */
  breaks: 'chunk' | 'slab' | 'column' | 'block'
  /** How deep its bumps, its cracks and the steps between its layers go, as shares of its size. */
  bumps: number
  cracks: number
  layers: number
  /** How much it shines when it is dry, 0 to 1. */
  shine: number
}
/** What stones are made of. A game puts a kind of its own into `kind` instead of a name. */
export const STONE_KINDS = {
  granite: { tones: [[0.15, 0.148, 0.145], [0.24, 0.23, 0.215]], breaks: 'chunk', bumps: 0.05, cracks: 0.05, layers: 0, shine: 0.35 },
  limestone: { tones: [[0.2, 0.19, 0.165], [0.33, 0.31, 0.27]], breaks: 'chunk', bumps: 0.085, cracks: 0.04, layers: 0.012, shine: 0.25 },
  sandstone: { tones: [[0.22, 0.15, 0.09], [0.36, 0.27, 0.17]], breaks: 'chunk', bumps: 0.05, cracks: 0.02, layers: 0.05, shine: 0.15 },
  slate: { tones: [[0.06, 0.068, 0.08], [0.115, 0.122, 0.135]], breaks: 'slab', bumps: 0.03, cracks: 0.03, layers: 0.08, shine: 0.55 },
  basalt: { tones: [[0.032, 0.031, 0.036], [0.068, 0.064, 0.068]], breaks: 'column', bumps: 0.035, cracks: 0.05, layers: 0, shine: 0.45 },
  hewn: { tones: [[0.125, 0.115, 0.1], [0.2, 0.185, 0.165]], breaks: 'block', bumps: 0.04, cracks: 0.045, layers: 0, shine: 0.2 },
} as const satisfies Record<string, StoneKind>

export interface StoneLook {
  kind?: keyof typeof STONE_KINDS | StoneKind
  /** Another number, another stone. */
  seed: number
  /** From its middle to its outermost point, seen from above, in squares. It never reaches farther, so it also says what it blocks. */
  size: number
  /** How high it stands out of the ground, as a share of `size`. */
  tall?: number
  /** 0: broken off yesterday, with sharp edges. 1: a pebble that the sea has rolled for a thousand years. */
  wear?: number
  /** 0: none. 1: hardly any stone is left to see. It grows from the top down, and first in the hollows. */
  moss?: number
  mossy?: Rgb
  /** 0: dry. 0.3: its foot stands in the wet. 1: wet all over. */
  wet?: number
  /** Two tones instead of those of its kind. */
  tones?: readonly [Rgb, Rgb]
  /** How finely it is cut. It costs about 10 × detail² triangles. Without it, as fine as its size asks for. */
  detail?: number
  /** With its underside, and around its middle instead of standing on the ground: for stones that somebody turns over. */
  whole?: boolean
}
export interface StoneMesh {
  /** The ground is at a height of 0. */
  position: Float32Array
  normal: Float32Array
  /** In squares. It jumps along a few edges. */
  uv: Float32Array
  /** Linear light, with the dark of the cracks and the pale of the edges in it. */
  color: Float32Array
  /** 0 dull, 1 polished or wet. */
  shine: Float32Array
  /** How much moss there is, 0 to 1. */
  moss: Float32Array
  index: number[]
}
export const stoneDetail = (size: number): number => (size < 0.13 ? 2 : size < 0.24 ? 3 : Math.min(18, Math.round(5 + size * 11)))

/** It goes this far into the ground at most, in squares: enough for a slope, and not through a bridge. */
const ROOT = 0.3
/** To the right, up and outward, for each side of a cube. The last one looks down. */
const SIDES: readonly (readonly [V, V, V])[] = [[[0, 0, -1], [0, 1, 0], [1, 0, 0]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[1, 0, 0], [0, 0, 1], [0, -1, 0]]]
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
const unit = (v: V): V => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }

/** The planes along which it has broken: a direction, and how far from the middle. */
function breaksOf(kind: StoneKind, next: () => number): { planes: readonly (readonly [V, number])[]; grain: V } {
  const some = (much: number) => (next() - 0.5) * 2 * much
  const grain = unit([some(0.35), 1, some(0.35)])
  const around = (count: number, lean: number, near: number, far: number) => { const start = next() * 6.283; return Array.from({ length: count }, (_, i): [V, number] => { const a = start + ((i + some(0.22)) / count) * 6.283; return [unit([Math.cos(a), some(lean), Math.sin(a)]), near + next() * (far - near)] }) }
  const caps = (near: number, lean: number): [V, number][] => [1, -1].map((side) => [unit([grain[0] * side + some(lean), side, grain[2] * side + some(lean)]), near + next() * 0.1])
  if (kind.breaks === 'slab') return { grain, planes: [...caps(0.5, 0.08), ...around(6, 0.25, 0.72, 1)] }
  if (kind.breaks === 'column') return { grain, planes: [...caps(0.8, 0.12), ...around(6, 0.05, 0.74, 0.86)] }
  if (kind.breaks === 'block') {
    const turn = next() * 6.283
    const walls = [0, 1, 2, 3].map((i): [V, number] => [unit([Math.cos(turn + i * 1.571), some(0.07), Math.sin(turn + i * 1.571)]), (i % 2 ? 0.52 : 0.78) + some(0.05)])
    // One corner is gone.
    return { grain, planes: [...caps(0.58, 0.05), ...walls, [unit([some(1), 0.7, some(1)]), 0.72 + next() * 0.12]] }
  }
  // Spread evenly, or a stone would have a long nose where by chance no break is.
  const planes = Array.from({ length: 15 }, (_, i): [V, number] => {
    const [up, a] = [1 - ((i + 0.5) / 15) * 2, i * 2.39996 + some(0.4)]
    const r = Math.sqrt(1 - up * up)
    return [unit([Math.cos(a) * r + some(0.25), up + some(0.25), Math.sin(a) * r + some(0.25)]), 0.68 + next() * 0.3]
  })
  return { planes, grain }
}

export function stone(look: StoneLook): StoneMesh {
  const { size, tall = 0.8, wear = 0.4, moss = 0, mossy = [0.06, 0.085, 0.02], wet = 0, whole = false } = look
  const kind: StoneKind = typeof look.kind === 'object' ? look.kind : STONE_KINDS[look.kind ?? 'granite']
  const [low, high] = look.tones ?? kind.tones
  const n = Math.max(2, Math.round(look.detail ?? stoneDetail(size)))
  const next = random(Math.floor(look.seed * 7919) + 11)
  const { planes, grain } = breaksOf(kind, next)
  const [sx, sy, sz] = [next() * 90, next() * 90, next() * 90]
  const stretch = 0.72 + next() * 0.28
  const [blur, rough] = [mix(26, 4.5, wear ** 0.7), 1 - wear * 0.6]
  // Coarse stones show their shape only. Finer bumps would be chance from corner to corner.
  const fine = smooth(3, 9, n)

  /** How far it is to the surface in this direction. */
  const reach = (d: V): number => {
    let sum = 0
    for (const [to, far] of planes) { const c = dot(d, to); if (c > 0.02) sum += (c / far) ** blur }
    let r = sum ** (-1 / blur)
    const [x, y, z] = [d[0] * r + sx, d[1] * r + sy, d[2] * r + sz]
    r += kind.bumps * 1.6 * noise(x * 1.9, y * 1.9, z * 1.9) + kind.bumps * fine * rough * layers(x * 5, y * 5, z * 5, 3)
    if (fine > 0 && kind.cracks > 0) r -= kind.cracks * fine * rough * (1 - Math.min(1, Math.abs(noise(x * 1.5 + 7, y * 1.5, z * 1.5)) * 7)) ** 2
    if (fine > 0 && kind.layers > 0) {
      const at = (dot(d, grain) * r + 0.05 * noise(x * 2, y * 2, z * 2)) * 7
      const lot = noise(Math.floor(at) * 3.7 + sx, 1.5, sz)
      r += kind.layers * fine * (lot - 0.9 * (1 - smooth(0, 0.22, Math.min(at - Math.floor(at), Math.ceil(at) - at)))) * mix(1, 0.6, wear)
    }
    return Math.max(0.2, r)
  }

  // One corner for each place, and one more for each side that meets there, because their textures lie differently.
  const known = new Map<number, number>()
  const places: V[] = []
  const [corner, at2, index]: [number[], [number, number][], number[]] = [[], [], []]
  const sides = whole ? SIDES : SIDES.slice(0, 5)
  for (const [right, up, out] of sides) {
    const first = corner.length
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const [a, b] = [(2 * i) / n - 1, (2 * j) / n - 1]
      const cube = [0, 1, 2].map((k) => right[k]! * (2 * i - n) + up[k]! * (2 * j - n) + out[k]! * n)
      const key = (cube[0]! + n) * (4 * n * n + 4 * n + 1) + (cube[1]! + n) * (2 * n + 1) + cube[2]! + n
      let id = known.get(key)
      if (id === undefined) {
        // The tangent makes all squares on the ball nearly the same size.
        const [u, v] = [Math.tan((a * Math.PI) / 4), Math.tan((b * Math.PI) / 4)]
        const d = unit([0, 1, 2].map((k) => right[k]! * u + up[k]! * v + out[k]!) as V)
        const r = reach(d)
        known.set(key, (id = places.length))
        places.push([d[0] * r, d[1] * r, d[2] * r * stretch])
      }
      corner.push(id)
      if (i < n && j < n) {
        const k = first + j * (n + 1) + i
        // The shorter way across, so that no edge is sawn.
        if ((i + j) % 2) index.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
        else index.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1)
      }
    }
  }
  // As wide and as high as it was ordered.
  const wide = Math.max(...places.map((p) => Math.hypot(p[0], p[2])))
  const top = Math.max(...places.map((p) => p[1]))
  const middle = whole ? 0 : 0.15
  for (const p of places) { p[0] *= size / wide; p[2] *= size / wide; p[1] = tall * size * ((p[1] / top) * (1 - middle) + middle); if (!whole) p[1] = Math.max(-ROOT, p[1]) }
  const flat = places.map((p) => [...p])
  const turned = (next() * 2 - 1) * Math.PI
  const [co, si] = [Math.cos(turned), Math.sin(turned)]
  for (const p of places) [p[0], p[2]] = [p[0] * co - p[2] * si, p[0] * si + p[2] * co]

  const normals: V[] = places.map(() => [0, 0, 0])
  const around: V[] = places.map(() => [0, 0, 0])
  const count = new Float32Array(places.length)
  for (let i = 0; i < index.length; i += 3) {
    const ids = [corner[index[i]!]!, corner[index[i + 1]!]!, corner[index[i + 2]!]!] as const
    const [a, b, c] = [places[ids[0]]!, places[ids[1]]!, places[ids[2]]!]
    const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]] as [V, V]
    const face: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    for (let k = 0; k < 3; k++) {
      const [id, p, q] = [ids[k]!, places[ids[(k + 1) % 3]!]!, places[ids[(k + 2) % 3]!]!]
      for (let m = 0; m < 3; m++) { normals[id]![m]! += face[m]!; around[id]![m]! += p[m]! + q[m]! }
      count[id]! += 2
    }
  }
  const tone = 0.84 + next() * 0.32
  const [step, height] = [(size * 1.57) / n, tall * size]
  const painted = places.map((p, id) => {
    const normal = unit(normals[id]!)
    // More than 0 on an edge, less in a crack.
    const edge = clamp(dot(p.map((it, k) => it - around[id]![k]! / count[id]!), normal) / step, -0.5, 0.5) * 2 - 0.12
    const [x, y, z] = [p[0] / size + sx, p[1] / size + sy, p[2] / size + sz]
    const spots = layers(x * 2.3, y * 2.3, z * 2.3, 3)
    const share = clamp(0.5 + spots * 1.1 + (kind.layers > 0 ? 0.45 * noise(dot([x, y, z], grain) * 8, 3, sx) : 0), 0, 1)
    const light = tone * (1 + 0.16 * fine * noise(x * 11, y * 11, z * 11)) * (1 + (edge > 0 ? 0.75 * (1 - wear * 0.6) : 1.1) * edge * fine)
    const grown = moss > 0 ? smooth(0, 0.3, normal[1] * 0.75 + spots * 0.8 - Math.min(0, edge) * 0.5 - 1.15 + moss * 1.75) : 0
    const soaked = wet > 0 ? smooth(-0.14, 0.14, wet * 1.35 - 0.14 - p[1] / height + 0.16 * noise(x * 3, 5, z * 3)) : 0
    // Little light gets in where it meets the ground.
    const ground = whole ? 1 : mix(0.5, 1, smooth(-0.02, 0.34, p[1] / height))
    const dark = Math.max(0.25, light) * ground * mix(1, 0.52, soaked)
    const green = (0.8 + 0.5 * noise(x * 8, y * 8, z * 8)) * ground * mix(1, 0.7, soaked)
    return { normal, grown, color: [0, 1, 2].map((k) => mix(mix(low[k]!, high[k]!, share) * dark, mossy[k]! * green, grown)), shine: mix(mix(kind.shine, 0.95, soaked), 0.05 + 0.4 * soaked, grown) }
  })
  corner.forEach((id, i) => {
    const [right, up] = sides[Math.floor(i / (n + 1) ** 2)]!
    at2.push([dot(flat[id]!, right) + sx, dot(flat[id]!, up) + sy])
  })
  const list = (from: (id: number, i: number) => readonly number[]) => Float32Array.from(corner.flatMap((id, i) => [...from(id, i)]))
  return { position: list((id) => places[id]!), normal: list((id) => painted[id]!.normal), uv: list((_, i) => at2[i]!), color: list((id) => painted[id]!.color), shine: list((id) => [painted[id]!.shine]), moss: list((id) => [painted[id]!.grown]), index }
}
