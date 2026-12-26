// Gives a beast on four legs a skeleton and clips. Services for skeletons only know two legs.
// node tools/rig-beast.ts <model.glb> <bones.json> <out.glb> [size of pictures]
// The model looks toward +z. bones.json says where each bone begins (`at`) and ends (`to`), how thick the body is
// around it, which bone it hangs on (`in`), and for legs on which side it is (`side`: 1 for x > 0, -1 for x < 0).
import { readFileSync } from 'node:fs'
import { NodeIO, type Accessor, type Node as Bone } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, quantize, textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'

type Triple = [number, number, number]
interface BoneInfo { in?: string; at: Triple; to: Triple; thick: number; side?: 1 | -1 }
/** Degrees around x (nose down), y (nose to the left) and z (right side up), and for the hips how far they rise. */
type Turns = Record<string, Triple | { up: number }>

const [from, bonesFile, out, size = '1024'] = process.argv.slice(2)
if (!from || !bonesFile || !out) throw new Error('node tools/rig-beast.ts <model.glb> <bones.json> <out.glb> [size of pictures]')
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(from)
const root = doc.getRoot()
const buffer = root.listBuffers()[0]!
const info = JSON.parse(readFileSync(bonesFile, 'utf8')) as Record<string, BoneInfo>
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
const inverse = new Float32Array(names.length * 16)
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
  for (const bone of names) write(bone, 'rotation', poses.map((turns) => { const own = turns[bone]; return Array.isArray(own) ? turn(own) : [0, 0, 0, 1] }))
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

clip('idle', 3.2, 32, (t) => ({
  Hips: [0, 0, wave(t) * 2], Spine: [wave(t, 2) * 1.2, wave(t) * 2, 0], Chest: [wave(t, 2, 0.1) * 1.2, wave(t, 1, 0.1) * 2, wave(t, 1, 0.5) * 2],
  Neck: [wave(t, 2, 0.2) * 3, wave(t, 1, 0.2) * 8, 0], Head: [wave(t, 9) * 1.6 * (0.6 + 0.4 * wave(t)), wave(t, 1, 0.3) * 6, wave(t, 1, 0.25) * 5],
  Tail1: [0, wave(t) * 14, 0], Tail2: [0, wave(t, 1, -0.12) * 20, 0], Tail3: [0, wave(t, 1, -0.24) * 26, 0],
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
// Rears up, and comes down with the teeth at the middle.
clip('bite', 1, 24, (t) => {
  const [rear, snap] = [t < 0.6 ? peak(t / 0.6, 0.55) : 0, t > 0.3 ? peak((t - 0.3) / 0.7, 0.3) : 0]
  return {
    lift: { up: rear * 0.05 }, Hips: [-rear * 26 + snap * 5, 0, 0], Spine: [-rear * 12 + snap * 5, 0, 0], Chest: [-rear * 8 + snap * 4, 0, 0], Neck: [-rear * 16 + snap * 16, 0, 0], Head: [rear * 10 - snap * 14, 0, snap * 14],
    LeftArm: [-rear * 40 - snap * 14, 0, 0], RightArm: [-rear * 28 - snap * 14, 0, 0], LeftForeArm: [-rear * 30, 0, 0], RightForeArm: [-rear * 24, 0, 0], LeftHand: [rear * 50, 0, 0], RightHand: [rear * 46, 0, 0],
    LeftLeg: [rear * 26 - snap * 5, 0, 0], RightLeg: [rear * 26 - snap * 5, 0, 0], Tail1: [rear * 24, 0, 0], Tail2: [-rear * 10, snap * 18, 0], Tail3: [-rear * 10, snap * 24, 0],
  }
})
clip('hurt', 1, 18, (t) => {
  const p = peak(t, 0.3)
  return {
    lift: { up: -p * 0.05 }, Hips: [p * 6, p * 10, -p * 12], Spine: [p * 5, p * 10, 0], Chest: [p * 4, p * 12, 0], Neck: [-p * 14, p * 22, 0], Head: [-p * 16, p * 12, p * 18],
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
