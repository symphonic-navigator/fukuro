// Figures from model files: a skinned mesh with clips, moved by the same poses as the figures built by code.
import { AnimationClip, Group, MathUtils, Matrix4, Mesh, MeshStandardMaterial, MeshStandardNodeMaterial, Object3D, Quaternion, QuaternionKeyframeTrack, SkinnedMesh, Vector3, type Interpolant, type Material } from 'three/webgpu'
import { abs, dot, float, max, mix, normalView, normalWorld, normalize, positionView, texture, vec3, vertexColor } from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { LASTING, type Figure, type PoseName } from './catalog.ts'
import { dissolving, landGlow, landGlowFrom } from './shared.ts'

/** Which piece of which clip a pose is, in seconds. A blow lands at `hit`, halfway through the pose. */
export interface ClipUse { clip: string; from?: number; hit?: number; to?: number; /** Plays this much faster. */ rate?: number }
export interface ModelInfo {
  /** Height the figure gets, in units. */
  height: number
  /** Which way it falls when it goes down. Beasts fall on their side. */
  falls?: 'back' | 'side'
  poses: Partial<Record<PoseName, ClipUse>> & { idle: ClipUse }
  /** How long poses take, in seconds. */
  seconds?: Partial<Record<PoseName, number>>
  /** Names of the bones that hold things, and the one that carries the body. */
  bones: { hips: string; right: string; left: string; feet?: [string, string] }
  /** Where things lie in the hands, measured on the model as it stands in the file. Without it: at the wrist. */
  grips?: { right: Grip; left: Grip }
  /** Where a long weapon points while its owner walks, or it would swing with the arm. */
  carry?: Triple
}
/** A place, where a thing held there points, and where the edge of a blade looks. */
export interface Grip { at: Triple; up: Triple; edge: Triple }
type Triple = [number, number, number]
interface Sampled { duration: number; tracks: { bone: string; turn: Interpolant }[]; hips: Interpolant | null; /** Where the hips belong so that the feet stand around the middle. */ stand?: Vector3 }
export interface Model { scene: Object3D; scale: number; clips: Map<string, Sampled>; info: ModelInfo; /** Grips as seen from their bones. */ grips: { right: Matrix4; left: Matrix4 } }

export function clipTime(use: ClipUse, duration: number, name: PoseName, t: number): number {
  const { from = 0, to = duration, rate = 1 } = use
  if (LASTING.has(name)) return from + ((t * rate) % (to - from))
  const hit = use.hit ?? (from + to) / 2
  const at = Math.min(1, Math.max(0, t))
  return at < 0.5 ? from + (hit - from) * at * 2 : hit + (to - hit) * (at - 0.5) * 2
}

/** Reads a .glb. Pictures in it are decoded without the network, so it also works in a page that may not fetch. */
export async function readModel(bytes: ArrayBuffer, info: ModelInfo): Promise<Model> {
  // The loader asks once, at the start, how to decode pictures. Bitmaps would be fetched, plain images are not.
  const bitmap = globalThis.createImageBitmap
  Object.assign(globalThis, { createImageBitmap: undefined })
  const reading = new GLTFLoader().parseAsync(bytes, '')
  Object.assign(globalThis, { createImageBitmap: bitmap })
  const { scene, animations } = await reading
  return modelOf(scene, animations, info)
}
export function modelOf(scene: Object3D, animations: AnimationClip[], info: ModelInfo): Model {
  let [low, high] = [Infinity, -Infinity]
  scene.updateMatrixWorld(true)
  scene.traverse((child) => {
    if (!(child instanceof Mesh)) return
    child.geometry.userData['shared'] = true
    child.material = figureSkin(child.material as Material)
    // The bounding box of a skinned mesh follows its bones, so measure the points themselves.
    const [at, place] = [new Vector3(), child.geometry.getAttribute('position')]
    for (let i = 0; i < place.count; i++) {
      at.fromBufferAttribute(place, i)
      if (child instanceof SkinnedMesh) child.applyBoneTransform(i, at)
      at.applyMatrix4(child.matrixWorld)
      low = Math.min(low, at.y)
      high = Math.max(high, at.y)
    }
  })
  for (const bone of Object.values(info.bones).flat()) if (!scene.getObjectByName(bone)) throw new Error(`the model has no bone "${bone}"`)
  const clips = new Map(animations.map((clip) => [clip.name, sampled(clip, info.bones.hips)]))
  for (const use of Object.values(info.poses)) if (!clips.has(use.clip)) throw new Error(`the model has no clip "${use.clip}"`)
  if (info.bones.feet) for (const [name, use] of Object.entries(info.poses)) {
    if (name !== 'walk') clips.get(use.clip)!.stand = standOn(clone(scene), clips.get(use.clip)!, use.from ?? 0, info.bones)
  }
  const grip = (hand: 'right' | 'left') => {
    const own = info.grips?.[hand]
    if (!own) return new Matrix4()
    const [up, edge] = [new Vector3(...own.up).normalize(), new Vector3(...own.edge)]
    return upright(up, edge).setPosition(...own.at).premultiply(scene.getObjectByName(info.bones[hand])!.matrixWorld.clone().invert())
  }
  return { scene, scale: info.height / (high - low), clips, info, grips: { right: grip('right'), left: grip('left') } }
}
/** Takes the pose at a moment and measures how far the feet are from under the hips. */
function standOn(scene: Object3D, clip: Sampled, at: number, { hips: name, feet = ['', ''] }: ModelInfo['bones']): Vector3 {
  for (const { bone, turn } of clip.tracks) scene.getObjectByName(bone)?.quaternion.fromArray(turn.evaluate(at) as unknown as number[])
  scene.updateMatrixWorld(true)
  const hips = scene.getObjectByName(name)!
  const middle = new Vector3()
  for (const foot of feet) middle.addScaledVector(new Vector3().setFromMatrixPosition(scene.getObjectByName(foot)!.matrixWorld), 0.5)
  return hips.position.clone().sub(hips.parent!.worldToLocal(middle))
}
/** Turned so that y goes along `up` and x as near as possible along `edge`. */
function upright(up: Vector3, edge: Vector3): Matrix4 {
  const side = new Vector3().crossVectors(edge, up).normalize()
  return new Matrix4().makeBasis(new Vector3().crossVectors(up, side), up, side)
}
function sampled(clip: AnimationClip, hips: string): Sampled {
  const result: Sampled = { duration: clip.duration, tracks: [], hips: null }
  for (const track of clip.tracks) {
    const [bone, what] = [track.name.slice(0, track.name.lastIndexOf('.')), track.name.slice(track.name.lastIndexOf('.') + 1)]
    const make = () => (track as unknown as { createInterpolant(): Interpolant }).createInterpolant()
    if (track instanceof QuaternionKeyframeTrack) result.tracks.push({ bone, turn: make() })
    else if (what === 'position' && bone === hips) result.hips = make()
  }
  return result
}

/** The material of the file, with what all figures have: a bright edge, the light of the landscape, and dissolving. */
function figureSkin(old: Material): MeshStandardNodeMaterial {
  const from = old as MeshStandardMaterial
  const material = new MeshStandardNodeMaterial({
    map: from.map, normalMap: from.normalMap, roughnessMap: from.roughnessMap, metalnessMap: from.metalnessMap, color: from.color, roughness: from.roughness, metalness: from.metalness,
    side: from.side, vertexColors: from.vertexColors,
  })
  const color = (from.map ? texture(from.map).rgb : from.vertexColors ? vertexColor().rgb : vec3(1)).mul(vec3(from.color.r, from.color.g, from.color.b))
  const rim = float(1).sub(abs(dot(normalView, normalize(positionView)))).pow(3)
  // A cave has no sky for metal to mirror, so a little of its own color stands in for it.
  material.emissiveNode = color.mul(0.07).add(mix(color, vec3(0.5), 0.15).mul(rim).mul(0.3))
    .add(color.mul(landGlow).mul(max(dot(normalWorld, landGlowFrom), 0).mul(0.8).add(0.2)))
  return dissolving(material)
}

const BLEND = 0.16
/** A new figure from the model. `right` and `left` are what it holds: grip at the origin, pointing up (+y). */
export function modelFigure(model: Model, held: { right?: Object3D | null; left?: Object3D | null; both?: boolean } = {}, size = 1): Figure {
  const { info } = model
  const object = new Group()
  const body = clone(model.scene)
  const scale = model.scale * size
  const figureHeight = info.height * size
  body.scale.multiplyScalar(scale)
  object.add(body)
  body.traverse((child) => { if (child instanceof SkinnedMesh) child.frustumCulled = false })
  const bone = (name: string) => body.getObjectByName(name)!
  const [hips, right, left] = [bone(info.bones.hips), bone(info.bones.right), bone(info.bones.left)]
  const bones = new Map<string, Object3D>()
  for (const { tracks } of model.clips.values()) for (const { bone: name } of tracks) {
    const found = body.getObjectByName(name)
    if (found) bones.set(name, found)
  }
  const start = hips.position.clone()
  for (const thing of [held.right, held.left]) if (thing) object.add(thing)

  // When the pose changes, the bones glide from where they were.
  let [last, since]: [PoseName | null, number] = [null, 0]
  const before = new Map<Object3D, Quaternion>()
  const hipsBefore = new Vector3()
  const [turn, place] = [new Quaternion(), new Vector3()]
  const [inverse, atRight, atLeft] = [new Matrix4(), new Matrix4(), new Matrix4()]
  const carry = held.both && info.carry ? new Vector3(...info.carry).normalize() : null
  /** How far the weapon has gone over to being carried, and how far it was when the pose changed. */
  let [carried, carriedBefore] = [0, 0]
  const holdThings = () => {
    object.updateMatrixWorld(true)
    inverse.copy(object.matrixWorld).invert()
    atRight.multiplyMatrices(inverse, right.matrixWorld).multiply(model.grips.right)
    atLeft.multiplyMatrices(inverse, left.matrixWorld).multiply(model.grips.left)
    for (const [thing, at] of [[held.right, atRight], [held.left, atLeft]] as const) {
      if (!thing) continue
      thing.position.setFromMatrixPosition(at)
      const up = new Vector3().setFromMatrixColumn(at, 1).normalize()
      if (held.both) {
        // With both hands on it, a weapon lies along the line through them.
        const line = thing.position.clone().sub(place.setFromMatrixPosition(thing === held.right ? atLeft : atRight))
        const far = line.length() / figureHeight
        const together = 1 - MathUtils.smoothstep(far, 0.14, 0.26)
        if (far > 0.02 && line.dot(up) > 0) up.lerp(line.normalize(), together).normalize()
      }
      if (carry && carried > 0) up.lerp(carry, carried).normalize()
      thing.quaternion.setFromRotationMatrix(upright(up, new Vector3().setFromMatrixColumn(at, 0)))
    }
  }
  return {
    object,
    height: figureHeight,
    ...(info.seconds ? { seconds: info.seconds } : {}),
    ...(info.falls ? { falls: info.falls } : {}),
    pose(name, t) {
      const use = info.poses[name] ?? info.poses.idle
      const clip = model.clips.get(use.clip)!
      const seconds = LASTING.has(name) ? t : t * (info.seconds?.[name] ?? 0.5)
      if (name !== last || seconds < since) {
        if (last !== null) {
          for (const joint of bones.values()) before.set(joint, joint.quaternion.clone())
          hipsBefore.copy(hips.position)
          carriedBefore = carried
        }
        ;[last, since] = [name, seconds]
      }
      const share = before.size === 0 ? 1 : Math.min(1, (seconds - since) / BLEND)
      carried = MathUtils.lerp(carriedBefore, name === 'walk' ? 1 : 0, share)
      const at = clipTime(use, clip.duration, info.poses[name] ? name : 'idle', t)
      for (const track of clip.tracks) {
        const joint = bones.get(track.bone)
        if (!joint) continue
        turn.fromArray(track.turn.evaluate(at) as unknown as number[])
        const old = before.get(joint)
        if (share < 1 && old) joint.quaternion.copy(old).slerp(turn, share)
        else joint.quaternion.copy(turn)
      }
      if (clip.hips) {
        // Only up and down: the stage moves the figure over the ground.
        place.fromArray(clip.hips.evaluate(at) as unknown as number[])
        place.set((clip.stand ?? start).x, place.y, (clip.stand ?? start).z)
        if (share < 1) place.lerpVectors(hipsBefore, place, share)
        hips.position.copy(place)
      }
      if (held.right || held.left) holdThings()
    },
  }
}
