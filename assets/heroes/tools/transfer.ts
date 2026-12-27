// A clip made for one body, given to another one. Both skeletons have the same names for their bones, but other lengths and another way to stand.
import type { Animation, Node as Bone } from '@gltf-transform/core'
import { Matrix4, Quaternion, Vector3 } from 'three'

/** These point where they pointed in the clip. Everything else, such as the back and the feet, turns as far as it turned there. */
const LIMB = /Arm|Hand|Leg/
const STEP = 1 / 30

export interface Turned { bone: string; path: 'rotation' | 'translation'; times: Float32Array; values: Float32Array }
type Vec = [number, number, number]
type Quat = [number, number, number, number]

const worldTurn = (bone: Bone): Quaternion => {
  const turn = new Quaternion()
  new Matrix4().fromArray(bone.getWorldMatrix()).decompose(new Vector3(), turn, new Vector3())
  return turn
}
const parentOf = (bone: Bone): Bone | null => bone.getParentNode()
/** Where a bone points: along its y, to the next one. */
const points = (turn: Quaternion) => new Vector3(0, 1, 0).applyQuaternion(turn)

/** True if both stand the same way, so that a clip can be used as it is. */
export function sameBody(from: ReadonlyMap<string, Bone>, to: ReadonlyMap<string, Bone>): boolean {
  for (const [name, bone] of from) {
    const other = to.get(name)
    if (!other) continue
    if (new Vector3(...bone.getTranslation() as Vec).distanceTo(new Vector3(...other.getTranslation() as Vec)) > 1e-3) return false
    if (new Quaternion(...bone.getRotation() as Quat).angleTo(new Quaternion(...other.getRotation() as Quat)) > 1e-2) return false
  }
  return true
}

/** The clip as the body in `to` would do it. The bones of `from` are left as they are. */
export function transfer(clip: Animation, from: ReadonlyMap<string, Bone>, to: ReadonlyMap<string, Bone>, hips = 'Hips'): Turned[] {
  const channels = new Map<string, ReturnType<typeof reader>>()
  let duration = 0
  for (const channel of clip.listChannels()) {
    const [bone, path, sampler] = [channel.getTargetNode()!.getName(), channel.getTargetPath(), channel.getSampler()!]
    if (path !== 'rotation' && !(path === 'translation' && bone === hips)) continue
    channels.set(`${bone}.${path}`, reader(sampler.getInput()!.getArray()!, (i) => sampler.getOutput()!.getElement(i, []), path === 'rotation'))
    duration = Math.max(duration, sampler.getInput()!.getMax([])[0]!)
  }
  const count = Math.max(2, Math.round(duration / STEP) + 1)
  const times = Float32Array.from({ length: count }, (_, i) => (i / (count - 1)) * duration)
  const joints = [...to].filter(([name]) => from.has(name) && channels.has(`${name}.rotation`)).sort(([, a], [, b]) => depth(a) - depth(b))
  const rest = new Map(joints.map(([name, bone]) => {
    const [source, own] = [worldTurn(from.get(name)!), worldTurn(bone)]
    const lean = LIMB.test(name) ? new Quaternion().setFromUnitVectors(points(own), points(source)) : new Quaternion()
    // How this body's bone lies when the other body's bone lies at `source`.
    return [name, source.clone().invert().multiply(lean).multiply(own)] as const
  }))
  const out = new Map(joints.map(([name]) => [name, new Float32Array(count * 4)]))
  times.forEach((t, i) => {
    const [theirs, ours] = [new Map<Bone, Quaternion>(), new Map<Bone, Quaternion>()]
    const sourceWorld = (bone: Bone): Quaternion => {
      const known = theirs.get(bone)
      if (known) return known
      const parent = parentOf(bone)
      const local = channels.get(`${bone.getName()}.rotation`)?.(t) ?? bone.getRotation()
      const world = (parent ? sourceWorld(parent).clone() : new Quaternion()).multiply(new Quaternion(...local as Quat)).normalize()
      theirs.set(bone, world)
      return world
    }
    const ownWorld = (bone: Bone): Quaternion => ours.get(bone) ?? (parentOf(bone) ? ownWorld(parentOf(bone)!).clone() : new Quaternion()).multiply(new Quaternion(...bone.getRotation() as Quat))
    let last: Quaternion
    for (const [name, bone] of joints) {
      const world = sourceWorld(from.get(name)!).clone().multiply(rest.get(name)!).normalize()
      const parent = parentOf(bone)
      const local = (parent ? ownWorld(parent).clone() : new Quaternion()).invert().multiply(world).normalize()
      ours.set(bone, world)
      const values = out.get(name)!
      last = new Quaternion().fromArray(values, Math.max(0, i - 1) * 4)
      if (i > 0 && last.dot(local) < 0) local.set(-local.x, -local.y, -local.z, -local.w)
      local.toArray(values, i * 4)
    }
  })
  const result: Turned[] = [...out].map(([bone, values]) => ({ bone, path: 'rotation', times, values }))
  const move = channels.get(`${hips}.translation`)
  if (move && from.has(hips) && to.has(hips)) {
    const [there, here] = [new Vector3(...from.get(hips)!.getTranslation() as Vec), new Vector3(...to.get(hips)!.getTranslation() as Vec)]
    const share = here.length() / there.length()
    const values = new Float32Array(count * 3)
    times.forEach((t, i) => { new Vector3(...move(t) as Vec).multiplyScalar(share).toArray(values, i * 3) })
    result.push({ bone: hips, path: 'translation', times, values })
  }
  return result
}
const depth = (bone: Bone): number => { const parent = parentOf(bone); return parent ? depth(parent) + 1 : 0 }
function reader(times: ArrayLike<number>, value: (i: number) => number[], turns: boolean) {
  return (t: number): number[] => {
    let next = 0
    while (next < times.length && times[next]! < t) next++
    if (next === 0) return value(0)
    if (next === times.length) return value(times.length - 1)
    const share = (t - times[next - 1]!) / (times[next]! - times[next - 1]!)
    const [a, b] = [value(next - 1), value(next)]
    if (turns) return new Quaternion(...a as Quat).slerp(new Quaternion(...b as Quat), share).toArray()
    return a.map((n, k) => n + (b[k]! - n) * share)
  }
}

/** The clip for a body whose bones are all unturned at rest, given by where they are. Hips move in shares of their own height. */
export function toStill(clip: Animation, from: ReadonlyMap<string, Bone>, joints: Readonly<Record<string, Vec>>, hips = 'Hips'): { seconds: number; times: Float32Array; turns: Map<string, Float32Array>; hips: Float32Array } {
  const channels = new Map<string, ReturnType<typeof reader>>()
  let seconds = 0
  for (const channel of clip.listChannels()) {
    const [bone, path, sampler] = [channel.getTargetNode()!.getName(), channel.getTargetPath(), channel.getSampler()!]
    if (path !== 'rotation' && !(path === 'translation' && bone === hips)) continue
    channels.set(`${bone}.${path}`, reader(sampler.getInput()!.getArray()!, (i) => sampler.getOutput()!.getElement(i, []), path === 'rotation'))
    seconds = Math.max(seconds, sampler.getInput()!.getMax([])[0]!)
  }
  const count = Math.max(2, Math.round(seconds / STEP) + 1)
  const times = Float32Array.from({ length: count }, (_, i) => (i / (count - 1)) * seconds)
  const order = [...from].filter(([name]) => joints[name]).sort(([, a], [, b]) => depth(a) - depth(b))
  const next: Record<string, string> = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' }
  const leans = new Map(order.map(([name, bone]) => {
    const [, side, part] = /^(Left|Right)(\w+)$/.exec(name) ?? []
    const child = part && next[part] ? `${side}${next[part]}` : null
    // A hand goes on where its forearm points.
    const [start, end] = child ? [name, child] : part === 'Hand' ? [`${side}ForeArm`, name] : [null, null]
    if (!start || !end) return [name, new Quaternion()] as const
    const [theirs, ours] = [points(worldTurn(from.get(start)!)), new Vector3(...joints[end]!).sub(new Vector3(...joints[start]!)).normalize()]
    return [name, new Quaternion().setFromUnitVectors(ours, theirs).normalize()] as const
  }))
  const turns = new Map(order.map(([name]) => [name, new Float32Array(count * 4)]))
  const height = new Vector3().fromArray(from.get(hips)!.getWorldTranslation()).y
  const move = new Float32Array(count * 3)
  times.forEach((t, i) => {
    const [theirs, ours] = [new Map<Bone, Quaternion>(), new Map<string, Quaternion>()]
    const world = (bone: Bone): Quaternion => {
      const known = theirs.get(bone)
      if (known) return known
      const parent = parentOf(bone)
      const local = channels.get(`${bone.getName()}.rotation`)?.(t) ?? bone.getRotation()
      const turn = (parent ? world(parent).clone() : new Quaternion()).multiply(new Quaternion(...local as Quat)).normalize()
      theirs.set(bone, turn)
      return turn
    }
    for (const [name, bone] of order) {
      const turn = world(bone).clone().multiply(worldTurn(bone).invert()).multiply(leans.get(name)!).normalize()
      ours.set(name, turn)
      let above = parentOf(bone)
      while (above && !ours.has(above.getName())) above = parentOf(above)
      const local = (above ? ours.get(above.getName())!.clone().invert() : new Quaternion()).multiply(turn).normalize()
      const values = turns.get(name)!
      if (i > 0 && new Quaternion().fromArray(values, (i - 1) * 4).dot(local) < 0) local.set(-local.x, -local.y, -local.z, -local.w)
      local.toArray(values, i * 4)
    }
    const at = channels.get(`${hips}.translation`)?.(t)
    // Over the ground the stage moves the figure, so only this matters: how high the hips are, compared to standing still.
    new Vector3(...(at ?? from.get(hips)!.getTranslation()) as Vec).multiplyScalar(1 / height).toArray(move, i * 3)
  })
  return { seconds, times, turns, hips: move }
}
