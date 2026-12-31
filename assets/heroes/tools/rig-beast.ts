// Gives a beast on four legs a skeleton and clips. Services for skeletons only know two legs.
// node tools/rig-beast.ts <model.glb> <bones.json> <out.glb> [size of pictures]
// The model looks toward +z. bones.json says where each bone begins (`at`) and ends (`to`), how thick the body is
// around it, which bone it hangs on (`in`), and for legs on which side it is (`side`: 1 for x > 0, -1 for x < 0).
// "more" is for what only some have: `rest` turns bones in every clip, for a model that looks aside; `wag` is how far a tail
// wags that is glad to see you, in degrees; `tongue` makes one that lies in the mouth until it is needed.
import { readFileSync } from 'node:fs'
import { NodeIO, type Accessor, type Node as Bone } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, quantize, textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'

type Triple = [number, number, number]
interface BoneInfo { in?: string; at: Triple; to: Triple; thick: number; side?: 1 | -1 }
interface Tongue { /** Where it begins, inside the mouth, and where the mouth looks. */ at: Triple; looks: Triple; length: number; width: number; color: Triple }
interface More { rest?: Record<string, Triple>; wag?: number; tongue?: Tongue }
/** Degrees around x (nose down), y (nose to the left) and z (right side up), and for the hips how far they rise. */
type Turns = Record<string, Triple | { up: number } | { out: number }>

const [from, bonesFile, out, size = '1024'] = process.argv.slice(2)
if (!from || !bonesFile || !out) throw new Error('node tools/rig-beast.ts <model.glb> <bones.json> <out.glb> [size of pictures]')
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(from)
const root = doc.getRoot()
const buffer = root.listBuffers()[0]!
const { more = {}, ...info } = JSON.parse(readFileSync(bonesFile, 'utf8')) as Record<string, BoneInfo> & { more?: More }
const names = Object.keys(info)
const mesh = root.listMeshes()[0]!
const holder = root.listNodes().find((node) => node.getMesh() === mesh)!
const part = mesh.listPrimitives()[0]!
const place = part.getAttribute('POSITION')!
const count = place.getCount()

// How much every point belongs to every bone: near bones win, thick ones reach further.
const toSegment = (p: number[], a: Triple, b: Triple): number => {
  const [ab, ap] = [b.map((v, i) => v - a[i]!), p.map((v, i) => v - a[i]!)]
  const along = Math.min(1, Math.max(0, ab.reduce((sum, v, i) => sum + v * ap[i]!, 0) / ab.reduce((sum, v) => sum + v * v, 0)))
  return Math.hypot(...ap.map((v, i) => v - ab[i]! * along))
}
let weights = Array.from({ length: count }, (_, i) => {
  const p = place.getElement(i, [])
  return names.map((name) => {
    const { at, to, thick, side } = info[name]!
    return side && p[0]! * side < 0.02 ? 0 : (thick / Math.max(0.01, toSegment(p, at, to))) ** 5
  })
}).map(share)
function share(row: number[]): number[] {
  const sum = row.reduce((a, b) => a + b, 0)
  return row.map((v) => v / sum)
}
// Points at the same place move together, and neighbours almost.
const spot = new Map<string, number>()
const same = Array.from({ length: count }, (_, i) => {
  const key = (place.getElement(i, []) as number[]).map((v) => v.toFixed(4)).join()
  if (!spot.has(key)) spot.set(key, i)
  return spot.get(key)!
})
const near = new Map<number, Set<number>>()
const corners = part.getIndices()!
for (let i = 0; i < corners.getCount(); i += 3) {
  const three = [0, 1, 2].map((k) => same[corners.getScalar(i + k)]!)
  for (const a of three) for (const b of three) if (a !== b) (near.get(a) ?? near.set(a, new Set()).get(a)!).add(b)
}
for (let round = 0; round < 5; round++) weights = weights.map((row, i) => {
  const others = [...(near.get(same[i]!) ?? [])]
  return others.length === 0 ? row : row.map((_, bone) => weights[same[i]!]![bone]! * 0.5 + others.reduce((sum, o) => sum + weights[o]![bone]!, 0) / others.length * 0.5)
})
const [joints, amounts] = [new Uint8Array(count * 4), new Float32Array(count * 4)]
weights.forEach((row, i) => {
  const best = row.map((w, bone) => ({ w, bone })).sort((a, b) => b.w - a.w).slice(0, 4)
  const sum = best.reduce((s, { w }) => s + w, 0)
  best.forEach(({ w, bone }, k) => { joints[i * 4 + k] = bone; amounts[i * 4 + k] = w / sum })
})
const accessor = (type: 'SCALAR' | 'VEC3' | 'VEC4' | 'MAT4', array: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer>): Accessor => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
part.setAttribute('JOINTS_0', accessor('VEC4', joints)).setAttribute('WEIGHTS_0', accessor('VEC4', amounts))

const bones = new Map<string, Bone>()
const skin = doc.createSkin()
const inverse = new Float32Array((names.length + (more.tongue ? 1 : 0)) * 16)
if (more.tongue) {
  // It hangs on the head, but no point of the body belongs to it.
  names.push('Tongue')
  info['Tongue'] = { in: 'Head', at: more.tongue.at, to: more.tongue.at, thick: 0 }
}
names.forEach((name, i) => {
  const { at, in: parent } = info[name]!
  const base: Triple = parent ? info[parent]!.at : [0, 0, 0]
  const bone = doc.createNode(name).setTranslation(at.map((v, k) => v - base[k]!) as Triple)
  bones.set(name, bone)
  if (parent) bones.get(parent)!.addChild(bone)
  else holder.getParentNode() ? holder.getParentNode()!.addChild(bone) : root.listScenes()[0]!.addChild(bone)
  skin.addJoint(bone)
  inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -at[0], -at[1], -at[2], 1], i * 16)
})
holder.setSkin(skin.setInverseBindMatrices(accessor('MAT4', inverse)))

/** Across the mouth: the tongue turns around it, first up, then out. */
const across = more.tongue ? unit([more.tongue.looks[2], 0, -more.tongue.looks[0]]) : null
if (more.tongue) {
  const { at, width, length, color } = more.tongue
  const ahead = unit(more.tongue.looks)
  const [places, sides, corners]: [number[], number[], number[]] = [[], [], []]
  // A leaf with a hollow along its middle, that lies backward in the mouth. Above and below are separate points.
  const [along, wide] = [14, 6]
  for (const under of [0, 1]) for (let i = 0; i <= along; i++) for (let k = 0; k <= wide; k++) {
    const [t, u] = [Math.sin(i / along * Math.PI / 2), (k / wide) * 2 - 1]
    const half = width / 2 * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.6) / 0.4) ** 2)) * (0.85 + t * 0.15)
    const high = width * (0.1 * u * u + (under ? -0.14 * (1 - u * u) : 0))
    for (let axis = 0; axis < 3; axis++) places.push(at[axis]! - ahead[axis]! * length * t + across![axis]! * half * u + (axis === 1 ? high : 0))
    sides.push(-0.2 * u * across![0], under ? -1 : 1, -0.2 * u * across![2])
    if (i === along || k === wide) continue
    const [a, b, c, d] = [0, 1, wide + 1, wide + 2].map((n) => under * (along + 1) * (wide + 1) + i * (wide + 1) + k + n) as [number, number, number, number]
    corners.push(...(under ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
  }
  const many = places.length / 3
  const pink = doc.createMaterial('Tongue').setBaseColorFactor([...color, 1]).setRoughnessFactor(0.6).setMetallicFactor(0).setDoubleSided(true)
  mesh.addPrimitive(doc.createPrimitive().setMaterial(pink).setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint16Array.from(corners)).setBuffer(buffer))
    .setAttribute('POSITION', accessor('VEC3', Float32Array.from(places))).setAttribute('NORMAL', accessor('VEC3', Float32Array.from(sides)))
    .setAttribute('JOINTS_0', accessor('VEC4', Uint8Array.from({ length: many * 4 }, (_, i) => (i % 4 === 0 ? names.indexOf('Tongue') : 0))))
    .setAttribute('WEIGHTS_0', accessor('VEC4', Float32Array.from({ length: many * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)))))
}
function unit(v: Triple): Triple { const long = Math.hypot(...v); return v.map((it) => it / long) as Triple }

/** Writes a clip: `pose` says for every moment from 0 to 1 how the bones are turned. */
function clip(name: string, seconds: number, steps: number, pose: (t: number) => Turns): void {
  const moments = Array.from({ length: steps + 1 }, (_, i) => i / steps)
  const poses = moments.map(pose)
  const times = accessor('SCALAR', Float32Array.from(moments.map((t) => t * seconds)))
  const animation = doc.createAnimation(name)
  const write = (bone: string, path: 'rotation' | 'translation', values: number[][]) => {
    const sampler = doc.createAnimationSampler().setInput(times).setOutput(accessor(path === 'rotation' ? 'VEC4' : 'VEC3', Float32Array.from(values.flat())))
    animation.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(bones.get(bone)!).setTargetPath(path).setSampler(sampler))
  }
  for (const bone of names) write(bone, 'rotation', poses.map((turns) => {
    const [own, rest] = [turns[bone] ?? [0, 0, 0], more.rest?.[bone] ?? [0, 0, 0]]
    if (Array.isArray(own)) return turn(own.map((v, i) => v + rest[i]!) as Triple)
    const half = 'out' in own ? own.out * Math.PI / 360 : 0
    return [...(across ?? [1, 0, 0]).map((v) => v * Math.sin(half)), Math.cos(half)]
  }))
  const [x, y, z] = info['Hips']!.at
  write('Hips', 'translation', poses.map((turns) => { const lift = turns['lift']; return [x, y + (lift && 'up' in lift ? lift.up : 0), z] }))
}
function turn([x, y, z]: Triple): number[] {
  const [a, b, c] = [x, y, z].map((v) => v * Math.PI / 360) as Triple
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)]
  return [sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz]
}
const wave = (t: number, times = 1, shift = 0) => Math.sin((t * times + shift) * Math.PI * 2)
/** Goes from 0 to 1 at `top` and back to 0 at the end. */
const peak = (t: number, top: number) => { const s = t < top ? t / top : (1 - t) / (1 - top); return s * s * (3 - 2 * s) }

/** How a glad tail goes, `times` in one clip. Without one it hangs as the clip says. */
const wag = (t: number, times: number, much = 1): Turns => {
  const far = (more.wag ?? 0) * much
  return far === 0 ? {} : { Tail1: [far * 0.2, wave(t, times) * far, 0], Tail2: [0, wave(t, times, -0.1) * far * 0.7, 0], Tail3: [0, wave(t, times, -0.2) * far * 0.7, 0] }
}
/** From 0 to 1 between `from` and `to`, and back again between `back` and `end`. */
const during = (t: number, from: number, to: number, back: number, end: number) => { const s = Math.min(1, Math.max(0, Math.min((t - from) / (to - from), (end - t) / (end - back)))); return s * s * (3 - 2 * s) }

clip('idle', 3.2, 64, (t) => ({
  Hips: [0, 0, wave(t) * 2], Spine: [wave(t, 2) * 1.2, wave(t) * 2, 0], Chest: [wave(t, 2, 0.1) * 1.2, wave(t, 1, 0.1) * 2, wave(t, 1, 0.5) * 2],
  Neck: [wave(t, 2, 0.2) * 3, wave(t, 1, 0.2) * 8, 0], Head: [(more.wag ? 0 : wave(t, 9)) * 1.6 * (0.6 + 0.4 * wave(t)), wave(t, 1, 0.3) * 6, wave(t, 1, 0.25) * 5],
  Tail1: [0, wave(t) * 14, 0], Tail2: [0, wave(t, 1, -0.12) * 20, 0], Tail3: [0, wave(t, 1, -0.24) * 26, 0],
  ...wag(t, 6, 0.6), Tongue: { out: 200 * during(t, 0.55, 0.6, 0.72, 0.77) + 30 * wave(t, 7) * during(t, 0.58, 0.62, 0.7, 0.74) },
}))
clip('walk', 0.52, 16, (t) => {
  const front = (phase: number): [Triple, Triple, Triple] => { const [s, up] = [wave(t, 1, phase), Math.max(0, wave(t, 1, phase + 0.25))]; return [[-s * 30, 0, 0], [-up * 38 + s * 6, 0, 0], [up * 45, 0, 0]] }
  const back = (phase: number): [Triple, Triple, Triple] => { const [s, up] = [wave(t, 1, phase), Math.max(0, wave(t, 1, phase + 0.25))]; return [[-s * 28, 0, 0], [up * 30, 0, 0], [up * 12 + s * 14, 0, 0]] }
  const [la, ra, ll, rl] = [front(0), front(0.5), back(0.45), back(0.95)]
  return {
    lift: { up: 0.012 + wave(t, 2) * 0.014 }, Hips: [wave(t, 2, 0.1) * 2, wave(t) * 5, wave(t) * 3], Spine: [0, -wave(t) * 5, 0], Chest: [-wave(t, 2, 0.1) * 2, -wave(t) * 4, -wave(t) * 3],
    Neck: [wave(t, 2) * 3, wave(t) * 3, 0], Head: [-wave(t, 2) * 3, 0, 0],
    Tail1: [6, -wave(t) * 14, 0], Tail2: [0, -wave(t, 1, -0.15) * 18, 0], Tail3: [0, -wave(t, 1, -0.3) * 22, 0],
    LeftArm: la[0], LeftForeArm: la[1], LeftHand: la[2], RightArm: ra[0], RightForeArm: ra[1], RightHand: ra[2],
    LeftLeg: ll[0], LeftShin: ll[1], LeftFoot: ll[2], RightLeg: rl[0], RightShin: rl[1], RightFoot: rl[2],
  }
})
// Both hands, then both feet, with a back that bends.
clip('run', 0.42, 16, (t) => {
  const [reach, tuck] = [wave(t), Math.max(0, wave(t, 1, 0.25))]
  const [push, lift] = [wave(t, 1, 0.42), Math.max(0, wave(t, 1, 0.67))]
  const front = (late: number): Triple => [-wave(t, 1, late) * 44, 0, 0]
  const back = (late: number): Triple => [-wave(t, 1, 0.42 + late) * 42, 0, 0]
  return {
    lift: { up: -0.02 + wave(t, 1, 0.1) * 0.05 }, Hips: [wave(t, 1, 0.55) * 9, 0, 0], Spine: [push * 9, 0, 0], Chest: [-reach * 8, 0, 0], Neck: [8 + reach * 5, 0, 0], Head: [-6 - reach * 3, 0, 0],
    LeftArm: front(0), RightArm: front(-0.07), LeftForeArm: [-tuck * 60, 0, 0], RightForeArm: [-tuck * 60, 0, 0], LeftHand: [tuck * 55, 0, 0], RightHand: [tuck * 55, 0, 0],
    LeftLeg: back(0), RightLeg: back(-0.06), LeftShin: [lift * 38, 0, 0], RightShin: [lift * 38, 0, 0], LeftFoot: [push * 14, 0, 0], RightFoot: [push * 14, 0, 0],
    Tail1: [-8 + reach * 8, 0, 0], Tail2: [reach * 8, 0, 0], Tail3: [reach * 8, 0, 0],
  }
})
// Rears up, and comes down with the teeth at the middle.
clip('bite', 1, 24, (t) => {
  const [rear, snap] = [t < 0.6 ? peak(t / 0.6, 0.55) : 0, t > 0.3 ? peak((t - 0.3) / 0.7, 0.3) : 0]
  return {
    lift: { up: rear * 0.05 }, Hips: [-rear * 26 + snap * 5, 0, 0], Spine: [-rear * 12 + snap * 5, 0, 0], Chest: [-rear * 8 + snap * 4, 0, 0], Neck: [-rear * 16 + snap * 16, 0, 0], Head: [rear * 10 - snap * 14, 0, snap * 14],
    LeftArm: [-rear * 40 - snap * 14, 0, 0], RightArm: [-rear * 28 - snap * 14, 0, 0], LeftForeArm: [-rear * 30, 0, 0], RightForeArm: [-rear * 24, 0, 0], LeftHand: [rear * 50, 0, 0], RightHand: [rear * 46, 0, 0],
    LeftLeg: [rear * 26 - snap * 5, 0, 0], RightLeg: [rear * 26 - snap * 5, 0, 0], Tail1: [rear * 24, 0, 0], Tail2: [-rear * 10, snap * 18, 0], Tail3: [-rear * 10, snap * 24, 0],
  }
})
// Up on the hind legs with the hands on somebody, and all over the face with the tongue.
clip('lick', 1, 48, (t) => {
  const [up, busy] = [during(t, 0.02, 0.3, 0.78, 1), during(t, 0.24, 0.32, 0.74, 0.82)]
  const lap = wave(t, 6, -0.02)
  return {
    lift: { up: -up * 0.01 }, Hips: [-up * 48, wave(t, 6) * 4 * up, 0], Spine: [-up * 7, 0, 0], Chest: [-up * 5, 0, 0], Neck: [up * 14, 0, 0], Head: [up * 22 - lap * 13 * busy, wave(t, 2) * 10 * busy, wave(t, 2, 0.2) * 14 * busy],
    LeftArm: [-up * 14, 0, 0], RightArm: [-up * 22, 0, 0], LeftForeArm: [-up * 16, 0, 0], RightForeArm: [-up * 14, 0, 0], LeftHand: [up * 34, 0, 0], RightHand: [up * 34, 0, 0],
    LeftLeg: [up * 46, 0, 0], RightLeg: [up * 50, 0, 0], LeftShin: [up * 4, 0, 0], RightShin: [-up * 4, 0, 0], Tail1: [up * 20, 0, 0], ...wag(t, 6), Tongue: { out: (185 - lap * 45) * busy },
  }
})
// Goes on for as long as somebody sits.
clip('sit', 3.2, 64, (t) => {
  const leg: [Triple, Triple, Triple] = [[-49, 0, 0], [85, 0, 0], [-58, 0, 0]]
  return {
    lift: { up: -0.43 }, Hips: [-36, 0, 0], Spine: [-5 + wave(t, 4) * 0.8, 0, 0], Chest: [-3, 0, 0], Neck: [18 + wave(t, 2, 0.2) * 1.5, wave(t) * 8, 0], Head: [18, wave(t, 1, 0.1) * 8, during(t, 0.3, 0.38, 0.6, 0.7) * 16],
    LeftArm: [44, 0, 0], RightArm: [44, 0, 0], LeftLeg: leg[0], RightLeg: leg[0], LeftShin: leg[1], RightShin: leg[1], LeftFoot: leg[2], RightFoot: leg[2],
    Tail1: [14, 0, 0], ...wag(t, 6, 0.7), Tongue: { out: 225 + wave(t, 8) * 6 },
  }
})
clip('hurt', 1, 18, (t) => {
  const p = peak(t, 0.3)
  return {
    lift: { up: -p * 0.01 }, Hips: [p * 6, p * 10, -p * 12], Spine: [p * 5, p * 10, 0], Chest: [p * 4, p * 12, 0], Neck: [-p * 14, p * 22, 0], Head: [-p * 16, p * 12, p * 18],
    LeftArm: [-p * 16, 0, 0], RightArm: [p * 14, 0, 0], LeftLeg: [-p * 10, 0, p * 8], RightLeg: [-p * 6, 0, p * 8], Tail1: [-p * 20, -p * 20, 0], Tail2: [0, -p * 26, 0], Tail3: [0, -p * 26, 0],
  }
})
clip('dodge', 1, 18, (t) => {
  const p = peak(t, 0.45)
  return {
    lift: { up: p * 0.2 }, Hips: [-p * 8, -p * 14, p * 16], Spine: [-p * 5, -p * 10, 0], Neck: [p * 10, p * 12, 0], Head: [p * 6, p * 10, 0],
    LeftArm: [-p * 40, 0, 0], RightArm: [-p * 40, 0, 0], LeftForeArm: [-p * 20, 0, 0], RightForeArm: [-p * 20, 0, 0], LeftLeg: [p * 34, 0, 0], RightLeg: [p * 34, 0, 0], LeftFoot: [p * 20, 0, 0], RightFoot: [p * 20, 0, 0], Tail1: [-p * 26, 0, 0], Tail2: [-p * 12, 0, 0],
  }
})

await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [Number(size), Number(size)], quality: 88 }), dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }))
await io.write(out, doc)
console.log(`${out}: ${names.length} bones, clips ${root.listAnimations().map((a) => a.getName()).join(', ')}`)
