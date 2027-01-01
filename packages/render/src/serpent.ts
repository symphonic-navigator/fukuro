// Bodies without legs: a snake lies along the way its head has gone, so every part of it follows the one before.
// It streams out of its coil when it sets off, and winds itself up again where it stops.
import { type Bone, Group, MathUtils, Matrix4, Mesh, Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three/webgpu'
import { LASTING, type Figure, type PoseName } from './catalog.ts'

/** One point of the way. `n`: to its side. `a`: how much of the wave there is. `s`: how far along the way it is. */
interface Point { x: number; y: number; z: number; nx: number; nz: number; a: number; s: number }
export interface Spot { x: number; y: number; z: number }
/** Where the figure stands now and what it is asked to do. */
export interface Going {
  x: number; z: number
  /** The ground there. */
  y: number
  /** Where it looks, as the stage counts it: 0 is +z. */
  yaw: number
  moves: boolean
  /** Since the last picture. */
  seconds: number
  /** How far it has gone if its place does not say so: it slithers on the spot, as in a workshop. */
  stride?: number
  /** Strikes or flinches: the neck comes up at once, whatever the rest of it is doing. */
  strikes?: boolean
  /** How far the head goes forward, in lengths of the neck, and how far down. */
  reach?: number
  /** How far the head lies on the ground, 0 to 1. */
  lies?: number
  /** To the side, and up. */
  sway?: readonly [number, number]
}
/** Farther than this between two pictures is no step. In units. */
const JUMP = 2.5
const clamp = MathUtils.clamp
const smooth = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k) }

/** The line a snake lies on. Everything in units of the picture and in the place of the world, without any picture of its own. */
export class Serpent {
  readonly length: number
  /** The raised part while it is coiled. */
  readonly neck: number
  #way: Point[] = []
  /** What is left of the way into the coil. */
  #plan: Point[] = []
  #mode: 'rest' | 'goes' | 'winds' = 'rest'
  /** How far the body has gone beyond the end of the way, into the neck. */
  #flow = 0
  #up = 1
  /** The head is that far from where it should be, and makes up for it on the way. */
  #off: [number, number] = [0, 0]
  #side = 1
  #now: Going | null = null

  constructor(length: number) {
    this.length = length
    this.neck = length * 0.21
  }
  /** All of it is where it belongs as long as nobody asks for something else. */
  get settled(): boolean { return this.#mode === 'rest' && this.#up === 1 }
  /** 1: the neck stands up, 0: it lies on the way. */
  get up(): number { return this.#up }
  get #end(): Point { return this.#way.at(-1)! }
  /** Where the head is when it lies on the ground. */
  #front({ x, z, yaw }: Going): [number, number] { const far = this.length * 0.1; return [x + Math.sin(yaw) * far, z + Math.cos(yaw) * far] }

  go(now: Going): void {
    const before = this.#now
    this.#now = now
    const [dx, dz] = before ? [now.x - before.x, now.z - before.z] : [0, 0]
    if (!before || Math.hypot(dx, dz) > JUMP) return now.moves ? this.#stretch(now) : this.#coil(now)
    if (now.moves) return this.#onward(now, before)
    if (this.#mode === 'goes') {
      this.#mode = 'winds'
      this.#plan = this.#inward(now)
    } else if (this.#mode === 'rest') this.#carry(before, now)
    else for (const it of [...this.#way, ...this.#plan]) { it.x += dx; it.z += dz }
    this.#wind(now)
  }
  /** A straight line behind it: nobody knows where it came from. */
  #stretch(now: Going): void {
    const [x, z] = this.#front(now)
    const [fx, fz, from] = [Math.sin(now.yaw), Math.cos(now.yaw), now.stride ?? 0]
    this.#way = [this.length * 1.1, 0].map((far) => ({ x: x - fx * far, y: now.y, z: z - fz * far, nx: fz, nz: -fx, a: 1, s: from - far }))
    ;[this.#mode, this.#up, this.#flow, this.#off, this.#plan] = ['goes', 0, 0, [0, 0], []]
  }
  /** Lies in its coil at once. */
  #coil(now: Going): void {
    this.#stretch(now)
    this.#plan = this.#inward(now)
    this.#mode = 'winds'
    this.#along(Infinity)
    this.#settle(now)
  }
  /** Turns and moves as one piece. */
  #carry(before: Going, now: Going): void {
    const turn = now.yaw - before.yaw
    if (turn === 0 && now.x === before.x && now.z === before.z && now.y === before.y) return
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    for (const it of this.#way) {
      const [x, z, nx, nz] = [it.x - before.x, it.z - before.z, it.nx, it.nz]
      Object.assign(it, { x: now.x + x * c + z * s, z: now.z + z * c - x * s, y: it.y + now.y - before.y, nx: nx * c + nz * s, nz: nz * c - nx * s })
    }
  }
  #onward(now: Going, before: Going): void {
    if (this.#mode !== 'goes') {
      // Whoever was still winding up goes on from where the head is.
      const [x, z] = this.#front(before)
      this.#off = [this.#end.x - x, this.#end.z - z]
      ;[this.#mode, this.#plan] = ['goes', []]
    }
    let end = this.#end
    const gone = Math.hypot(now.x - before.x, now.z - before.z)
    if (gone < 1e-5 && now.stride) {
      const [sx, sz] = [Math.sin(now.yaw) * now.stride, Math.cos(now.yaw) * now.stride]
      for (const it of this.#way) { it.x -= sx; it.z -= sz }
    }
    const left = Math.exp(-(gone || now.stride || 0) / (this.length * 0.12))
    this.#off = [this.#off[0] * left, this.#off[1] * left]
    const [x, z] = this.#front(now).map((it, i) => it + this.#off[i]!) as [number, number]
    const [wx, wz] = [x - end.x, z - end.z]
    const far = Math.hypot(wx, wz)
    if (far < 1e-6) return
    const { length } = this
    this.#up = Math.max(0, this.#up - far / (length * 0.14))
    this.#flow *= Math.exp(-far / (length * 0.1))
    // Points that lie close together become one, or a slow snake would have thousands.
    const last = this.#way.at(-2)
    if (last && end.s - last.s < length * 0.008 && end.a > 0) { this.#way.pop(); end = last }
    const [ax, az] = [x - end.x, z - end.z]
    const long = Math.hypot(ax, az) || 1e-6
    this.#way.push({ x, y: now.y, z, nx: az / long, nz: -ax / long, a: Math.min(1, end.a + long / (length * 0.16)), s: end.s + long })
    while (this.#way.length > 2 && this.#way[1]!.s < this.#end.s - length * 1.15) this.#way.shift()
  }
  /** From where the head is, around in a bend and then inward. */
  #inward({ x, z, y, yaw }: Going): Point[] {
    const { length } = this
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)]
    const end = this.#end
    // It bends to the side it is on already. In the middle it takes turns, so that two snakes do not look like one.
    const aside = (end.x - x) * fz - (end.z - z) * fx
    this.#side = Math.abs(aside) > length * 0.02 ? Math.sign(aside) : -this.#side
    const at = (angle: number, r: number): [number, number] => [x + (fx * Math.cos(angle) + fz * this.#side * Math.sin(angle)) * r, z + (fz * Math.cos(angle) - fx * this.#side * Math.sin(angle)) * r]
    const [outer, inner, first] = [length * 0.142, length * 0.05, 1.25]
    const turns = (length - this.neck) / ((outer + inner) / 2)
    const points: [number, number, number][] = []
    const to = at(first, outer)
    const [next, tangent] = [at(first + 0.05, outer), length * 0.2]
    const last = this.#way.at(-2) ?? end
    const ways = [[end.x - last.x, end.z - last.z], [next[0] - to[0], next[1] - to[1]]].map(([a, b]) => { const long = Math.hypot(a!, b!) || 1; return [(a! / long) * tangent, (b! / long) * tangent] as const })
    for (let i = 1; i < 10; i++) {
      const t = i / 10
      const h = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2] as const
      points.push([h[0] * end.x + h[1] * ways[0]![0] + h[2] * to[0] + h[3] * ways[1]![0], h[0] * end.z + h[1] * ways[0]![1] + h[2] * to[1] + h[3] * ways[1]![1], 0])
    }
    const COUNT = 52
    for (let i = 0; i <= COUNT; i++) {
      const u = i / COUNT
      // Evenly along the line, not along the angle: the inner turns are shorter.
      const r = Math.sqrt(outer ** 2 + (inner ** 2 - outer ** 2) * u)
      points.push([...at(first + (turns * (outer - r)) / (outer - inner), r), smooth((u - 0.72) / 0.28) * length * 0.028])
    }
    return this.#measured(points, y, end)
  }
  #measured(points: [number, number, number][], y: number, from: Point): Point[] {
    let old = from
    return points.map(([x, z, high]) => {
      const [wx, wz] = [x - old.x, z - old.z]
      const long = Math.hypot(wx, wz) || 1e-6
      old = { x, y: y + high, z, nx: wz / long, nz: -wx / long, a: Math.max(0, old.a - long / (this.length * 0.14)), s: old.s + long }
      return old
    })
  }
  /** Goes a piece of the way into the coil. Gives back what was left over. */
  #along(far: number): number {
    while (this.#plan.length > 0) {
      const [end, next] = [this.#end, this.#plan[0]!]
      const need = next.s - end.s
      if (need <= far) { this.#way.push(next); this.#plan.shift(); far -= need; continue }
      const t = far / need
      const mid = Object.fromEntries((Object.keys(next) as (keyof Point)[]).map((key) => [key, end[key] + (next[key] - end[key]) * t])) as unknown as Point
      this.#way.push(mid)
      return 0
    }
    return far
  }
  #wind(now: Going): void {
    const { length, neck } = this
    const quick = now.strikes ? 2 : 1
    if (now.strikes) this.#up = Math.min(1, this.#up + now.seconds / 0.12)
    if (this.#mode === 'rest') { this.#up = Math.min(1, this.#up + now.seconds / 0.25); return }
    const left = this.#along(now.seconds * length * 1.25 * quick)
    const still = this.#plan.length > 0 ? this.#plan.at(-1)!.s - this.#end.s : 0
    if (!now.strikes) {
      const wanted = smooth(1 - still / (length * 0.25))
      this.#up = wanted > this.#up ? Math.min(wanted, this.#up + now.seconds / 0.2) : Math.max(wanted, this.#up - now.seconds / 0.35)
    }
    if (still > 0) return
    this.#flow = Math.min(neck, this.#flow + left)
    if (this.#flow >= neck) this.#settle(now, this.#up)
  }
  /** In its coil. The way out of it lies ready under the neck, for when it goes on. */
  #settle(now: Going, up = 1): void {
    const end = this.#end
    const [x, z] = this.#front(now)
    const last = this.#way.at(-2)!
    const long = Math.hypot(end.x - last.x, end.z - last.z) || 1
    const [bend, high] = [this.length * 0.09, end.y - now.y]
    const [tx, tz, fx, fz] = [((end.x - last.x) / long) * bend, ((end.z - last.z) / long) * bend, Math.sin(now.yaw) * bend, Math.cos(now.yaw) * bend]
    const out = Array.from({ length: 10 }, (_, i): [number, number, number] => {
      const t = (i + 1) / 10
      const h = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2] as const
      // Over its own outer turn, and down again.
      return [h[0] * end.x + h[1] * tx + h[2] * x + h[3] * fx, h[0] * end.z + h[1] * tz + h[2] * z + h[3] * fz, high * (1 - t) + Math.sin(t * Math.PI) * this.length * 0.03]
    })
    const way = this.#measured(out, now.y, end)
    this.#flow = this.neck - (way.at(-1)!.s - end.s)
    this.#way.push(...way)
    ;[this.#mode, this.#plan, this.#up] = ['rest', [], up]
  }
  #at(s: number, from: number, behind: number): [Spot, number] {
    const way = this.#way
    let i = from
    while (i > 0 && way[i - 1]!.s > s) i--
    const [b, a] = [way[i]!, way[Math.max(0, i - 1)]!]
    const t = b.s > a.s ? (s - a.s) / (b.s - a.s) : 1
    const mix = (key: keyof Point) => a[key] + (b[key] - a[key]) * (key === 'x' || key === 'z' ? t : clamp(t, 0, 1))
    const { length } = this
    // The head hardly swings, or it would look at everything but its way.
    const wide = length * 0.056 * mix('a') * Math.min(1, 0.25 + behind / (length * 0.18)) * Math.sin((s * Math.PI * 2) / (length * 0.37))
    return [{ x: mix('x') + mix('nx') * wide, y: mix('y'), z: mix('z') + mix('nz') * wide }, i]
  }
  /** Where the parts of the body lie that are so far behind the nose, from front to back. */
  spots(distances: readonly number[]): Spot[] {
    const now = this.#now!
    const { length } = this
    const reach = now.reach ?? 0
    const neck = this.neck * (1 + 0.5 * Math.max(0, reach))
    const [found, step, end] = [[] as Spot[], length / 90, this.#end.s]
    let [s, gone, index] = [end + this.#flow, 0, this.#way.length - 1]
    let here: Spot
    ;[here, index] = this.#at(Math.min(s, end), index, 0)
    // The neck begins at this spot, and goes that way from there.
    let base: { at: Spot; way: Spot } | null = null
    while (found.length < distances.length) {
      if (distances[found.length]! <= gone) { found.push(here); continue }
      s -= step
      let next: Spot
      ;[next, index] = this.#at(Math.min(s, end), index, gone)
      const far = Math.max(1e-6, s > end ? step : Math.hypot(next.x - here.x, next.y - here.y, next.z - here.z))
      const mix = (d: number): Spot => { const t = (d - gone) / far; return { x: here.x + (next.x - here.x) * t, y: here.y + (next.y - here.y) * t, z: here.z + (next.z - here.z) * t } }
      if (!base && gone + far >= neck) base = { at: mix(neck), way: { x: (here.x - next.x) / far, y: (here.y - next.y) / far, z: (here.z - next.z) / far } }
      while (found.length < distances.length && distances[found.length]! <= gone + far) found.push(mix(distances[found.length]!))
      gone += far
      here = next
    }
    const up = this.#up * (1 - smooth(now.lies ?? 0))
    if (up <= 0 || !base) return found
    const [fx, fz, [sway, more]] = [Math.sin(now.yaw), Math.cos(now.yaw), now.sway ?? [0, 0]]
    const ahead = length * (0.05 + 0.29 * Math.max(0, reach) + 0.07 * Math.min(0, reach))
    const head = { x: now.x + fx * ahead + fz * sway, y: now.y + length * (0.178 - 0.055 * Math.max(0, reach) + 0.02 * Math.min(0, reach)) + more, z: now.z + fz * ahead - fx * sway }
    const [rise, out] = [length * 0.2, length * 0.2]
    const pull = 1 - 0.6 * Math.max(0, reach)
    const from = { x: base.way.x * rise * 0.45 - fx * rise * 0.5 * pull, y: rise * 1.1 * pull, z: base.way.z * rise * 0.45 - fz * rise * 0.5 * pull }
    const to = { x: fx * out, y: -0.1 * out, z: fz * out }
    return found.map((it, i) => {
      if (distances[i]! >= neck) return it
      const t = 1 - distances[i]! / neck
      const h = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2] as const
      const on = (key: 'x' | 'y' | 'z') => it[key] + (h[0] * base.at[key] + h[1] * from[key] + h[2] * head[key] + h[3] * to[key] - it[key]) * smooth(up)
      return { x: on('x'), y: on('y'), z: on('z') }
    })
  }
}

/** Names of the bones of a body without legs: `Spine0`, `Spine1` and so on behind the head, each where it begins. */
const SPINE = /^Spine(\d+)$/
export interface SerpentInfo {
  /** How long it is from the nose to the tip of the tail, in units. */
  length: number
  seconds?: Figure['seconds']
}
/** When the head strikes, and how far: back first, then forward. */
const STRIKE: readonly (readonly [number, number])[] = [[0, 0], [0.32, -0.6], [0.5, 1], [0.64, 0.9], [1, 0]]
const GAPES: readonly (readonly [number, number])[] = [[0, 0], [0.36, 1], [0.58, 0.8], [0.9, 0], [1, 0]]
const FLINCH: readonly (readonly [number, number])[] = [[0, 0], [0.3, 1], [1, 0]]
const along = (keys: readonly (readonly [number, number])[], t: number) => {
  for (let i = 1; i < keys.length; i++) if (t <= keys[i]![0]) return keys[i - 1]![1] + (keys[i]![1] - keys[i - 1]![1]) * smooth((t - keys[i - 1]![0]) / (keys[i]![0] - keys[i - 1]![0]))
  return keys.at(-1)![1]
}
/** How far a jaw opens, in radians. */
const GAPE = 0.95
/** A figure from a body that lies straight, nose toward +z and its back up, as it comes from a file or from code. It needs the bones `Spine0` to `SpineN` and `Head`,
 *  none of them turned; `Jaw` opens when it bites and `Tongue` flicks. The body belongs to this figure alone. */
export function serpentFigure(body: Object3D, { length, seconds }: SerpentInfo): Figure {
  body.updateMatrixWorld(true)
  const spine: { bone: Object3D; d: number }[] = []
  const [named, place] = [new Map<string, Object3D>(), new Vector3()]
  let [nose, tail] = [-Infinity, Infinity]
  const points: Vector3[] = []
  body.traverse((child) => {
    if (SPINE.test(child.name) || child.name === 'Head') spine.push({ bone: child, d: place.setFromMatrixPosition(child.matrixWorld).z })
    named.set(child.name, child)
    if (!(child instanceof Mesh)) return
    const at = child.geometry.getAttribute('position')
    for (let i = 0; i < at.count; i++) points.push(new Vector3().fromBufferAttribute(at, i).applyMatrix4(child.matrixWorld))
  })
  const head = named.get('Head')
  if (!head || spine.length < 3) throw new Error('a body without legs needs the bones "Head" and "Spine0", "Spine1" and so on')
  for (const { z } of points) { nose = Math.max(nose, z); tail = Math.min(tail, z) }
  const size = length / (nose - tail)
  for (const it of spine) it.d = (nose - it.d) * size
  spine.sort((a, b) => a.d - b.d)
  /** How far the belly is below the line, at each bone. */
  const belly = spine.map(({ d }) => { const near = points.filter(({ z }) => Math.abs((nose - z) * size - d) < length * 0.02); return -Math.min(0, ...near.map(({ y }) => y)) * size })
  const thick = Math.max(...belly)
  const distances = spine.map(({ d }) => d)
  const headAt = spine.findIndex(({ bone }) => bone === head)

  const object = new Group()
  object.add(body)
  const bones = spine.map(({ bone }) => bone as Bone)
  // All of them hang on the figure itself, so that each can be put where it belongs.
  for (const bone of bones) { object.attach(bone); bone.scale.setScalar(size) }
  const [jaw, tongue] = [named.get('Jaw'), named.get('Tongue')]
  const [jawRest, tongueRest] = [jaw?.quaternion.clone(), tongue?.scale.clone()]
  body.traverse((child) => { if (child instanceof SkinnedMesh) child.frustumCulled = false })

  const serpent = new Serpent(length)
  const [world, back, turned, spin] = [new Matrix4(), new Matrix4(), new Quaternion(), new Quaternion()]
  const [forward, upward, aside, old, basis] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Matrix4()]
  const spots = bones.map(() => new Vector3())
  let [last, before, dead]: [PoseName | null, number, number] = [null, 0, 0]

  const climbs = spine.map(() => 0)
  /** What lies nearer to the head goes over what lies farther from it, wherever the body crosses itself. */
  const climb = () => {
    for (let i = spots.length - 1; i >= 0; i--) {
      climbs[i] = 0
      const at = spots[i]!
      for (let j = spots.length - 1; distances[j]! - distances[i]! > thick * 5; j--) {
        const other = spots[j]!
        const both = belly[i]! + belly[j]!
        const near = 1 - Math.hypot(at.x - other.x, at.z - other.z) / (both * 1.7)
        if (near > 0) climbs[i] = Math.max(climbs[i]!, (other.y + both * 0.95 - at.y) * Math.min(1, smooth(near) * 1.6))
      }
      at.y += climbs[i]!
    }
    // No steps between one bone and the next.
    for (let i = 1; i < spots.length - 1; i++) { const level = (climbs[i - 1]! + climbs[i + 1]!) / 2 - climbs[i]!; if (level > 0) spots[i]!.y += level * 0.8 }
  }
  const lay = (going: Going, look: number, rolls: number) => {
    const found = serpent.spots(distances)
    const stand = object.parent?.position.y ?? 0
    found.forEach((it, i) => {
      // On its stand it lies a little higher than beside it.
      const on = stand > 0 && stand < 0.1 ? stand * (1 - MathUtils.smoothstep(Math.hypot(it.x - going.x, it.z - going.z), 0.36, 0.5)) : 0
      spots[i]!.set(it.x, it.y + belly[i]! + on, it.z)
    })
    climb()
    // From the tail to the head, so that a neck that rises does not twist.
    upward.set(0, 1, 0)
    for (let i = bones.length - 1; i >= 0; i--) {
      forward.copy(spots[Math.max(0, i - 1)]!).sub(spots[Math.min(bones.length - 1, i + 1)]!).normalize()
      if (i < bones.length - 1) upward.applyQuaternion(spin.setFromUnitVectors(old, forward))
      old.copy(forward)
      // Wherever it lies flat, its back is up.
      upward.lerp(aside.set(0, 1, 0), 0.3 * (1 - Math.abs(forward.y)))
      upward.addScaledVector(forward, -upward.dot(forward)).normalize()
      aside.crossVectors(upward, forward)
      turned.setFromRotationMatrix(basis.makeBasis(aside, upward, forward))
      if (rolls > 0) turned.multiply(spin.setFromAxisAngle(aside.set(0, 0, 1), rolls * 2.7 * MathUtils.smoothstep(Math.sin((distances[i]! / length) * 8.5 + 0.6), -0.5, 0.5)))
      if (i === headAt) {
        // The head looks where the figure looks, more than where the neck points.
        const up = serpent.up * (1 - rolls)
        const yaw = Math.atan2(forward.x, forward.z)
        const far = MathUtils.euclideanModulo(going.yaw - yaw + Math.PI, Math.PI * 2) - Math.PI
        spin.setFromAxisAngle(aside.set(0, 1, 0), yaw + far * (rolls > 0 ? 0 : 0.5 + 0.5 * up) + look * up).multiply(new Quaternion().setFromAxisAngle(aside.set(1, 0, 0), (going.reach ?? 0) > 0 ? -0.25 * going.reach! : 0.06))
        turned.slerp(spin, 1 - rolls)
      }
      bones[i]!.position.copy(spots[i]!).applyMatrix4(back)
      bones[i]!.quaternion.copy(spin.setFromRotationMatrix(basis.extractRotation(back))).multiply(turned)
    }
  }
  return {
    object, height: length * 0.21, falls: 'limp', room: length * 1.2, ...(seconds ? { seconds } : {}),
    lie(much) { dead = much },
    stirs: () => !serpent.settled,
    pose(name, t) {
      object.updateWorldMatrix(true, false)
      world.copy(object.matrixWorld)
      back.copy(world).invert()
      const e = world.elements
      const moves = name === 'walk' || name === 'run' || name === 'sneak'
      const lasts = LASTING.has(name)
      // How much time has gone by is only known from one picture to the next of the same kind.
      const gone = name === last || (lasts && !moves && last !== null && LASTING.has(last) && !['walk', 'run', 'sneak'].includes(last)) ? t - before : lasts ? 0 : t
      const passed = clamp(gone, 0, lasts ? 0.5 : 1)
      const first = last === null
      ;[last, before] = [name, t]
      const strikes = !lasts && name !== 'hurt' && name !== 'dodge'
      const flinch = name === 'hurt' || name === 'dodge' ? along(FLINCH, t) : 0
      const calm = lasts && !moves
      const stand = object.parent?.position.y ?? 0
      const going: Going = {
        x: e[12]!, z: e[14]!, y: e[13]! - (stand > 0 && stand < 0.1 ? stand : 0), yaw: Math.atan2(e[8]!, e[10]!),
        moves, seconds: lasts ? passed : passed * (seconds?.[name] ?? 0.5), strikes: !lasts, lies: dead,
        reach: strikes ? along(STRIKE, t) : -flinch,
        sway: calm && dead === 0 ? [Math.sin(t * 1.1) * length * 0.012, Math.sin(t * 1.6) * length * 0.006] : [flinch * length * 0.05, -flinch * length * 0.05],
      }
      if (moves) going.stride = (first ? t : passed) / (seconds?.[name] ?? seconds?.walk ?? 0.16)
      serpent.go(going)
      const look = calm ? Math.sin(t * 0.6) * 0.3 : 0
      lay(going, look, dead)
      if (jaw) jaw.quaternion.copy(jawRest!).multiply(spin.setFromAxisAngle(aside.set(1, 0, 0), GAPE * Math.max(strikes ? along(GAPES, t) : 0, flinch * 0.4, dead * 0.3)))
      const flick = dead > 0 || !lasts ? 0 : Math.max(0, Math.sin(t * 2.3)) ** 6 * (0.7 + 0.3 * Math.sin(t * 31))
      if (tongue) { const out = Math.max(0.01, flick); tongue.scale.copy(tongueRest!).multiplyScalar(Math.min(1, out * 4)).setZ(tongueRest!.z * out) }
      object.updateMatrixWorld(true)
    },
  }
}
