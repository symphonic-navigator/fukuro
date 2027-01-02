// Figures from model files: a skinned mesh with clips, moved by the same poses as the figures built by code.
import { AnimationClip, Color, Group, LoadingManager, MathUtils, Matrix4, Mesh, MeshStandardMaterial, MeshStandardNodeMaterial, NoColorSpace, Object3D, Quaternion, QuaternionKeyframeTrack, SkinnedMesh, Vector3, VectorKeyframeTrack, type Interpolant, type Material, type Node } from 'three/webgpu'
import { dot, float, max, mix, normalize, smoothstep, texture, uniform, vec3, vertexColor } from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
// The usual decoder is WebAssembly, which neither the sandbox of a finished game nor every page that takes one allows. This one is plain script. The package does not offer it by name.
// @ts-expect-error It has no types.
import { MeshoptDecoder } from '../node_modules/meshoptimizer/meshopt_decoder_reference.js'
import type { Baked, Mover, Stance } from '@fukuro/movement'
import { LASTING, type Figure, type FigureAsset, type PoseName, type Sitting } from './catalog.ts'
import { treadOf, type Tread } from './steps.ts'
import { landLight, RealMaterial } from './real.ts'
import { dissolving, figureGlow } from './shared.ts'

/** Which piece of which clip a pose is, in seconds. A blow lands at `hit`, halfway through the pose. */
export interface ClipUse { clip: string; from?: number; hit?: number; to?: number; /** Plays this much faster. */ rate?: number }
export interface ModelInfo {
  /** Height the figure gets, in units. */
  height: number
  /** Which way it falls when it goes down. Beasts fall on their side. */
  falls?: 'back' | 'side'
  poses: Partial<Record<PoseName, ClipUse>> & { idle: ClipUse }
  /** Clips that no pose plays by itself. A look can put them in the place of a pose: `clips: { bite: lick }`. */
  more?: Record<string, ClipUse>
  /** In every clip the body goes where the clip says, also forward and to the side: lunges, and bodies that sway over feet that stand still. Without it only up and down. */
  sways?: boolean
  /** How long poses take, in seconds. With one for `fall` it goes down as its clip says, and not as a stiff body. */
  seconds?: Partial<Record<PoseName, number>>
  /** Names of the bones that hold things, and the one that carries the body. */
  bones: { hips: string; right: string; left: string; feet?: [string, string]; /** Thigh, shin and foot of each leg, and upper arm, forearm and hand of each arm. Whoever has them can sit. */ legs?: Triad[]; arms?: Triad[] }
  /** Where things lie in the hands, measured on the model as it stands in the file. Without it: at the wrist. */
  grips?: { right: Grip; left: Grip }
  /** The colors of hair, skin and cloth in the picture itself, if the file says where they are (`assets/heroes/tools/mask.ts`). Only then they can get others. */
  own?: Record<Part, string>
  /** Made like a photograph: no bright edge and no glow of its own, soft corners from the file, and skin that light goes into.
   *  Skin is where the picture of the colors has an alpha of 1; everything else has less than a half. */
  real?: boolean
  /** Where a long weapon points while its owner walks, or it would swing with the arm. */
  carry?: Triple
  /** The file has a picture of what gives light by itself, such as embers or eyes (`emissiveTexture`): how bright that is. 1 is as in the picture. */
  glows?: number
}
/** What of a figure can have another color. */
export type Part = 'hair' | 'skin' | 'cloth'
export type Tints = Partial<Record<Part, string>>
/** A place, where a thing held there points, and where the edge of a blade looks. */
export interface Grip { at: Triple; up: Triple; edge: Triple }
type Triple = [number, number, number]
type Triad = [string, string, string]
export interface Sampled { duration: number; tracks: { bone: string; turn: Interpolant }[]; hips: Interpolant | null; /** The most usual pose of the clip, by bone. */ middle?: Map<string, Quaternion>; /** Where the hips belong so that the feet stand around the middle. */ stand?: Vector3; /** From the workshop: the hips go where it says, and nobody lets the arms hang on top of it. */ whole?: true }
export interface Model { scene: Object3D; scale: number; /** How far the file has to go up to stand on the ground, in its own units. */ lift: number; clips: Map<string, Sampled>; info: ModelInfo; /** Grips as seen from their bones. */ grips: { right: Matrix4; left: Matrix4 }; /** The materials of the file that can get other colors, by mesh, and those made of them. */ files: Map<string, Material>; tinted: Map<string, Material> }

export function clipTime(use: ClipUse, duration: number, name: PoseName, t: number): number {
  const { from = 0, to = duration, rate = 1 } = use
  if (LASTING.has(name)) return from + ((t * rate) % (to - from))
  const hit = use.hit ?? (from + to) / 2
  const at = Math.min(1, Math.max(0, t))
  return at < 0.5 ? from + (hit - from) * at * 2 : hit + (to - hit) * (at - 0.5) * 2
}

let line: Promise<unknown> = Promise.resolve()
/** One after the other, and once more if something got lost on the way: browsers drop pictures when many large ones are decoded at once. After `tries` it takes what there is. */
export function carefully<T>(read: (lost: () => void) => Promise<T>, tries = 4, rest = 400): Promise<T> {
  const mine = line.then(async () => {
    for (let i = 1; ; i++) {
      let complete = true
      const result = await read(() => { complete = false })
      if (complete || i >= tries) return result
      await new Promise((go) => setTimeout(go, rest * i))
    }
  })
  line = mine.catch(() => {})
  return mine
}
/** What is in a .glb. Pictures in it are decoded without the network, so it also works in a page that may not fetch. */
export function readGlb(bytes: ArrayBuffer): Promise<{ scene: Object3D; animations: AnimationClip[] }> {
  return carefully(async (lost) => {
    const manager = new LoadingManager()
    manager.onError = lost
    // The loader asks once, at the start, how to decode pictures. Bitmaps would be fetched, plain images are not.
    const bitmap = globalThis.createImageBitmap
    Object.assign(globalThis, { createImageBitmap: undefined })
    const reading = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '')
    Object.assign(globalThis, { createImageBitmap: bitmap })
    const { scene, animations } = await reading
    return { scene, animations }
  })
}
export async function readModel(bytes: ArrayBuffer, info: ModelInfo): Promise<Model> {
  const { scene, animations } = await readGlb(bytes)
  return modelOf(scene, animations, info)
}
export function modelOf(scene: Object3D, animations: AnimationClip[], info: ModelInfo): Model {
  let [low, high] = [Infinity, -Infinity]
  const files = new Map<string, Material>()
  scene.updateMatrixWorld(true)
  scene.traverse((child) => {
    if (!(child instanceof Mesh)) return
    child.geometry.userData['shared'] = true
    const old = child.material as MeshStandardMaterial
    child.material = info.real ? realSkin(old, info.glows) : figureSkin(old, undefined, {}, info.glows)
    if (info.own && old.emissiveMap) files.set(child.name, old)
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
  for (const bone of Object.values(info.bones).flat(2)) if (!scene.getObjectByName(bone)) throw new Error(`the model has no bone "${bone}"`)
  const clips = new Map(animations.map((clip) => [clip.name, sampled(clip, info.bones.hips)]))
  for (const use of [...Object.values(info.poses), ...Object.values(info.more ?? {})]) if (!clips.has(use.clip)) throw new Error(`the model has no clip "${use.clip}"`)
  if (info.sways) for (const clip of clips.values()) clip.whole = true
  else if (info.bones.feet) for (const [name, use] of Object.entries(info.poses)) {
    if (name !== 'walk' && name !== 'run') clips.get(use.clip)!.stand = standOn(clone(scene), clips.get(use.clip)!, use.from ?? 0, info.bones)
  }
  const grip = (hand: 'right' | 'left') => {
    const own = info.grips?.[hand]
    if (!own) return new Matrix4()
    const [up, edge] = [new Vector3(...own.up).normalize(), new Vector3(...own.edge)]
    return upright(up, edge).setPosition(...own.at).premultiply(scene.getObjectByName(info.bones[hand])!.matrixWorld.clone().invert())
  }
  // Services like to put the origin into the middle of the body. A toe that is a little too deep is meant that way.
  const lift = low < -0.05 * (high - low) ? -low : 0
  return { scene, scale: info.height / (high - low), lift, clips, info, grips: { right: grip('right'), left: grip('left') }, files, tinted: new Map() }
}
/** The triangles that move with a bone, three corners each, on the model as it stands in the file. Such as the head, for hair to grow on. */
export function cornersOf(model: Model, bone: string): Vector3[] {
  const corners: Vector3[] = []
  model.scene.updateMatrixWorld(true)
  const top = model.scene.getObjectByName(bone)
  if (!top) return corners
  model.scene.traverse((child) => {
    if (!(child instanceof SkinnedMesh)) return
    const mine = new Set(child.skeleton.bones.flatMap((it, i) => { let up: Object3D | null = it; while (up && up !== top) up = up.parent; return up ? [i] : [] }))
    const [place, joints, weights, index] = [child.geometry.getAttribute('position'), child.geometry.getAttribute('skinIndex'), child.geometry.getAttribute('skinWeight'), child.geometry.getIndex()]
    const moves = (i: number) => [0, 1, 2, 3].reduce((sum, k) => sum + (mine.has(joints.getComponent(i, k)) ? weights.getComponent(i, k) : 0), 0) > 0.5
    const count = index?.count ?? place.count
    for (let f = 0; f < count; f += 3) {
      const three = [0, 1, 2].map((k) => index?.getX(f + k) ?? f + k)
      if (three.every(moves)) for (const i of three) corners.push(child.applyBoneTransform(i, new Vector3().fromBufferAttribute(place, i)).applyMatrix4(child.matrixWorld))
    }
  })
  return corners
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
/** When the feet of a body come down, worked out once for each of its poses. */
const treads = new WeakMap<ModelInfo, Map<PoseName, Tread | null>>()
const LOOKS = 40
/** How high each foot is above the lower one, or above where the ground must be, at moments spread evenly over a piece of a clip. */
function heightsOf(model: Model, clip: Sampled, feet: readonly [string, string], from: number, to: number): number[][] {
  const scene = clone(model.scene)
  const [hips, bones] = [scene.getObjectByName(model.info.bones.hips)!, feet.map((name) => scene.getObjectByName(name)!)]
  const at = new Vector3()
  const moments = Array.from({ length: LOOKS }, (_, i) => {
    const t = from + ((to - from) * i) / LOOKS
    for (const { bone, turn } of clip.tracks) scene.getObjectByName(bone)?.quaternion.fromArray(turn.evaluate(t) as unknown as number[])
    if (clip.hips) hips.position.y = (clip.hips.evaluate(t) as unknown as number[])[1]!
    scene.updateMatrixWorld(true)
    return bones.map((bone) => at.setFromMatrixPosition(bone.matrixWorld).y)
  })
  return feet.map((_, i) => moments.map((it) => it[i]!))
}
/** Turned so that y goes along `up` and x as near as possible along `edge`. */
export function upright(up: Vector3, edge: Vector3): Matrix4 {
  const side = new Vector3().crossVectors(edge, up).normalize()
  return new Matrix4().makeBasis(new Vector3().crossVectors(up, side), up, side)
}
export function sampled(clip: AnimationClip, hips: string): Sampled {
  const result: Sampled = { duration: clip.duration, tracks: [], hips: null }
  for (const track of clip.tracks) {
    const [bone, what] = [track.name.slice(0, track.name.lastIndexOf('.')), track.name.slice(track.name.lastIndexOf('.') + 1)]
    const make = () => (track as unknown as { createInterpolant(): Interpolant }).createInterpolant()
    if (track instanceof QuaternionKeyframeTrack) result.tracks.push({ bone, turn: make() })
    else if (what === 'position' && bone === hips) result.hips = make()
  }
  return result
}
/** A movement from the workshop as a clip, made for one body. */
export function sampledOf({ seconds, times, turns, hips }: Baked): Sampled {
  const make = (track: unknown) => (track as { createInterpolant(): Interpolant }).createInterpolant()
  return {
    duration: seconds, whole: true, hips: make(new VectorKeyframeTrack('Hips.position', times, hips)),
    tracks: Object.entries(turns).map(([bone, values]) => ({ bone, turn: make(new QuaternionKeyframeTrack(`${bone}.quaternion`, times, values)) })),
  }
}
/** The pose of a clip that is most like all its others. The average of them would be none that a body can take. */
function middleOf(clip: Sampled): Map<string, Quaternion> {
  if (clip.middle) return clip.middle
  const poses = Array.from({ length: 24 }, (_, i) => clip.tracks.map(({ turn }) => new Quaternion().fromArray(turn.evaluate((clip.duration * i) / 24) as unknown as number[])))
  const far = (a: Quaternion[], b: Quaternion[]) => a.reduce((sum, turn, i) => sum + turn.angleTo(b[i]!), 0)
  const strange = poses.map((pose) => poses.reduce((sum, other) => sum + far(pose, other), 0))
  const pose = poses[strange.indexOf(Math.min(...strange))]!
  return (clip.middle = new Map(clip.tracks.map(({ bone }, i) => [bone, pose[i]!])))
}

/** The material of the file, with what all figures have: a bright edge, the light of the landscape, and dissolving. */
export function figureSkin(old: Material, own?: Record<Part, string>, tints: Tints = {}, glows = 0): MeshStandardNodeMaterial {
  const from = old as MeshStandardMaterial
  const material = new MeshStandardNodeMaterial({
    map: from.map, normalMap: from.normalMap, roughnessMap: from.roughnessMap, metalnessMap: from.metalnessMap, color: from.color, roughness: from.roughness, metalness: from.metalness,
    side: from.side, vertexColors: from.vertexColors,
  })
  let color: Node<'vec3'> = (from.map ? texture(from.map).rgb : from.vertexColors ? vertexColor().rgb : vec3(1)).mul(vec3(from.color.r, from.color.g, from.color.b))
  if (own && from.map && from.emissiveMap) {
    from.emissiveMap.colorSpace = NoColorSpace
    const [plain, where] = [color, texture(from.emissiveMap)]
    // Uniforms, so that every color runs in the same shader.
    // The light and shade of the picture stay: how much brighter or darker than usual it is there.
    const part = (name: Part) => plain.div(linear(own[name])).max(0.001).pow(0.9).mul(uniform(new Color(tints[name])))
    if (tints.cloth) color = mix(color, part('cloth'), where.b)
    if (tints.skin) color = mix(color, part('skin'), where.g.add(where.r))
    if (tints.hair) {
      // Hair in the picture is thin, such as brows. What is brighter than it between the hairs is skin.
      const bright = dot(plain, vec3(1)).div(dot(linear(own.hair), vec3(1)))
      const hair = uniform(new Color(tints.hair)).mul(bright.max(0.001).pow(0.25).clamp(0.6, 0.75))
      color = mix(color, hair, where.r.mul(float(1).sub(smoothstep(0.5, 2.2, bright))).mul(0.8))
    }
    material.colorNode = color
  }
  material.emissiveNode = glows && !own && from.emissiveMap ? figureGlow(color).add(texture(from.emissiveMap).rgb.mul(glows)) : figureGlow(color)
  return dissolving(material)
}
/** The material of the file for figures made like a photograph. */
export function realSkin(old: Material, glows = 0): RealMaterial {
  const from = old as MeshStandardMaterial
  const material = new RealMaterial({
    map: from.map, normalMap: from.normalMap, normalScale: from.normalScale, roughnessMap: from.roughnessMap, metalnessMap: from.metalnessMap, aoMap: from.aoMap, aoMapIntensity: from.aoMapIntensity,
    color: from.color, roughness: from.roughness, metalness: from.metalness, side: from.side, vertexColors: from.vertexColors,
  })
  const seen = from.map ? texture(from.map) : null
  material.plain = (seen?.rgb ?? (from.vertexColors ? vertexColor().rgb : vec3(1))).mul(vec3(from.color.r, from.color.g, from.color.b))
  if (seen) material.skin = smoothstep(0.5, 1, seen.a)
  material.emissiveNode = glows && from.emissiveMap ? landLight(material.plain).add(texture(from.emissiveMap).rgb.mul(glows)) : landLight(material.plain)
  dissolving(material)
  return material
}
const linear = (color: string) => { const { r, g, b } = new Color(color); return vec3(r, g, b) }

const BLEND = 0.16
/** Turns a bone, so that the next one lies in a direction from it, as seen from the figure. */
function aim(joint: Object3D, next: Object3D, to: Vector3, share: number, whole: Object3D): void {
  const inside = whole.getWorldQuaternion(new Quaternion()).invert()
  const now = next.getWorldPosition(new Vector3()).sub(joint.getWorldPosition(new Vector3())).normalize().applyQuaternion(inside)
  const turn = new Quaternion().slerp(new Quaternion().setFromUnitVectors(now, to.normalize()), share)
  const above = inside.multiply(joint.parent!.getWorldQuaternion(new Quaternion()))
  joint.quaternion.premultiply(above.clone().invert().multiply(turn).multiply(above))
  joint.updateMatrixWorld(true)
}
/** Bends a body that stands so that it sits. The soles stay on the ground if the seat is not too high for that. */
function sitDown(object: Object3D, hips: Object3D, { legs = [], arms = [] }: ModelInfo['bones'], { height, share }: Sitting, size: number, talks: number | null): void {
  const bone = (name: string) => object.getObjectByName(name)!
  const at = (it: Object3D) => object.worldToLocal(it.getWorldPosition(new Vector3()))
  object.updateMatrixWorld(true)
  const soles = legs.map(([, , foot]) => bone(foot).getWorldQuaternion(new Quaternion()))
  const middle = at(hips)
  middle.y += (height + size * 0.08 - middle.y) * share
  hips.position.copy(hips.parent!.worldToLocal(object.localToWorld(middle)))
  hips.updateMatrixWorld(true)
  legs.forEach(([upper, lower, foot], i) => {
    const [thigh, shin, sole] = [bone(upper), bone(lower), bone(foot)]
    const [hip, knee, ankle] = [at(thigh), at(shin), at(sole)]
    const drop = MathUtils.clamp((knee.distanceTo(ankle) + size * 0.06 - hip.y) / hip.distanceTo(knee), -0.6, 0.25)
    const flat = Math.sqrt(1 - drop * drop)
    const side = Math.sign(hip.x) || 1
    aim(thigh, shin, new Vector3(side * 0.2 * flat, drop, 0.98 * flat), share, object)
    aim(shin, sole, new Vector3(0, -1, 0.08), share, object)
    sole.quaternion.copy(shin.getWorldQuaternion(new Quaternion()).invert().multiply(soles[i]!))
  })
  // Hands rest in front of the body, where a table may be. One of them talks along.
  arms.forEach(([upper, lower, hand], i) => {
    const side = Math.sign(at(bone(upper)).x) || 1
    const word = talks !== null && i === 0 ? 0.35 + 0.3 * Math.sin(talks * 2.9) * Math.sin(talks * 1.3 + 0.6) : 0
    aim(bone(upper), bone(lower), new Vector3(side * 0.28, -0.85, 0.45), share, object)
    aim(bone(lower), bone(hand), new Vector3(-side * (0.4 - word * 0.5), 0.12 + word, 0.9), share, object)
  })
}
/** What makes one figure of a model different from the next: other colors, and things that sit on a bone, in the place where they are on the model as it stands in the file. */
export interface Dress { tints?: Tints; wears?: { bone: string; thing: Object3D; /** Out of sight together with what the hands hold, such as a shield on the arm. */ held?: boolean }[]; /** Stands more quietly: this share of the movements while idle. */ calm?: number;
  /** The model belongs to this figure alone, so it need not be copied. */ single?: boolean; /** Called when the bones have their pose, before the hands take what they hold. */ settle?: (name: PoseName, seconds: number, sits: boolean, clip: Sampled | null) => void;
  /** What the workshop has to know of its body. */ mover?: Mover
  /** Bakes a movement for its body, or null if there is none of this name. */ learn?: (movement: string) => Learned | null }
export interface Learned { clip: Sampled; seconds: number; /** Between which moments somebody can stay in it. */ stays?: readonly [number, number] }
/** A new figure from the model. `right` and `left` are what it holds: grip at the origin, pointing up (+y). */
/** Whoever does one of these has a hand free for something that stands beside them. */
const CALM: ReadonlySet<PoseName> = new Set(['idle', 'talk', 'hurt'])
export function modelFigure(model: Model, held: { right?: Object3D | null; left?: Object3D | null; both?: boolean; /** A long thing that stands beside whoever holds it, such as a staff. */ stands?: boolean } = {}, size = 1, dress: Dress = {}): Figure {
  const { tints = {}, wears = [] } = dress
  const { info } = model
  const object = new Group()
  const body = dress.single ? model.scene : clone(model.scene)
  const scale = model.scale * size
  const figureHeight = info.height * size
  body.scale.multiplyScalar(scale)
  body.position.y += model.lift * scale
  object.add(body)
  body.traverse((child) => { if (child instanceof SkinnedMesh) child.frustumCulled = false })
  const bone = (name: string) => body.getObjectByName(name)!
  if (info.own && Object.values(tints).some(Boolean)) body.traverse((child) => {
    const file = child instanceof Mesh ? model.files.get(child.name) : undefined
    if (!file) return
    const key = JSON.stringify([child.name, tints.hair, tints.skin, tints.cloth])
    if (!model.tinted.has(key)) model.tinted.set(key, figureSkin(file, info.own, tints))
    ;(child as Mesh).material = model.tinted.get(key)!
  })
  for (const { bone: name, thing } of wears) {
    const holder = new Group()
    holder.applyMatrix4(model.scene.getObjectByName(name)!.matrixWorld.clone().invert())
    holder.add(thing)
    bone(name).add(holder)
  }
  const [hips, right, left] = [bone(info.bones.hips), bone(info.bones.right), bone(info.bones.left)]
  const bones = new Map<string, Object3D>()
  for (const { tracks } of model.clips.values()) for (const { bone: name } of tracks) {
    const found = body.getObjectByName(name)
    if (found) bones.set(name, found)
  }
  const start = hips.position.clone()
  const inHands = [held.right, held.left, ...wears.map((it) => (it.held ? it.thing : null))].filter((thing) => thing != null)
  for (const thing of [held.right, held.left]) if (thing) object.add(thing)

  // When the pose changes, the bones glide from where they were.
  let [last, since]: [string | null, number] = [null, 0]
  const before = new Map<Object3D, Quaternion>()
  const hipsBefore = new Vector3()
  const [turn, place] = [new Quaternion(), new Vector3()]
  const [inverse, atRight, atLeft] = [new Matrix4(), new Matrix4(), new Matrix4()]
  const carry = held.stands ? new Vector3(-0.12, 1, 0.1).normalize() : held.both && info.carry ? new Vector3(...info.carry).normalize() : null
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
  /** Takes a pose that is no clip. For the workshop, where movements change while they play. */
  const take = ({ turns, hips: at }: Stance, seconds: number) => {
    before.clear()
    last = null
    for (const [name, value] of turns) body.getObjectByName(name)?.quaternion.fromArray(value)
    hips.position.fromArray(at)
    carried = 0
    dress.settle?.('idle', seconds, false, { duration: 0, whole: true, hips: null, tracks: [...turns.keys()].map((bone) => ({ bone, turn: null as unknown as Interpolant })) })
    if (held.right || held.left) holdThings()
  }
  /** Sets the joints as the clip has them at `at`, `seconds` after this began. Everything that is no pose of the game counts as standing. */
  const show = (key: string, clip: Sampled, at: number, seconds: number, pose?: { name: PoseName; t: number; quiet: boolean; sitting: Sitting | undefined }, free = false) => {
    const { name = 'idle', sitting } = pose ?? {}
    if (key !== last || seconds < since) {
      if (last !== null) {
        for (const joint of bones.values()) before.set(joint, joint.quaternion.clone())
        hipsBefore.copy(hips.position)
        carriedBefore = carried
      }
      ;[last, since] = [key, seconds]
    }
    const share = before.size === 0 ? 1 : Math.min(1, (seconds - since) / BLEND)
    carried = MathUtils.lerp(carriedBefore, name === 'walk' || name === 'run' || name === 'sneak' || name === 'crouch' || (held.stands && CALM.has(name)) ? 1 : 0, share)
    const middle = dress.calm !== undefined && pose?.quiet ? middleOf(clip) : null
    for (const track of clip.tracks) {
      const joint = bones.get(track.bone)
      if (!joint) continue
      turn.fromArray(track.turn.evaluate(at) as unknown as number[])
      if (middle) turn.slerpQuaternions(middle.get(track.bone)!, turn.clone(), dress.calm!)
      const old = before.get(joint)
      if (share < 1 && old) joint.quaternion.copy(old).slerp(turn, share)
      else joint.quaternion.copy(turn)
    }
    if (clip.hips) {
      // Only up and down: the stage moves the figure over the ground.
      place.fromArray(clip.hips.evaluate(at) as unknown as number[])
      if (!clip.whole) place.set((clip.stand ?? start).x, place.y, (clip.stand ?? start).z)
      if (share < 1) place.lerpVectors(hipsBefore, place, share)
      hips.position.copy(place)
    }
    const sits = sitting && sitting.share > 0 && (name === 'idle' || name === 'talk') && info.bones.legs
    if (sits) sitDown(object, hips, info.bones, sitting, figureHeight, name === 'talk' ? pose!.t : null)
    dress.settle?.(name, seconds, Boolean(sits), clip)
    // Nobody sits at a table with a sword in the hand, or mourns with one.
    for (const thing of inHands) thing.visible = !free && (!sits || sitting.share < 0.4)
    if (held.right || held.left) holdThings()
  }
  return {
    object,
    height: figureHeight,
    ...(dress.mover ? { mover: { ...dress.mover, scale }, take } : {}),
    ...(info.seconds ? { seconds: info.seconds } : {}),
    ...(info.falls ? { falls: info.falls } : {}),
    tread(name) {
      const use = info.poses[name]
      const { feet } = info.bones
      if (!use || !feet || !LASTING.has(name)) return null
      const known = treads.get(info)?.get(name)
      if (known !== undefined) return known
      const clip = model.clips.get(use.clip)!
      const found = treadOf(heightsOf(model, clip, feet, use.from ?? 0, use.to ?? clip.duration), ((use.to ?? clip.duration) - (use.from ?? 0)) / (use.rate ?? 1))
      treads.set(info, (treads.get(info) ?? new Map<PoseName, Tread | null>()).set(name, found))
      return found
    },
    pose(name, t, sitting, other) {
      const own = other === undefined ? undefined : info.more?.[other]
      const use = own ?? info.poses[name] ?? info.poses.idle
      const clip = model.clips.get(use.clip)!
      show(own ? `${name} ${other}` : name, clip, clipTime(use, clip.duration, own || info.poses[name] ? name : 'idle', t), LASTING.has(name) ? t : t * (info.seconds?.[name] ?? 0.5), { name, t, quiet: use === info.poses.idle, sitting })
    },
    ...(dress.learn ? {
      gesture(movement: string) {
        const learned = dress.learn!(movement)
        if (!learned) return null
        const { clip, seconds, stays } = learned
        for (const { bone: name } of clip.tracks) { const found = body.getObjectByName(name); if (found) bones.set(name, found) }
        return { seconds, ...(stays ? { stays } : {}), pose: (t: number, part = '', free = false) => show(`gesture ${movement} ${part}`, clip, Math.min(1, Math.max(0, t)) * clip.duration, t * seconds, undefined, free) }
      },
    } : {}),
  }
}
