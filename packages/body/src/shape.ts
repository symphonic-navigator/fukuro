// From sliders to a body: every point is mixed between the woman and the man, then pushed by the sliders. Clothes and hair go where the skin below them went.
import type { BodyFile, BodyInfo, GripPlace, Skin, Vec, WornInfo } from './file.ts'
import { rounded, seatOf } from './curves.ts'
import { FEATURES, featureOf } from './features.ts'
import { drawnOf, expressionOf, mimicOf, type Drawn, type Mimic } from './expression.ts'
import { agedBy, type Shape } from './form.ts'

const mix = (a: number, b: number, share: number) => a + (b - a) * share
const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
/** The neck, where the mix of the body goes over into that of the face. Meters above the ground, on the woman. */
const NECK = [1.42, 1.485] as const
/** The body in the file stands this high, in centimeters and in meters. */
const TALL = 170
const STANDS = 1.7
/** So far from the middle legs end and hanging arms begin, on the woman. */
const ARMS = [0.22, 0.3] as const
/** Meters in a unit of the world, a square of five feet. */
const SQUARE = 1.524
/** Clothes and hair do not follow these: ears reach through hair, not the other way round. */
const ALONE = new Set(['elfEars', 'earSize', 'earsOut'])

/** What the years do to a face and a body, as wishes for the sliders. The file adds what no slider can do, in its shape `age`. */
const AGED: Readonly<Record<string, number>> = { cheeks: -0.45, lips: -0.75, smile: -0.3, noseLength: 0.45, noseTip: -0.55, noseWidth: 0.25, earSize: 0.55, eyeSize: -0.32, browHeight: -0.35, muscle: -0.35, shoulders: -0.3, bust: -0.25, waist: 0.35 }

/** Bones that are in no file: twelve around the hips for coats and skirts, eight around the head for long hair. They hang from their parent. */
export const PETALS = 12
export const STRANDS = 8
export const LOOSE: readonly { name: string; parent: string; /** Which way it lies from the middle, in radians. 0 is the front. */ angle: number }[] = [
  ...Array.from({ length: PETALS }, (_, i) => ({ name: `Skirt${i}`, parent: 'Hips', angle: (i / PETALS) * Math.PI * 2 })),
  ...Array.from({ length: STRANDS }, (_, i) => ({ name: `Hair${i}`, parent: 'Head', angle: ((i + 0.5) / STRANDS) * Math.PI * 2 })),
]

/** Points and their normals. */
export interface Surface { place: Float32Array; normal: Float32Array }
export interface Body extends Surface {
  /** How far each point has moved from where it is on the woman, without ears. Clothes follow this. */
  moved: Float32Array
  /** The same with the expression of the face in it. Beards follow this; without an expression it is `moved` itself. */
  mimed: Float32Array
  /** What the expression draws on the skin. */
  drawn: Drawn
  /** 0 where a point is like the woman's, 1 where like the man's. */
  mixed: Float32Array
  /** How much larger its face is than in the file. What moves a face counts so much more on it. */
  face: number
  /** Where the bones are, by name. */
  joints: Record<string, Vec>
  /** From the ground to the top of the head, in meters of the file. */
  tall: number
  /** This much bigger than in the file, in units of the world. */
  scale: number
  /** Half the width of the hips, as in the file: hanging arms have to stay outside of it. */
  hips: number
  /** How old, from 0 to 1. */
  aged: number
  grip: GripPlace
}

/** Lids that hang a little over the eye, whatever the face does. An expression goes on from there. */
const HEAVY = 0.34
function heavier(drawn: Drawn, lids: number): Drawn {
  if (lids === 0) return drawn
  const [left, right] = typeof drawn.lids === 'number' ? [drawn.lids, drawn.lids] : drawn.lids
  const more = (held: number) => held + (1 - held) * lids * HEAVY
  return { ...drawn, lids: [more(left), more(right)] }
}
/** Smooth normals. Points and not corners, so that no seam of a picture shows. */
export function normalsOf(place: Float32Array, triangles: Uint16Array | Uint32Array): Float32Array {
  const normal = new Float32Array(place.length)
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [triangles[i]! * 3, triangles[i + 1]! * 3, triangles[i + 2]! * 3]
    const ux = place[b]! - place[a]!, uy = place[b + 1]! - place[a + 1]!, uz = place[b + 2]! - place[a + 2]!
    const vx = place[c]! - place[a]!, vy = place[c + 1]! - place[a + 1]!, vz = place[c + 2]! - place[a + 2]!
    // Large triangles count more: the cross product is as long as they are large.
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    normal[a]! += x; normal[a + 1]! += y; normal[a + 2]! += z
    normal[b]! += x; normal[b + 1]! += y; normal[b + 2]! += z
    normal[c]! += x; normal[c + 1]! += y; normal[c + 2]! += z
  }
  for (let i = 0; i < normal.length; i += 3) {
    const length = Math.hypot(normal[i]!, normal[i + 1]!, normal[i + 2]!) || 1
    normal[i]! /= length; normal[i + 1]! /= length; normal[i + 2]! /= length
  }
  return normal
}
/** The triangles as points, not corners. */
const byPoint = (file: BodyFile, info: Skin): Uint16Array => {
  const [point, corners] = [file.raw(info.point), file.raw(info.triangles)]
  return Uint16Array.from(corners, (corner) => point[corner]!)
}

/** Where the ears are, on the woman: from the side of the head outward, between the lobe and the top, behind the jaw. */
const EAR = { out: 0.066, y: [1.514, 1.614], z: [-0.056, 0.008] } as const
/** The points of both ears, each with its neighbours. */
function earsOf(place: Float32Array, triangles: Uint16Array): { points: number[]; beside: number[][] } {
  const near = new Map<number, Set<number>>()
  const isEar = (p: number) => Math.abs(place[p * 3]!) > EAR.out && Math.abs(place[p * 3]!) < 0.12 && place[p * 3 + 1]! > EAR.y[0] && place[p * 3 + 1]! < EAR.y[1] && place[p * 3 + 2]! > EAR.z[0] && place[p * 3 + 2]! < EAR.z[1]
  for (let i = 0; i < triangles.length; i += 3) for (let k = 0; k < 3; k++) {
    const [a, b, c] = [triangles[i + k]!, triangles[i + (k + 1) % 3]!, triangles[i + (k + 2) % 3]!]
    if (!isEar(a)) continue
    if (!near.has(a)) near.set(a, new Set())
    near.get(a)!.add(b).add(c)
  }
  return { points: [...near.keys()], beside: [...near.values()].map((it) => [...it]) }
}

/** A body file, ready to take any shape. */
export class BodyShaper {
  readonly file: BodyFile<BodyInfo>
  readonly #woman: Float32Array
  readonly #man: Float32Array
  /** `out`: how the points go when the slider is above the middle, if that is another way than below it. */
  readonly #shapes: { key: string; points: Uint16Array; woman: Float32Array; man: Float32Array; out?: { woman: Float32Array; man: Float32Array } }[]
  readonly #around: Uint16Array
  readonly #share: Uint16Array
  readonly #triangles: Uint16Array
  /** The points of both ears with their neighbours, found when somebody first has none. */
  #ears: { points: number[]; beside: number[][] } | null = null
  /** Each expression is counted once, when somebody first makes that face. */
  readonly #mimics = new Map<string, Mimic>()
  constructor(file: BodyFile<BodyInfo>) {
    const { info } = file
    this.file = file
    this.#woman = file.numbers(info.woman)
    this.#man = file.numbers(info.man)
    this.#shapes = Object.entries(info.shapes).map(([key, it]) => ({ key, points: file.raw(it.points), woman: file.numbers(it.woman), man: file.numbers(it.man) }))
    this.#around = file.raw(info.skeleton.around)
    this.#share = file.raw(info.skeleton.share)
    this.#triangles = byPoint(file, info)
    const normal = normalsOf(this.#woman, this.#triangles)
    const bust = this.#shapes.find((it) => it.key === 'bust')
    if (bust) bust.out = { woman: rounded({ points: bust.points, by: bust.woman }, normal).by, man: rounded({ points: bust.points, by: bust.man }, normal).by }
    if (!info.shapes['seat']) { const { points, by } = seatOf(this.#woman, normal); this.#shapes.push({ key: 'seat', points, woman: by, man: by }) }
    for (const [key, feature] of Object.entries(FEATURES)) if (!info.shapes[key]) { const { points, by } = featureOf(feature, this.#woman); this.#shapes.push({ key, points, woman: by, man: by }) }
  }
  /** Which sliders the file knows, besides those that every body has. */
  get keys(): string[] { return this.#shapes.map((it) => it.key) }
  /** The body with these sliders. `closed` are shapes that are no sliders, such as a fist, and how much of them. `expression` is the id of one of `EXPRESSIONS`; any other is calm. */
  shape(shape: Shape, closed: Readonly<Record<string, number>> = {}, expression?: string): Body {
    const [woman, man, { points: count, skeleton, grip }] = [this.#woman, this.#man, this.file.info]
    const [build, face, height] = [shape['build'] ?? 0, shape['faceBuild'] ?? 0, (shape['height'] ?? TALL) / 100]
    // A small body has a head that is large for it, and a tall one a small head.
    const head = (height / STANDS) ** -0.55 - 1
    const aged = agedBy(shape['age'] ?? 0)
    const mixed = new Float32Array(count)
    for (let i = 0; i < count; i++) mixed[i] = mix(build, face, smooth(NECK[0], NECK[1], woman[i * 3 + 1]!))
    const [push, ears] = [new Float32Array(count * 3), new Float32Array(count * 3)]
    for (const { key, points, out, ...plain } of this.#shapes) {
      const amount = closed[key] ?? (key === 'age' ? aged : (shape[key] ?? 0) + (AGED[key] ?? 0) * aged)
      if (amount === 0) continue
      const { woman: hers, man: his } = amount > 0 && out ? out : plain
      const to = ALONE.has(key) ? ears : push
      for (let j = 0; j < points.length; j++) {
        const [i, share] = [points[j]! * 3, mixed[points[j]!]!]
        for (let k = 0; k < 3; k++) to[i + k]! += amount * mix(hers[j * 3 + k]!, his[j * 3 + k]!, share)
      }
    }
    // Bones go along with the skin around them. The neck and the head keep their place in it: a double chin does not move the spine.
    const each = this.#around.length / skeleton.names.length
    const joints = skeleton.names.map((name, i): Vec => {
      const [hers, his] = [skeleton.woman[i]!, skeleton.man[i]!]
      const share = name === 'neck' ? (build + face) / 2 : name === 'Head' ? face : build
      const at: Vec = [mix(hers[0], his[0], share), mix(hers[1], his[1], share), mix(hers[2], his[2], share)]
      if (name === 'neck' || name === 'Head') return at
      let all = 0
      const by: Vec = [0, 0, 0]
      for (let j = i * each; j < (i + 1) * each; j++) {
        const [weight, point] = [this.#share[j]!, this.#around[j]! * 3]
        all += weight
        for (let k = 0; k < 3; k++) by[k]! += weight * push[point + k]!
      }
      return [at[0] + by[0] / all, at[1] + by[1] / all, at[2] + by[2] / all]
    })
    const named = Object.fromEntries(skeleton.names.map((name, i) => [name, joints[i]!]))
    const [neck, top] = [named['neck']!, named['Head']!]
    const [place, moved] = [new Float32Array(count * 3), new Float32Array(count * 3)]
    let hips = 0
    for (let i = 0; i < count; i++) {
      const grown = head * smooth(1.41, 1.49, woman[i * 3 + 1]!)
      for (let k = 0; k < 3; k++) {
        const at = i * 3 + k
        let it = mix(woman[at]!, man[at]!, mixed[i]!) + push[at]!
        it += (it - neck[k]!) * grown
        moved[at] = it - woman[at]!
        place[at] = it + ears[at]!
      }
      const [x, y] = [Math.abs(place[i * 3]!), place[i * 3 + 1]!]
      if (y > 0.82 && y < 1.02 && x < 0.3 && x > hips) hips = x
    }
    // Shorter legs: from the ankle to the hip everything comes closer together, and what is above comes down as a whole, arms too.
    const [ankle, hip] = [named['LeftFoot']![1], named['LeftUpLeg']![1]]
    const less = (1 - (shape['legs'] ?? 1)) * (hip - ankle)
    if (less !== 0) {
      const down = (y: number) => less * Math.min(1, Math.max(0, (y - ankle) / (hip - ankle)))
      for (let i = 0; i < count; i++) {
        const at = i * 3 + 1
        const by = mix(down(place[at]!), less, smooth(ARMS[0], ARMS[1], Math.abs(woman[i * 3]!)))
        moved[at]! -= by
        place[at]! -= by
      }
      for (const [name, at] of Object.entries(named)) at[1] -= /Hand|Arm|Shoulder/.test(name) ? less : down(at[1])
    }
    // The face comes last, on whatever the sliders made of it, and larger on a large head.
    const making = expressionOf(expression)
    const mimed = making ? Float32Array.from(moved) : moved
    if (making) {
      if (!this.#mimics.has(making.id)) this.#mimics.set(making.id, mimicOf(making, woman))
      const { points, by } = this.#mimics.get(making.id)!
      for (let j = 0; j < points.length; j++) for (let k = 0; k < 3; k++) {
        const [at, much] = [points[j]! * 3 + k, by[j * 3 + k]! * (1 + head)]
        place[at]! += much
        mimed[at]! += much
      }
    }
    const human = Math.max(0, Math.min(1, shape['humanEars'] ?? 1))
    if (human < 1) this.#smoothEars(place, 1 - human)
    for (let k = 0; k < 3; k++) top[k] = neck[k]! + (top[k]! - neck[k]!) * (1 + head * 0.8)
    const crown = skeleton.woman[skeleton.names.indexOf('Head')]!
    for (const { name, parent, angle } of LOOSE) {
      const [side, front] = [Math.sin(angle), Math.cos(angle)]
      const [belt, skull] = [named['Hips']!, top]
      named[name] = parent === 'Hips' ? [belt[0] + side * 0.13, belt[1] - 0.055, belt[2] + front * 0.1] : [skull[0] - crown[0] + side * 0.105, skull[1] - crown[1] + 1.53, skull[2] - crown[2] - 0.035 + front * 0.1]
    }
    const hand = (key: keyof GripPlace): Vec => [0, 1, 2].map((k) => mix(grip.woman[key][k]!, grip.man[key][k]!, build)) as Vec
    const [wrist, still] = [named['RightHand']!, skeleton.names.indexOf('RightHand')]
    const at = hand('at').map((n, k) => n + wrist[k]! - mix(skeleton.woman[still]![k]!, skeleton.man[still]![k]!, build)) as Vec
    return { place, normal: normalsOf(place, this.#triangles), moved, mimed, face: 1 + head, drawn: heavier(drawnOf(making), shape['lids'] ?? 0), mixed, joints: named, tall: STANDS - less, scale: height / (STANDS - less) / SQUARE, hips, aged, grip: { at, up: hand('up'), edge: hand('edge') } }
  }
  /** Pulls the skin flat where the ears are, as a drum is pulled by its rim: each point goes to the middle of its neighbours, again and again. */
  #smoothEars(place: Float32Array, share: number): void {
    this.#ears ??= earsOf(this.#woman, this.#triangles)
    const { points, beside } = this.#ears
    const was = points.map((p) => [0, 1, 2].map((k) => place[p * 3 + k]!))
    for (let round = 0; round < 260; round++) points.forEach((p, i) => {
      const near = beside[i]!
      for (let k = 0; k < 3; k++) { let all = 0; for (const other of near) all += place[other * 3 + k]!; place[p * 3 + k] = all / near.length }
    })
    if (share < 1) points.forEach((p, i) => { for (let k = 0; k < 3; k++) place[p * 3 + k] = mix(was[i]![k]!, place[p * 3 + k]!, share) })
  }
  /** Which triangles of the body still show below these things. */
  showing(worn: readonly BodyFile<WornInfo>[]): Uint32Array {
    const corners = this.file.raw<Uint16Array>(this.file.info.triangles)
    if (worn.length === 0) return Uint32Array.from(corners)
    const masks = worn.map((it) => it.raw(it.info.shows))
    const result: number[] = []
    for (let t = 0; t < corners.length / 3; t++) if (masks.every((mask) => mask[t >> 3]! & (128 >> (t & 7)))) result.push(corners[t * 3]!, corners[t * 3 + 1]!, corners[t * 3 + 2]!)
    return Uint32Array.from(result)
  }
}
/** Clothes or hair, ready to go along with a body. */
export class Follower {
  readonly file: BodyFile<WornInfo>
  readonly #place: Float32Array
  readonly #near: Uint16Array
  readonly #share: Uint8Array
  readonly #triangles: Uint16Array
  constructor(file: BodyFile<WornInfo>) {
    this.file = file
    this.#place = file.numbers(file.info.place)
    this.#near = file.raw(file.info.near)
    this.#share = file.raw(file.info.share)
    this.#triangles = byPoint(file, file.info)
  }
  on({ moved }: Pick<Body, 'moved'>): Surface {
    const place = follow(this.#place, this.#near, this.#share, moved)
    return { place, normal: normalsOf(place, this.#triangles) }
  }
}
/** Every point goes as far as the points of the skin that carry it. */
export function follow(from: Float32Array, near: Uint16Array, share: Uint8Array, moved: Float32Array): Float32Array {
  const place = Float32Array.from(from)
  const each = near.length / (from.length / 3)
  for (let i = 0; i < from.length / 3; i++) for (let j = i * each; j < (i + 1) * each; j++) {
    const [point, weight] = [near[j]! * 3, share[j]! / 255]
    place[i * 3]! += moved[point]! * weight
    place[i * 3 + 1]! += moved[point + 1]! * weight
    place[i * 3 + 2]! += moved[point + 2]! * weight
  }
  return place
}
/** Points sorted into boxes, so that nobody has to look at all of them: long hair on a real body would take seconds. */
class Boxes {
  /** Wide enough for a few points of a head, in metres. */
  static readonly SIZE = 0.02
  #points: Float32Array
  #low: [number, number, number] = [Infinity, Infinity, Infinity]
  #many: [number, number, number] = [0, 0, 0]
  /** The points of box b are `#order[#from[b]]` up to `#order[#from[b + 1]]`. */
  #from: Uint32Array
  #order: Uint32Array
  constructor(points: Float32Array) {
    this.#points = points
    const high = [-Infinity, -Infinity, -Infinity]
    points.forEach((n, i) => { this.#low[i % 3] = Math.min(this.#low[i % 3]!, n); high[i % 3] = Math.max(high[i % 3]!, n) })
    this.#many = high.map((n, k) => Math.max(1, Math.floor((n - this.#low[k]!) / Boxes.SIZE) + 1)) as [number, number, number]
    const box = Uint32Array.from({ length: points.length / 3 }, (_, p) => this.#box(...([0, 1, 2].map((k) => this.#along(k, points[p * 3 + k]!)) as [number, number, number])))
    this.#from = new Uint32Array(this.#many[0] * this.#many[1] * this.#many[2] + 1)
    for (const b of box) this.#from[b + 1]!++
    for (let b = 1; b < this.#from.length; b++) this.#from[b]! += this.#from[b - 1]!
    const next = this.#from.slice()
    this.#order = new Uint32Array(box.length)
    box.forEach((b, p) => { this.#order[next[b]!++] = p })
  }
  #along(k: number, n: number): number { return Math.floor((n - this.#low[k]!) / Boxes.SIZE) }
  #box(x: number, y: number, z: number): number { return (z * this.#many[1] + y) * this.#many[0] + x }
  /** The nearest points with the square of how far they are, the nearest first. Of two that are as near, the one with the smaller number. */
  nearest(x: number, y: number, z: number, each: number): [number, number][] {
    const [points, [wide, high, deep]] = [this.#points, this.#many]
    const [cx, cy, cz] = [this.#along(0, x), this.#along(1, y), this.#along(2, z)]
    const best: [number, number][] = []
    // Around the box of the point, one shell after the other, until nothing nearer can come.
    const last = Math.max(cx, wide - 1 - cx, cy, high - 1 - cy, cz, deep - 1 - cz)
    const first = Math.max(0, -cx, cx - wide + 1, -cy, cy - high + 1, -cz, cz - deep + 1)
    for (let ring = first; ring <= last; ring++) {
      if (best.length === each && best[each - 1]![0] < (Math.max(0, ring - 1) * Boxes.SIZE) ** 2) break
      for (let bz = Math.max(0, cz - ring); bz <= Math.min(deep - 1, cz + ring); bz++) for (let by = Math.max(0, cy - ring); by <= Math.min(high - 1, cy + ring); by++) {
        const whole = Math.abs(bz - cz) === ring || Math.abs(by - cy) === ring
        for (let bx = whole ? Math.max(0, cx - ring) : cx - ring; bx <= Math.min(wide - 1, cx + ring); bx += whole || ring === 0 ? 1 : 2 * ring) {
          if (bx < 0) continue
          const b = this.#box(bx, by, bz)
          for (let at = this.#from[b]!; at < this.#from[b + 1]!; at++) {
            const p = this.#order[at]!
            const far = (points[p * 3]! - x) ** 2 + (points[p * 3 + 1]! - y) ** 2 + (points[p * 3 + 2]! - z) ** 2
            const worst = best[each - 1]
            if (worst && (far > worst[0] || (far === worst[0] && p > worst[1]))) continue
            best.push([far, p])
            best.sort((a, b) => a[0] - b[0] || a[1] - b[1])
            if (best.length > each) best.pop()
          }
        }
      }
    }
    return best
  }
}
/** Finds the points of the skin that carry something which grows on it, such as a beard. `skin` are the points of the same body. */
export function carriers(points: Float32Array, skin: Float32Array, each = 4): { near: Uint16Array; share: Uint8Array } {
  const count = points.length / 3
  const [near, share] = [new Uint16Array(count * each), new Uint8Array(count * each)]
  const boxes = new Boxes(skin)
  for (let i = 0; i < count; i++) {
    const best = boxes.nearest(points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!, each)
    const wide = Math.max(Math.sqrt(best[0]![0]), 0.006)
    const weights = best.map(([far]) => Math.exp(-(((Math.sqrt(far) - Math.sqrt(best[0]![0])) / wide) ** 2)))
    const all = weights.reduce((a, b) => a + b, 0)
    let left = 255
    best.forEach(([, point], j) => {
      near[i * each + j] = point
      const part = j === best.length - 1 ? left : Math.min(left, Math.round((weights[j]! / all) * 255))
      share[i * each + j] = part
      left -= part
    })
  }
  return { near, share }
}
