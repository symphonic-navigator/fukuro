// Hangs loose bones onto each other. Skeletons from Blender's Rigify come as a flat heap: arms, legs and shoulders do not hang on the
// spine, they are only moved along with it. The engine turns bones and moves nothing but the hips, so everything has to hang on them.
// node tools/hang-bones.ts <in.glb> <out.glb> <size of pictures> <hips> <loose bone>=<bone it hangs on> …
// `*` in place of a loose bone: all that are not named. Clips are worked out anew, the mesh stays as it is.
import { NodeIO, type Document, type Node as Bone } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, quantize, resample, textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'
import { Matrix4, Quaternion, Vector3 } from 'three'

type Turn = [number, number, number, number]
type Place = [number, number, number]
const matrixOf = (bone: Bone, turn: Turn = bone.getRotation(), place: Place = bone.getTranslation()): Matrix4 =>
  new Matrix4().compose(new Vector3(...place), new Quaternion(...turn), new Vector3(...bone.getScale()))

/** `onto` says for each loose bone where it goes; "*" stands for all others. */
export function hangBones(document: Document, hips: string, onto: Record<string, string>): void {
  const root = document.getRoot()
  const joints = new Set(root.listSkins().flatMap((skin) => skin.listJoints()))
  const named = new Map([...joints].map((bone) => [bone.getName(), bone]))
  const find = (name: string): Bone => { const bone = named.get(name); if (!bone) throw new Error(`there is no bone "${name}". There are: ${[...named.keys()].join(', ')}`); return bone }
  for (const name of [hips, ...Object.values(onto), ...Object.keys(onto).filter((it) => it !== '*')]) find(name)
  const over = (bone: Bone): Bone | null => { const up = bone.getParentNode(); return up && joints.has(up) ? up : null }
  const before = new Map([...joints].map((bone) => [bone, over(bone)]))
  const after = new Map([...before].map(([bone, up]) => {
    if (up || bone.getName() === hips) return [bone, up] as const
    const goal = onto[bone.getName()] ?? onto['*']
    if (!goal) throw new Error(`"${bone.getName()}" hangs on nothing. Say where it goes`)
    return [bone, find(goal)] as const
  }))
  for (const bone of joints) for (let [up, steps] = [after.get(bone) ?? null, 0]; up; up = after.get(up) ?? null) if (++steps > joints.size) throw new Error(`"${bone.getName()}" hangs on itself`)

  /** Where every bone is, seen from what all of them stood on, if each is placed like this. */
  const whole = (own: (bone: Bone) => Matrix4) => {
    const known = new Map<Bone, Matrix4>()
    const at = (bone: Bone): Matrix4 => {
      let found = known.get(bone)
      if (!found) { const up = before.get(bone); known.set(bone, (found = up ? at(up).clone().multiply(own(bone)) : own(bone))) }
      return found
    }
    return at
  }
  const local = (bone: Bone, at: (bone: Bone) => Matrix4) => {
    const up = after.get(bone)
    const [place, turn, size] = [new Vector3(), new Quaternion(), new Vector3()]
    ;(up ? at(up).clone().invert().multiply(at(bone)) : at(bone).clone()).decompose(place, turn, size)
    return { place, turn, size }
  }
  const moved = [...joints].filter((bone) => before.get(bone) !== after.get(bone))
  const buffer = root.listBuffers()[0]!
  for (const clip of root.listAnimations()) {
    const [turns, places] = [new Map<Bone, (t: number) => Turn>(), new Map<Bone, (t: number) => Place>()]
    const times = new Set<number>()
    for (const channel of clip.listChannels()) {
      const [bone, path, sampler] = [channel.getTargetNode()!, channel.getTargetPath(), channel.getSampler()!]
      const [when, values] = [sampler.getInput()!.getArray()!, sampler.getOutput()!]
      if (path !== 'rotation' && path !== 'translation') continue
      for (const t of when) times.add(t)
      const read = (t: number): number[] => {
        let i = 0
        while (i < when.length - 2 && when[i + 1]! <= t) i++
        const share = when.length < 2 ? 0 : Math.min(1, Math.max(0, (t - when[i]!) / (when[i + 1]! - when[i]!)))
        const [a, b] = [values.getElement(i, [] as number[]), values.getElement(Math.min(i + 1, when.length - 1), [] as number[])]
        return path === 'rotation' ? new Quaternion(...(a as Turn)).slerp(new Quaternion(...(b as Turn)), share).toArray() : a.map((it, k) => it + (b[k]! - it) * share)
      }
      if (path === 'rotation') turns.set(bone, read as (t: number) => Turn)
      else places.set(bone, read as (t: number) => Place)
    }
    const line = [...times].sort((a, b) => a - b)
    const tracks = new Map(moved.map((bone) => [bone, [] as number[]]))
    for (const t of line) {
      const at = whole((bone) => matrixOf(bone, turns.get(bone)?.(t), places.get(bone)?.(t)))
      for (const [bone, track] of tracks) track.push(...local(bone, at).turn.toArray())
    }
    for (const channel of clip.listChannels()) {
      const bone = channel.getTargetNode()!
      // Bones keep their length: only the hips move, everything else turns.
      if (channel.getTargetPath() === 'scale' || (channel.getTargetPath() === 'translation' && bone.getName() !== hips) || tracks.has(bone)) channel.dispose()
    }
    const input = document.createAccessor().setType('SCALAR').setArray(new Float32Array(line)).setBuffer(buffer)
    for (const [bone, track] of tracks) {
      const sampler = document.createAnimationSampler().setInput(input).setOutput(document.createAccessor().setType('VEC4').setArray(new Float32Array(track)).setBuffer(buffer))
      clip.addSampler(sampler).addChannel(document.createAnimationChannel().setTargetNode(bone).setTargetPath('rotation').setSampler(sampler))
    }
  }
  const rest = whole((bone) => matrixOf(bone))
  const now = new Map(moved.map((bone) => [bone, local(bone, rest)]))
  for (const [bone, { place, turn, size }] of now) {
    after.get(bone)!.addChild(bone)
    bone.setTranslation(place.toArray()).setRotation(turn.toArray()).setScale(size.toArray())
  }
}

if (import.meta.main) {
  const [from, to, size, hips, ...pairs] = process.argv.slice(2)
  if (!from || !to || !size || !hips) throw new Error('node tools/hang-bones.ts <in.glb> <out.glb> <size of pictures> <hips> <loose bone>=<bone it hangs on> …')
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const document = await io.read(from)
  hangBones(document, hips, Object.fromEntries(pairs.map((pair) => pair.split('=') as [string, string])))
  await document.transform(textureCompress({ encoder: sharp, slots: /^(?!emissive)/, targetFormat: 'jpeg', resize: [Number(size), Number(size)], quality: 88 }), resample(), dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }))
  await io.write(to, document)
}
