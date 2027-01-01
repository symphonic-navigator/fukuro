// Puts a crawler with many legs together, gives it a skeleton and clips. Services for skeletons only know two legs.
// node tools/rig-crawler.ts <body.glb> <leg.glb> <crawler.json> <out.glb> [size of pictures]
// The body looks toward +z, in units of the game, as high above the ground as it stands. The leg is one of them, stretched out: it begins
// at the origin, ends at x = 1, and its upper side looks toward +y. It is used for all of them.
//   bones   what moves on the body: `at`, `to` and `thick` as in rig-beast.ts. "Head" and "Abdomen" have to be there, "LeftJaw", "RightJaw", "LeftPalp" and "RightPalp" may be
//   joints  where the leg bends, as shares of its length: knee and ankle
//   legs    the legs of the left side (x > 0), from front to back: where each begins (`at`), how long it is, and where its foot stands.
//           The other side is the same in a mirror. `pale`: one of the two has grown back and is this many times lighter
//   stride  how many units one round of all legs carries it. The figure needs `rate`: seconds of the clip / (stride * seconds for a square)
//   belly   how high the body lies when it is dead on its back
import { readFileSync } from 'node:fs'
import { NodeIO, type Accessor, type Document, type Material, type Node as Bone } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, quantize, textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'

type Triple = [number, number, number]
type Quat = [number, number, number, number]
interface BoneInfo { in?: string; at: Triple; to: Triple; thick: number }
interface LegInfo { at: Triple; length: number; foot: [number, number]; thick?: number; pale?: { side: 'left' | 'right'; light: number } }
interface Spec { bones: Record<string, BoneInfo>; joints: [number, number]; legs: LegInfo[]; stride: number; belly: number }

const [bodyFile, legFile, specFile, out, size = '1024'] = process.argv.slice(2)
if (!bodyFile || !legFile || !specFile || !out) throw new Error('node tools/rig-crawler.ts <body.glb> <leg.glb> <crawler.json> <out.glb> [size of pictures]')
const spec = JSON.parse(readFileSync(specFile, 'utf8')) as Spec
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)

// ---- turning ----
const RAD = Math.PI / 180
const times = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
const about = (axis: 0 | 1 | 2, degrees: number): Quat => { const q: Quat = [0, 0, 0, Math.cos(degrees * RAD / 2)]; q[axis] = Math.sin(degrees * RAD / 2); return q }
/** Nose down, nose to its left, right side up, in degrees. */
const turned = ([x, y, z]: Triple): Quat => times(about(1, y), times(about(0, x), about(2, z)))
const back = ([x, y, z, w]: Quat): Quat => [-x, -y, -z, w]
const apply = (q: Quat, [x, y, z]: Triple): Triple => { const r = times(times(q, [x, y, z, 0]), back(q)); return [r[0], r[1], r[2]] }
const plus = (a: Triple, b: Triple): Triple => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const minus = (a: Triple, b: Triple): Triple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

// ---- legs ----
interface Leg extends LegInfo { name: string; side: 1 | -1; pair: number; home: Triple; parts: Triple }
const pairs = spec.legs.length
const legs: Leg[] = ([1, -1] as const).flatMap((side) => spec.legs.map((it, pair) => ({
  ...it, side, pair, name: `${side > 0 ? 'Left' : 'Right'}`, at: [it.at[0] * side, it.at[1], it.at[2]] as Triple, home: [it.foot[0] * side, 0, it.foot[1]] as Triple,
  parts: [spec.joints[0] * it.length, (spec.joints[1] - spec.joints[0]) * it.length, (1 - spec.joints[1]) * it.length] as Triple,
})))
const PARTS = ['Thigh', 'Shin', 'Foot'] as const
const boneOf = (leg: Leg, part: (typeof PARTS)[number]) => `${leg.name}${part}${leg.pair + 1}`
/** Where a leg points (degrees from straight ahead, to its own side), and how steep its three parts are, counted from level. */
type Bend = [number, number, number, number]
/** The leg that reaches a place, as seen from the body, with the knee up. `tip`: how steep the last part stands. */
function reach(leg: Leg, to: Triple, tip = -72): Bend {
  const [dx, dy, dz] = minus(to, leg.at)
  const yaw = Math.atan2(dx * leg.side, dz) / RAD
  const [a, b, c] = leg.parts
  const far = Math.hypot(dx, dz)
  // The ankle, and two lengths up to it.
  let [x, y] = [far - Math.cos(tip * RAD) * c, dy - Math.sin(tip * RAD) * c]
  const long = Math.hypot(x, y)
  const most = (a + b) * 0.995
  if (long > most) { x *= most / long; y *= most / long }
  const d = Math.max(Math.hypot(x, y), Math.abs(a - b) * 1.05)
  const line = Math.atan2(y, x)
  const up = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1))
  const thigh = line + up
  const shin = Math.atan2(y - Math.sin(thigh) * a, x - Math.cos(thigh) * a)
  return [yaw, thigh / RAD, shin / RAD, tip]
}
/** The leg lies along +x as it was made. This turns it outward and bends it. */
const bent = (leg: Leg, [yaw, thigh, shin, foot]: Bend): [Quat, Quat, Quat] => [times(about(1, leg.side * yaw - 90), about(2, thigh)), about(2, shin - thigh), about(2, foot - shin)]

// ---- what a clip says ----
interface Moment {
  /** Where the body is, seen from where it stands, and how it is turned. */
  at?: Triple; turn?: Triple
  head?: Triple; abdomen?: Triple
  /** How far the fangs are open, 0 to 1, and how the two feelers move. */
  jaws?: number; palps?: [Triple, Triple]
  /** The foot of a leg, as seen from where the body stands, or how the leg is bent, or something between the two. */
  foot?(leg: Leg): Triple | { bend: Bend; to?: Triple; share?: number }
}
const middle = spec.bones['Head']!.at
const wave = (t: number, many = 1, shift = 0) => Math.sin((t * many + shift) * Math.PI * 2)
const soft = (t: number) => { const s = clamp(t, 0, 1); return s * s * (3 - 2 * s) }
/** From 0 to 1 between `from` and `to`, and back between `down` and `end`. */
const during = (t: number, from: number, to: number, down: number, end: number) => Math.min(soft((t - from) / (to - from)), soft((end - t) / (end - down)))
/** Through values at given times. */
const keys = (t: number, ...list: [number, number][]): number => {
  let i = 0
  while (i < list.length - 2 && t > list[i + 1]![0]) i++
  const [[a, x], [b, y]] = [list[i]!, list[i + 1]!]
  return x + (y - x) * soft((t - a) / (b - a))
}
/** Always the same, and never even. */
const odd = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mixed = (a: Triple, b: Triple, t: number): Triple => a.map((v, i) => mix(v, b[i]!, t)) as Triple
const between = (a: Bend, b: Bend, t: number): Bend => a.map((v, i) => mix(v, b[i]!, t)) as Bend
/** As somebody lies on the back, all legs drawn in over the belly. */
const curled = (leg: Leg): Bend => [spec.legs.length > 1 ? 35 + (leg.pair / (pairs - 1)) * 105 + (odd(leg.pair + leg.side) - 0.5) * 16 : 90, -38 - odd(leg.pair * 3 + leg.side) * 14, -132 - odd(leg.pair + 5 * leg.side) * 18, -212 - odd(leg.pair * 7 + leg.side) * 22]

// ---- the document: the body, and as many legs as it needs ----
const doc = await io.read(bodyFile)
const legDoc = await io.read(legFile)
const root = doc.getRoot()
const buffer = root.listBuffers()[0]!
const accessor = (type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4' | 'MAT4', array: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Uint32Array<ArrayBuffer>): Accessor => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
const names = ['Hips', ...Object.keys(spec.bones), ...legs.flatMap((leg) => PARTS.map((part) => boneOf(leg, part)))]
const indexOf = new Map(names.map((name, i) => [name, i]))
const onlyMesh = (from: Document) => {
  const mesh = from.getRoot().listMeshes()[0]!
  return { mesh, part: mesh.listPrimitives()[0]!, node: from.getRoot().listNodes().find((node) => node.getMesh() === mesh)! }
}
const { mesh, part, node: holder } = onlyMesh(doc)

// The body: near bones win, thick ones reach further, and neighbours move almost together.
{
  const place = part.getAttribute('POSITION')!
  const count = place.getCount()
  const own = Object.entries(spec.bones)
  const toLine = (p: number[], a: Triple, b: Triple) => {
    const [ab, ap] = [minus(b, a), p.map((v, i) => v - a[i]!)]
    const along = clamp(ab.reduce((sum, v, i) => sum + v * ap[i]!, 0) / Math.max(1e-9, ab.reduce((sum, v) => sum + v * v, 0)), 0, 1)
    return Math.hypot(...ap.map((v, i) => v - ab[i]! * along))
  }
  let weights = Array.from({ length: count }, (_, i) => {
    const p = place.getElement(i, [])
    const row = own.map(([, { at, to, thick }]) => (thick / Math.max(0.002, toLine(p, at, to))) ** 7)
    const sum = row.reduce((a, b) => a + b, 0)
    return row.map((v) => v / sum)
  })
  const spot = new Map<string, number>()
  const same = Array.from({ length: count }, (_, i) => { const key = (place.getElement(i, []) as number[]).map((v) => v.toFixed(4)).join(); if (!spot.has(key)) spot.set(key, i); return spot.get(key)! })
  const near = new Map<number, Set<number>>()
  const corners = part.getIndices()!
  for (let i = 0; i < corners.getCount(); i += 3) {
    const three = [0, 1, 2].map((k) => same[corners.getScalar(i + k)]!)
    for (const a of three) for (const b of three) if (a !== b) (near.get(a) ?? near.set(a, new Set()).get(a)!).add(b)
  }
  for (let round = 0; round < 3; round++) weights = weights.map((row, i) => {
    const others = [...(near.get(same[i]!) ?? [])]
    return others.length === 0 ? row : row.map((_, k) => weights[same[i]!]![k]! * 0.5 + others.reduce((sum, o) => sum + weights[o]![k]!, 0) / others.length * 0.5)
  })
  const [joints, amounts] = [new Uint8Array(count * 4), new Float32Array(count * 4)]
  weights.forEach((row, i) => {
    const best = row.map((w, k) => ({ w, k })).sort((a, b) => b.w - a.w).slice(0, 4)
    const sum = best.reduce((s, { w }) => s + w, 0)
    best.forEach(({ w, k }, n) => { joints[i * 4 + n] = indexOf.get(own[k]![0])!; amounts[i * 4 + n] = w / sum })
  })
  part.setAttribute('JOINTS_0', accessor('VEC4', joints)).setAttribute('WEIGHTS_0', accessor('VEC4', amounts))
}
// The legs, all in one piece: stretched out at the place where they begin. Their bones bend them.
{
  const { part: one } = onlyMesh(legDoc)
  const [place, normal, uv, corners] = [one.getAttribute('POSITION')!, one.getAttribute('NORMAL')!, one.getAttribute('TEXCOORD_0')!, one.getIndices()!]
  const count = place.getCount()
  const skin = one.getMaterial()!
  const material: Material = doc.createMaterial('Leg').setRoughnessFactor(skin.getRoughnessFactor()).setMetallicFactor(skin.getMetallicFactor())
  const picture = (name: string, from: ReturnType<Material['getBaseColorTexture']>) => from && doc.createTexture(name).setImage(from.getImage()!).setMimeType(from.getMimeType())
  material.setBaseColorTexture(picture('leg-color', skin.getBaseColorTexture())).setNormalTexture(picture('leg-normal', skin.getNormalTexture()))
    .setMetallicRoughnessTexture(picture('leg-orm', skin.getMetallicRoughnessTexture())).setOcclusionTexture(picture('leg-orm', skin.getOcclusionTexture()))
  const isPale = (leg: Leg) => leg.pale?.side === (leg.side > 0 ? 'left' : 'right')
  for (const some of [legs.filter((leg) => !isPale(leg)), ...legs.filter(isPale).map((leg) => [leg])]) {
    let look = material
    const light = isPale(some[0]!) ? some[0]!.pale!.light : 1
    const colors = material.getBaseColorTexture()?.getImage()
    if (light !== 1 && colors) look = material.clone().setName('Pale leg').setBaseColorTexture(doc.createTexture('pale-leg-color').setMimeType('image/webp').setImage(await sharp(colors).modulate({ brightness: light, saturation: 0.55 }).webp({ quality: 88 }).toBuffer()))
    const [places, normals, uvs, index, joints, amounts]: [number[], number[], number[], number[], number[], number[]] = [[], [], [], [], [], []]
    for (const leg of some) {
      const first = places.length / 3
      const [thick, mine] = [leg.thick ?? 1, PARTS.map((name) => indexOf.get(boneOf(leg, name))!)]
      for (let i = 0; i < count; i++) {
        const [[x, y, z], [nx, ny, nz]] = [place.getElement(i, [0, 0, 0]) as Triple, normal.getElement(i, [0, 0, 0]) as Triple]
        // One side is the mirror of the other.
        places.push(leg.at[0] + x * leg.length, leg.at[1] + y * leg.length * thick, leg.at[2] + z * leg.length * thick * leg.side)
        normals.push(nx, ny, nz * leg.side)
        uvs.push(...uv.getElement(i, []))
        const soften = 0.014
        const [past, beyond] = spec.joints.map((joint) => soft((x - joint + soften) / (2 * soften))) as [number, number]
        joints.push(...mine, 0)
        amounts.push(1 - past, past - Math.min(past, beyond), Math.min(past, beyond), 0)
      }
      for (let i = 0; i < corners.getCount(); i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => first + corners.getScalar(i + k)) as Triple
        index.push(...(leg.side > 0 ? [a, b, c] : [a, c, b]))
      }
    }
    mesh.addPrimitive(doc.createPrimitive().setMaterial(look).setIndices(accessor('SCALAR', Uint32Array.from(index)))
      .setAttribute('POSITION', accessor('VEC3', Float32Array.from(places))).setAttribute('NORMAL', accessor('VEC3', Float32Array.from(normals))).setAttribute('TEXCOORD_0', accessor('VEC2', Float32Array.from(uvs)))
      .setAttribute('JOINTS_0', accessor('VEC4', Uint8Array.from(joints))).setAttribute('WEIGHTS_0', accessor('VEC4', Float32Array.from(amounts))))
  }
}
/** Where each bone begins while the legs are stretched out. */
const begins = (name: string): Triple => {
  if (name === 'Hips') return middle
  const own = spec.bones[name]
  if (own) return own.at
  const [leg, k] = legs.flatMap((it) => PARTS.map((p, i) => [it, i, boneOf(it, p)] as const)).find((it) => it[2] === name)!
  return [leg.at[0] + (k === 0 ? 0 : spec.joints[k - 1]! * leg.length), leg.at[1], leg.at[2]]
}
const above = (name: string): string | null => {
  if (name === 'Hips') return null
  if (spec.bones[name]) return spec.bones[name]!.in ?? 'Hips'
  const [, side, kind, number] = /^(Left|Right)(Thigh|Shin|Foot)(\d+)$/.exec(name)!
  return kind === 'Thigh' ? 'Hips' : `${side}${kind === 'Shin' ? 'Thigh' : 'Shin'}${number}`
}
const bones = new Map<string, Bone>()
const skin = doc.createSkin()
const inverse = new Float32Array(names.length * 16)
names.forEach((name, i) => {
  const [at, parent] = [begins(name), above(name)]
  const bone = doc.createNode(name).setTranslation(minus(at, parent ? begins(parent) : [0, 0, 0]))
  bones.set(name, bone)
  if (parent) bones.get(parent)!.addChild(bone)
  else root.listScenes()[0]!.addChild(bone)
  skin.addJoint(bone)
  inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -at[0], -at[1], -at[2], 1], i * 16)
})
holder.setSkin(skin.setInverseBindMatrices(accessor('MAT4', inverse)))

/** The turn of every bone at one moment, and where the body is. */
function solve(moment: Moment): { turns: Map<string, Quat>; at: Triple } {
  const [hips, at] = [turned(moment.turn ?? [0, 0, 0]), plus(middle, moment.at ?? [0, 0, 0])]
  const jaw = (moment.jaws ?? 0) * 34
  const turns = new Map<string, Quat>([
    ['Hips', hips], ['Head', turned(moment.head ?? [0, 0, 0])], ['Abdomen', turned(moment.abdomen ?? [0, 0, 0])],
    ['LeftJaw', turned([-jaw, jaw * 0.55, 0])], ['RightJaw', turned([-jaw, -jaw * 0.55, 0])],
    ['LeftPalp', turned(moment.palps?.[0] ?? [0, 0, 0])], ['RightPalp', turned(moment.palps?.[1] ?? [0, 0, 0])],
  ])
  for (const leg of legs) {
    const wish = moment.foot?.(leg) ?? leg.home
    const seen = (to: Triple) => plus(apply(back(hips), minus(to, at)), middle)
    const bend = Array.isArray(wish) ? reach(leg, seen(wish)) : wish.to ? between(reach(leg, seen(wish.to)), wish.bend, wish.share ?? 1) : wish.bend
    bent(leg, bend).forEach((turn, k) => turns.set(boneOf(leg, PARTS[k]!), turn))
  }
  return { turns, at }
}
function clip(name: string, seconds: number, steps: number, moment: (t: number) => Moment): void {
  const moments = Array.from({ length: steps + 1 }, (_, i) => i / steps)
  const poses = moments.map((t) => solve(moment(t)))
  const times = accessor('SCALAR', Float32Array.from(moments.map((t) => t * seconds)))
  const animation = doc.createAnimation(name)
  const write = (bone: string, path: 'rotation' | 'translation', values: number[][]) => {
    const sampler = doc.createAnimationSampler().setInput(times).setOutput(accessor(path === 'rotation' ? 'VEC4' : 'VEC3', Float32Array.from(values.flat())))
    animation.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(bones.get(bone)!).setTargetPath(path).setSampler(sampler))
  }
  for (const bone of names) {
    // The shorter way from one picture to the next.
    let last: Quat | null = null
    write(bone, 'rotation', poses.map(({ turns }) => {
      let turn = turns.get(bone) ?? [0, 0, 0, 1]
      if (last && turn.reduce((sum, v, i) => sum + v * last![i]!, 0) < 0) turn = turn.map((v) => -v) as Quat
      return (last = turn)
    }))
  }
  write('Hips', 'translation', poses.map(({ at }) => at))
}

// ---- the clips ----
const knead = (t: number, much = 1): [Triple, Triple] => [[wave(t, 5) * 12 * much, wave(t, 5, 0.2) * 6 * much, 0], [wave(t, 5, 0.5) * 12 * much, wave(t, 5, 0.7) * 6 * much, 0]]
// Waits. It stands quite still for most of the time, and that is the worst of it: then a leg feels its way, and everything twitches at once.
clip('idle', 9, 216, (t) => {
  const breath = wave(t, 4)
  const feel = [during(t, 0.16, 0.2, 0.33, 0.36), during(t, 0.66, 0.69, 0.79, 0.81)]
  const twitch = during(t, 0.475, 0.479, 0.487, 0.505) + during(t, 0.515, 0.518, 0.522, 0.54) * 0.6
  const lower = during(t, 0.55, 0.62, 0.84, 0.95)
  return {
    at: [wave(t) * 0.012, breath * 0.006 - lower * 0.07 - twitch * 0.035, -twitch * 0.03 + lower * 0.05],
    turn: [lower * 5 - twitch * 4, wave(t, 1, 0.3) * 3 + twitch * 5, wave(t, 2) * 0.8],
    head: [0, 0, twitch * 5], abdomen: [breath * 1.6 - lower * 9 - twitch * 8, wave(t, 2, 0.4) * 2, 0],
    jaws: 0.12 + 0.1 * wave(t, 4, 0.3) + lower * 0.55 + twitch * 0.5,
    palps: knead(t, 0.35 + 0.9 * during(t, 0.36, 0.4, 0.44, 0.47) + 0.8 * lower),
    foot(leg) {
      const [x, , z] = leg.home
      const mine = leg.pair === 0 ? feel[leg.side > 0 ? 0 : 1]! : 0
      // It taps the ground twice before it puts the foot down.
      const tap = Math.abs(wave(t, 22)) * 0.11
      const jump = twitch * odd(leg.pair * 2 + leg.side) * 0.09
      return [x * (1 - mine * 0.35), mine * (0.2 + tap) + jump, z + mine * 0.24]
    },
  }
})
// Neighbours never lift together: the foremost of one side goes with the second of the other, and every pair is a little late.
const DOWN = 0.62
const walk = (t: number, low: number): Moment => ({
  at: [wave(t) * 0.015, -low + wave(t, 2, 0.1) * 0.018, 0], turn: [3 + wave(t, 2) * 1.5, wave(t) * 2.5, wave(t, 1, 0.25) * 2.2],
  head: [0, -wave(t) * 2, 0], abdomen: [wave(t, 2, 0.3) * 3, -wave(t, 1, -0.1) * 6, wave(t, 1, 0.4) * 3],
  jaws: 0.3 + 0.12 * wave(t, 2), palps: [[wave(t, 2) * 16, 0, 0], [wave(t, 2, 0.5) * 16, 0, 0]],
  foot(leg) {
    const phase = (((t + ((leg.pair + (leg.side > 0 ? 0 : 1)) % 2) * 0.5 - leg.pair * 0.06) % 1) + 1) % 1
    const far = spec.stride * DOWN / 2
    if (phase < DOWN) return [leg.home[0], 0, leg.home[2] + mix(far, -far, phase / DOWN)]
    const s = (phase - DOWN) / (1 - DOWN)
    return [leg.home[0] * (1 - 0.06 * Math.sin(s * Math.PI)), Math.sin(s * Math.PI) ** 0.8 * (0.15 + (leg.pair === 0 ? 0.07 : 0)), leg.home[2] + mix(-far, far, soft(s))]
  },
})
clip('walk', 0.8, 32, (t) => walk(t, 0.05))
// Rises with the front legs high and the fangs wide open, hangs there for a moment, and comes down on somebody.
clip('bite', 1, 40, (t) => {
  const rear = keys(t, [0, 0], [0.24, 1], [0.4, 1.06], [0.5, -0.35], [0.66, -0.25], [1, 0])
  const [up, down] = [Math.max(0, rear), Math.max(0, -rear)]
  const shake = during(t, 0.24, 0.28, 0.38, 0.42) * wave(t, 26)
  const held = during(t, 0.42, 0.5, 0.62, 0.8)
  return {
    at: [0, up * 0.16 - down * 0.2, keys(t, [0, 0], [0.26, -0.2], [0.4, -0.24], [0.5, 0.42], [0.66, 0.38], [1, 0])],
    turn: [-up * 42 + down * 34, shake * 1.5, held * wave(t, 9) * 4], head: [-up * 8 + down * 20, 0, shake * 2], abdomen: [up * 24 - down * 26, 0, 0],
    jaws: keys(t, [0, 0.1], [0.22, 1], [0.45, 1.1], [0.51, 0], [0.7, 0.05], [0.85, 0.5], [1, 0.15]), palps: knead(t, 0.5 + up),
    foot(leg) {
      const [x, , z] = leg.home
      const late = leg.pair * 0.25
      if (leg.pair > 1) return [x, 0, z]
      // High and wide, then around whoever stands there.
      const side = leg.side
      const high: Bend = leg.pair === 0 ? [30, 26 + shake * 3, 50 + shake * 8, 34] : [58, 30 + shake * 3, 24 + shake * 8, -12]
      const around: Triple = [side * (leg.pair === 0 ? 0.3 : 0.55), leg.pair === 0 ? 0.28 : 0.1, 1.28 - late * 1.5]
      const [a, b] = [during(t, 0.02, 0.22, 0.4, 0.5), during(t, 0.4, 0.5, 0.66, 0.9)]
      const to = mixed([x, 0, z], around, b)
      return { to, bend: high, share: a }
    },
  }
})
clip('hurt', 1, 30, (t) => {
  const p = keys(t, [0, 0], [0.16, 1], [0.3, 0.8], [1, 0])
  return {
    at: [p * 0.06, -p * 0.17, -p * 0.16], turn: [-p * 10, p * 13, p * 15], head: [p * 14, p * 8, 0], abdomen: [-p * 18, -p * 12, 0], jaws: p * 1.1, palps: knead(t, p * 2),
    foot(leg) {
      const own = p * (0.35 + odd(leg.pair * 5 + leg.side) * 0.65)
      const lifts = leg.side < 0 && leg.pair < 2 ? p * 0.42 : own * 0.1 * Math.abs(wave(t, 4, leg.pair * 0.2))
      return [leg.home[0] * (1 - own * 0.28), lifts, leg.home[2] * (1 - own * 0.2)]
    },
  }
})
// To the side and down, flat on the ground, faster than one can look.
clip('dodge', 1, 30, (t) => {
  const p = keys(t, [0, 0], [0.3, 1], [0.55, 1], [1, 0])
  return {
    at: [p * 0.3, -p * 0.24, -p * 0.14], turn: [-p * 4, -p * 16, -p * 12], abdomen: [p * 8, p * 14, 0], jaws: p * 0.7, palps: knead(t),
    foot(leg) { const lift = Math.abs(wave(t, 2, leg.pair * 0.13)) * during(t, 0.03, 0.15, 0.85, 0.98) * 0.1; return [leg.home[0] * (1 + p * 0.06) + p * 0.14, lift, leg.home[2] - p * 0.05] },
  }
})
// Throws itself onto its back, the legs beat the air, and then they draw in one after the other, as they do when nobody is in there any more.
clip('fall', 1.9, 76, (t) => {
  const over = keys(t, [0, 0], [0.06, -0.06], [0.3, 1.06], [0.38, 0.97], [0.46, 1])
  const fight = during(t, 0.12, 0.22, 0.42, 0.68)
  const high = Math.sin(clamp(over, 0, 1) * Math.PI) * 0.28
  return {
    at: [-over * 0.1, mix(0, spec.belly - middle[1], over) + high, 0], turn: [over * 6, over * 14, over * 180 + fight * wave(t, 5) * 5], head: [-over * 16, fight * wave(t, 7) * 10, 0],
    abdomen: [over * 6 + fight * wave(t, 6) * 8, 0, 0], jaws: over * 0.5 + fight * 0.5 * Math.abs(wave(t, 6)), palps: knead(t, fight * 2),
    foot(leg) {
      const open: Bend = [60 + leg.pair * 28, -34 + wave(t, 6, leg.pair * 0.31 + leg.side * 0.13) * 24, -58 + wave(t, 6.7, leg.pair * 0.17) * 32, -92 + wave(t, 8, leg.side * 0.3 + leg.pair * 0.4) * 34]
      const late = 0.42 + odd(leg.pair * 4 + leg.side * 9) * 0.22
      const stands = reach(leg, plus(leg.home, [0, over < 0.02 ? 0 : 0.1, 0]))
      // The last one draws in by jerks.
      const draws = soft((t - late) / 0.3)
      return { bend: between(between(stands, open, soft(over * 2.4)), curled(leg), draws) }
    },
  }
})
// On a thread, head down: legs half drawn in, and each of them feels for what is below.
clip('hang', 4, 120, (t) => ({
  at: [wave(t) * 0.02, 0, 0], turn: [76 + wave(t) * 5, 0, wave(t, 1, 0.3) * 6], head: [-14 + wave(t, 2) * 4, wave(t, 1, 0.1) * 9, 0], abdomen: [-8 + wave(t, 2) * 3, 0, 0],
  jaws: 0.5 + 0.4 * wave(t, 2), palps: knead(t),
  foot: (leg) => ({ bend: [32 + leg.pair * 36 + wave(t, 1, leg.pair * 0.3) * 7, 50 + wave(t, 2, leg.pair * 0.22 + leg.side * 0.2) * 9, -38 + wave(t, 2, leg.pair * 0.22 + 0.15) * 15, -86 + wave(t, 3, leg.side * 0.1 + leg.pair * 0.4) * 20] }),
}))

// As it stands in the file, it stands as it waits: whoever measures it or takes its picture sees that.
{
  const { turns, at } = solve({})
  for (const [name, turn] of turns) bones.get(name)?.setRotation(turn)
  bones.get('Hips')!.setTranslation(at)
}
// The height a figure in the game needs, so that it gets the size it has here.
const [low, high] = (() => {
  const whole = new Map<string, { turn: Quat; at: Triple }>()
  for (const name of names) {
    const [bone, parent] = [bones.get(name)!, above(name)]
    const from = parent ? whole.get(parent)! : { turn: [0, 0, 0, 1] as Quat, at: [0, 0, 0] as Triple }
    whole.set(name, { turn: times(from.turn, bone.getRotation() as Quat), at: plus(from.at, apply(from.turn, bone.getTranslation() as Triple)) })
  }
  let [least, most] = [Infinity, -Infinity]
  for (const piece of mesh.listPrimitives()) {
    const [place, joints, weights] = [piece.getAttribute('POSITION')!, piece.getAttribute('JOINTS_0')!, piece.getAttribute('WEIGHTS_0')!]
    for (let i = 0; i < place.getCount(); i++) {
      const [p, j, w] = [place.getElement(i, [0, 0, 0]) as Triple, joints.getElement(i, [0, 0, 0, 0]), weights.getElement(i, [0, 0, 0, 0])]
      const y = j.reduce((sum, k, n) => { if (!w[n]) return sum; const { turn, at } = whole.get(names[k]!)!; return sum + w[n]! * (at[1] + apply(turn, minus(p, begins(names[k]!)))[1]) }, 0)
      least = Math.min(least, y); most = Math.max(most, y)
    }
  }
  return [least, most]
})()
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [Number(size), Number(size)], quality: 86 }), dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }))
await io.write(out, doc)
console.log(`${out}: ${names.length} bones, height ${(high - low).toFixed(3)} (from ${low.toFixed(3)}), clips ${root.listAnimations().map((a) => a.getName()).join(', ')}`)
