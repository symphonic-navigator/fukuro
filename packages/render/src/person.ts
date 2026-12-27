// People made of one body. The body, clothes and hair come from `@fukuro/body` as numbers; here they get bones, pictures, colors and a light.
import { bonesOf, BodyShaper, Follower, LOOSE, placed, settle, slacken, type BodyFile, type BodyInfo, type Shape, type Slice, type Surface, type Turn, type Turns, type Vec, type WornInfo } from '@fukuro/body'
import { Bone, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Matrix4, MeshStandardNodeMaterial, NoColorSpace, QuaternionKeyframeTrack, Skeleton, SkinnedMesh, SRGBColorSpace, Texture, Vector3, VectorKeyframeTrack, type Interpolant, type Node, type Object3D } from 'three/webgpu'
import { abs, attribute, dot, float, max, min, mix, normalMap, normalView, smoothstep, step, texture, uniform, vec2, vec3 } from 'three/tsl'
import type { Figure } from './catalog.ts'
import { figureGlow, modelFigure, upright, type Dress, type Model, type ModelInfo, type Sampled } from './model.ts'
import { dissolving } from './shared.ts'

/** How many triangles somebody has: all of them close up, fewer at the size they have while playing, and few in a crowd. */
type Detail = 'close' | 'middle' | 'far'
/** Pixels on the screen from which on somebody is drawn with more triangles. */
const CLOSE = 620
const MIDDLE = 190

// ---- pictures ----

/** Pictures come out of the file without the network, so this also works in a page that may not fetch. */
async function pictureOf(file: BodyFile, slice: Slice, color: boolean): Promise<Texture> {
  const image = await createImageBitmap(new Blob([file.picture(slice)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const picture = new Texture(image)
  picture.flipY = false
  picture.colorSpace = color ? SRGBColorSpace : NoColorSpace
  picture.anisotropy = 4
  picture.generateMipmaps = true
  picture.minFilter = LinearMipmapLinearFilter
  picture.magFilter = LinearFilter
  picture.needsUpdate = true
  return picture
}

// ---- colors ----

/** Colors of one figure. They are told to the shader for each figure, so everybody shares the same materials. */
export interface PersonColors { skin: string; eyes: string; hair: string; /** First and second color of the clothes. */ main: string; second: string }
interface Paint { skin: Vector3; eyes: Vector3; brow: Vector3; hair: Vector3; main: Vector3; second: Vector3; blink: number }
const plain = new Vector3(0.5, 0.5, 0.5)
const told = (key: Exclude<keyof Paint, 'blink'>) => uniform(new Vector3()).onObjectUpdate(({ object }) => (object?.userData['paint'] as Paint | undefined)?.[key] ?? plain)
const PAINT = { skin: told('skin'), eyes: told('eyes'), brow: told('brow'), hair: told('hair'), main: told('main'), second: told('second') }
const blink = uniform(0).onObjectUpdate(({ object }) => (object?.userData['paint'] as Paint | undefined)?.blink ?? 0)
/** A color of the list as it looks on a figure: pictures already have their own light and shade. */
const shade = (color: string, share: number) => { const { r, g, b } = new Color(color); return new Vector3(r, g, b).multiplyScalar(share) }
function paintOf({ skin, eyes, hair, main, second }: PersonColors): Paint {
  return { skin: shade(skin, 0.6), eyes: shade(eyes, 0.62), brow: shade(hair, 0.5).lerp(shade('#1a0d08', 1), 0.3), hair: shade(hair, 0.85), main: shade(main, 0.7), second: shade(second, 0.7), blink: 0 }
}

// ---- materials ----

const fixed = ([r, g, b]: Vec) => vec3(r, g, b)
const bright = (color: Node<'vec3'>) => dot(color, vec3(1 / 3))
const third = ([r, g, b]: Vec) => Math.max(0.004, (r + g + b) / 3)

/** Skin, eyes, brows and what is worn below everything. Woman and man are mixed point by point. */
function skinOf(pictures: Record<keyof BodyInfo['pictures'], Texture>, usual: BodyInfo['usual']): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial({ metalness: 0 })
  const man = attribute<'float'>('man', 'float')
  const both = (a: Node<'vec3'>, b: Node<'vec3'>) => mix(a, b, man)
  const color = both(texture(pictures.womanColor).rgb, texture(pictures.manColor).rgb).toVar()
  const [cloth, face] = [texture(pictures.cloth).rgb, texture(pictures.face).rgb]
  const mean = (part: keyof BodyInfo['usual']['woman']) => both(fixed(usual.woman[part]), fixed(usual.man[part]))
  // How much lighter, darker or redder than usual a place is stays; what is usual changes.
  const own = color.div(mean('skin'))
  let result: Node<'vec3'> = mix(own, vec3(dot(own, vec3(0.3, 0.5, 0.2))), 0.12).mul(PAINT.skin)
  result = mix(result, min(color.div(mean('brow')), vec3(1.5)).mul(PAINT.brow), mix(face.r, face.g, man))
  const iris = min(dot(color.div(mean('iris')), vec3(0.35, 0.45, 0.2)), 2.4)
  result = mix(result, mix(color, PAINT.eyes.mul(iris), face.b), cloth.b)
  const covered = mix(cloth.r, cloth.g, man)
  result = mix(result, min(color.div(0.276), vec3(1.4)).mul(0.32), covered)

  // Lids are drawn, not modelled: an ellipse on each eye, in the coordinates of the body in the file, so they stay where the eyes are whatever the sliders do.
  const rest = attribute<'vec3'>('rest', 'vec3')
  const from = vec2(abs(rest.x), rest.y).sub(vec2(0.0395, 1.579))
  const q = vec2(from.x, from.y.sub(from.x.mul(0.14))).div(vec2(0.0232, 0.0128)).toVar()
  const [far, across] = [dot(q, q), q.x.mul(q.x)]
  const edge = mix(max(float(1).sub(across), 0).sqrt().mul(0.97), across.mul(0.42).sub(0.62), blink)
  const eye = float(1).sub(smoothstep(0.84, 1, far)).mul(step(0.03, rest.z)).mul(step(0.02, blink))
  const lid = smoothstep(-0.05, 0.05, q.y.sub(edge)).mul(eye).toVar()
  result = mix(result, PAINT.skin.mul(vec3(0.93, 0.8, 0.78)).mul(q.y.mul(0.06).add(0.95)), lid)
  const thick = float(0.15).mul(float(1).sub(across.mul(0.5)))
  const lash = float(1).sub(smoothstep(thick.mul(0.6), thick, abs(q.y.sub(edge)))).mul(float(1).sub(smoothstep(0.86, 1, abs(q.x)))).mul(smoothstep(0.02, 0.3, blink))
  result = mix(result, vec3(0.03, 0.012, 0.01), lash.mul(eye)).toVar()

  material.colorNode = result
  material.roughnessNode = mix(mix(float(0.6), float(0.9), covered), float(0.1), cloth.b.mul(float(1).sub(lid)))
  material.normalNode = mix(normalMap(both(texture(pictures.womanNormal).rgb, texture(pictures.manNormal).rgb)), normalView, lid).normalize()
  material.emissiveNode = figureGlow(result)
  material.userData['shared'] = true
  return dissolving(material)
}
/** Clothes and hair. The third color of the mask says where there is anything at all. */
function clothOf(kind: WornInfo['kind'], pictures: { color: Texture; normal: Texture; mask: Texture; metal?: Texture }, usual: Vec[]): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.52, metalness: 0 })
  const [color, mask] = [texture(pictures.color).rgb, texture(pictures.mask).rgb]
  const light = bright(color)
  let result: Node<'vec3'>
  if (kind === 'hair') {
    const share = light.div(third(usual[0]!))
    result = mix(PAINT.hair, vec3(bright(PAINT.hair)), smoothstep(1.2, 2, share).mul(0.1)).mul(share.max(0.001).pow(1.25))
  } else {
    const part = (n: number, power: number, most: number) => min(light.div(third(usual[n]!)).max(0.001).pow(power), most)
    result = mix(mix(color, PAINT.main.mul(part(0, 0.75, 2.6)), mask.r), PAINT.second.mul(part(1, 0.8, 2.4)), mask.g.mul(float(1).sub(mask.r)))
    if (pictures.metal) {
      const how = texture(pictures.metal)
      material.roughnessNode = how.g
      material.metalnessNode = how.b
    }
  }
  result = result.toVar()
  material.colorNode = result
  material.normalNode = normalMap(texture(pictures.normal).rgb)
  material.emissiveNode = figureGlow(result)
  dissolving(material)
  const there = mask.b.greaterThan(0.5)
  material.maskNode = (material.maskNode as Node<'bool'>).and(there)
  material.maskShadowNode = there
  material.userData['shared'] = true
  return material
}

// ---- files ----

/** Corners that a list of triangles uses, and everything about them that is the same for everybody. */
interface Cut { points: Uint16Array; index: Uint16Array; uv: Uint16Array; bones: Uint16Array; weights: Uint8Array }
function cutOf(file: BodyFile, triangles: ArrayLike<number>): Cut {
  const { info } = file
  const [point, uv, bones, weights] = [file.raw(info.point), file.raw(info.uv), file.raw(info.bones), file.raw(info.weights)]
  const places = new Map<number, number>()
  const index = Uint16Array.from(triangles, (corner) => { let at = places.get(corner); if (at === undefined) places.set(corner, at = places.size); return at })
  const corners = [...places.keys()]
  return {
    index, points: Uint16Array.from(corners, (c) => point[c]!), uv: Uint16Array.from(corners.flatMap((c) => [uv[c * 2]!, uv[c * 2 + 1]!])),
    bones: Uint16Array.from(corners.flatMap((c) => [0, 1, 2, 3].map((k) => bones[point[c]! * 4 + k]!))), weights: Uint8Array.from(corners.flatMap((c) => [0, 1, 2, 3].map((k) => weights[point[c]! * 4 + k]!))),
  }
}
interface Worn { follower: Follower; material: MeshStandardNodeMaterial; cuts: Partial<Record<Detail, Cut>> }
/** Everything that people have in common: the body, and the clothes and hair somebody wears. */
export class Wardrobe {
  readonly shaper: BodyShaper
  readonly bones: ReturnType<typeof bonesOf>
  readonly skin: MeshStandardNodeMaterial
  readonly #rest: Float32Array
  readonly #worn = new Map<string, Worn>()
  readonly #cuts = new Map<string, Cut>()
  readonly #clips: { name: string; sampled: Sampled; middle: Record<string, Vec> }[]
  private constructor(file: BodyFile<BodyInfo>, skin: MeshStandardNodeMaterial) {
    this.shaper = new BodyShaper(file)
    this.bones = bonesOf(file.info.skeleton)
    this.skin = skin
    this.#rest = file.numbers(file.info.woman)
    const { names, woman, man } = file.info.skeleton
    const middle = Object.fromEntries(names.map((name, i) => [name, woman[i]!.map((n, k) => (n + man[i]![k]!) / 2) as Vec]))
    this.#clips = Object.entries(file.info.clips).map(([name, clip]) => {
      const times = file.raw<Float32Array>(clip.times)
      const tracks = Object.entries(clip.turns).map(([bone, slice]) => ({ bone, turn: interpolant(new QuaternionKeyframeTrack(`${bone}.quaternion`, times, file.numbers(slice))) }))
      return { name, middle, sampled: { duration: clip.seconds, tracks, hips: clip.hips ? interpolant(new VectorKeyframeTrack('Hips.position', times, file.numbers(clip.hips))) : null } }
    })
  }
  static async open(file: BodyFile<BodyInfo>): Promise<Wardrobe> {
    const { pictures, usual } = file.info
    const names = Object.keys(pictures) as (keyof typeof pictures)[]
    const all = await Promise.all(names.map((name) => pictureOf(file, pictures[name], name.endsWith('Color'))))
    return new Wardrobe(file, skinOf(Object.fromEntries(names.map((name, i) => [name, all[i]!])) as Record<keyof typeof pictures, Texture>, usual))
  }
  has(name: string): boolean { return this.#worn.has(name) }
  async add(file: BodyFile<WornInfo>): Promise<void> {
    const { info } = file
    const { color, normal, mask, metal } = info.pictures
    const [a, b, c, d] = await Promise.all([pictureOf(file, color, true), pictureOf(file, normal, false), pictureOf(file, mask, false), metal ? pictureOf(file, metal, false) : undefined])
    this.#worn.set(info.name, { follower: new Follower(file), material: clothOf(info.kind, { color: a, normal: b, mask: c, ...(d ? { metal: d } : {}) }, info.usual), cuts: {} })
  }
  worn(name: string): Worn | undefined { return this.#worn.get(name) }
  /** The part of the body that shows below clothes and hair. */
  bodyCut(clothes: string, hair: string, detail: Detail): Cut {
    const key = `${clothes}+${hair}`
    const { file } = this.shaper
    const made = this.#cuts.get(`${key} ${detail}`)
    if (made) return made
    const simple = detail === 'close' ? undefined : file.info.simple[key]?.[detail]
    const cut = cutOf(file, simple ? file.raw(simple) : this.shaper.showing([clothes, hair].flatMap((name) => this.#worn.get(name)?.follower.file ?? [])))
    this.#cuts.set(`${key} ${detail}`, cut)
    return cut
  }
  wornCut(worn: Worn, detail: Detail): Cut {
    const { file } = worn.follower
    return worn.cuts[detail] ??= cutOf(file, file.raw(detail === 'close' ? file.info.seen : file.info.simple[detail]))
  }
  get rest(): Float32Array { return this.#rest }
  /** The clips for these bones. Turns are the same for everybody. The hips go up and down in the measure of the legs, and so far that the feet stay on the ground. */
  clipsFor(joints: Record<string, Vec>): Map<string, Sampled> {
    return new Map(this.#clips.map(({ name, sampled, middle }) => {
      const { hips, tracks, duration } = sampled
      if (!hips) return [name, sampled]
      const moments = [0, 0.2, 0.4, 0.6, 0.8].map((share) => {
        const turns: Turns = new Map(tracks.map(({ bone, turn }) => [bone, [...(turn.evaluate(share * duration) as unknown as ArrayLike<number> as number[])] as Turn]))
        const height = (hips.evaluate(share * duration) as unknown as number[])[1]!
        return [middle, joints].map((all) => {
          const at: Vec = [all['Hips']![0], all['Hips']![1] * height, all['Hips']![2]]
          const stand = placed({ names: this.shaper.file.info.skeleton.names, parents: this.bones.parents }, all, turns, at)
          const [left, right] = [stand.get('LeftFoot')!.at, stand.get('RightFoot')!.at]
          // How far the lower ankle is above where it is while standing.
          return { over: Math.min(left[1] - all['LeftFoot']![1], right[1] - all['RightFoot']![1]), x: all['Hips']![0] - (left[0] + right[0]) / 2, z: all['Hips']![2] - (left[2] + right[2]) / 2 }
        }) as [Step, Step]
      })
      const lift = moments.reduce((sum, [theirs, ours]) => sum + theirs.over - ours.over, 0) / moments.length
      const measured = { evaluate: (t: number) => { const [x, y, z] = hips.evaluate(t) as unknown as Vec; const h = joints['Hips']![1]; return [x * h, y * h + lift, z * h] } } as unknown as Interpolant
      const first = moments[0]![1]
      return [name, { ...sampled, hips: measured, ...(name === 'walk' || name === 'run' ? {} : { stand: new Vector3(first.x, 0, first.z) }) }]
    }))
  }
}
interface Step { over: number; x: number; z: number }
const interpolant = (track: unknown) => (track as { createInterpolant(): Interpolant }).createInterpolant()

// ---- one person ----

export interface PersonLook { shape: Shape; clothes: string; hair: string; colors: PersonColors }
/** Something that grows on the skin and is no part of a file, such as a beard. */
export type Grown = (moved: Float32Array, joints: Record<string, Vec>, scale: number) => { bone: string; thing: Object3D }
/** `poses` says which pose is which piece of which clip. */
export function personFigure(wardrobe: Wardrobe, look: PersonLook, poses: Pick<ModelInfo, 'poses' | 'seconds' | 'carry'> & { bones: ModelInfo['bones'] }, held: Parameters<typeof modelFigure>[1] = {}, size = 1, dress: Pick<Dress, 'wears' | 'calm'> & { grown?: Grown[]; fists?: { right?: boolean; left?: boolean } } = {}): Figure {
  // A hand that holds nothing is a little bent, as hands are.
  const busy = { right: Boolean(held.right || held.both || dress.fists?.right), left: Boolean(held.left || held.both || dress.fists?.left) }
  const closed = { fistRight: busy.right ? 1 : SLACK, fistLeft: busy.left ? 1 : SLACK }
  const body = wardrobe.shaper.shape(look.shape, closed)
  const paint = paintOf(look.colors)

  const scene = new Group()
  const bones = wardrobe.bones.names.map((name) => Object.assign(new Bone(), { name }))
  const byName = new Map(bones.map((bone) => [bone.name, bone]))
  wardrobe.bones.parents.forEach((parent, i) => {
    const [bone, at, above] = [bones[i]!, body.joints[wardrobe.bones.names[i]!]!, parent === null ? [0, 0, 0] as Vec : body.joints[parent]!]
    bone.position.set(at[0] - above[0], at[1] - above[1], at[2] - above[2])
    ;(parent === null ? scene : byName.get(parent)!).add(bone)
  })
  const skeleton = new Skeleton(bones, wardrobe.bones.names.map((name) => new Matrix4().makeTranslation(...body.joints[name]!.map((n) => -n) as Vec)))

  const [clothes, hair] = [wardrobe.worn(look.clothes), wardrobe.worn(look.hair)]
  const parts: { mesh: SkinnedMesh; surface: Surface; cut: (detail: Detail) => Cut; skin?: true }[] = []
  const add = (name: string, surface: Surface, material: MeshStandardNodeMaterial, cut: (detail: Detail) => Cut, skin?: true) => {
    const mesh = new SkinnedMesh(new BufferGeometry(), material)
    mesh.name = name
    mesh.userData['paint'] = paint
    mesh.bind(skeleton, new Matrix4())
    mesh.frustumCulled = false
    scene.add(mesh)
    parts.push({ mesh, surface, cut, ...(skin ? { skin } : {}) })
  }
  add('body', body, wardrobe.skin, (detail) => wardrobe.bodyCut(clothes ? look.clothes : '', hair ? look.hair : '', detail), true)
  if (clothes) add('clothes', clothes.follower.on(body), clothes.material, (detail) => wardrobe.wornCut(clothes, detail))
  if (hair) add('hair', hair.follower.on(body), hair.material, (detail) => wardrobe.wornCut(hair, detail))

  const geometries = new Map<Detail, BufferGeometry[]>()
  let now: Detail | null = null
  const show = (detail: Detail) => {
    if (detail === now) return
    now = detail
    if (!geometries.has(detail)) {
      const made = parts.map(({ surface, cut, skin }) => geometryOf(surface, cut(detail), skin ? { man: body.mixed, rest: wardrobe.rest } : undefined))
      made[0]!.addEventListener('dispose', clearAll)
      geometries.set(detail, made)
    }
    geometries.get(detail)!.forEach((geometry, i) => {
      const { mesh } = parts[i]!
      geometry.boundingSphere = mesh.geometry.boundingSphere
      mesh.geometry = geometry
    })
  }
  /** Whoever clears the figure away sees only the triangles that are shown. The others go along with them. */
  const clearAll = () => {
    const all = [...geometries.values()].flat()
    geometries.clear()
    for (const geometry of all) geometry.dispose()
  }
  show('middle')

  const height = body.scale
  const { at, up, edge } = body.grip
  const grip = (side: 1 | -1) => {
    const mirror = ([x, y, z]: Vec) => new Vector3(x * side, y, z)
    const wrist = body.joints[side === 1 ? 'RightHand' : 'LeftHand']!
    return upright(mirror(up), mirror(edge)).setPosition(mirror(at).sub(new Vector3(...wrist)))
  }
  const info: ModelInfo = { height: height * STANDS, ...poses }
  scene.updateMatrixWorld(true)
  const model: Model = { scene, scale: height, info, clips: wardrobe.clipsFor(body.joints), grips: { right: grip(1), left: grip(-1) }, files: new Map(), tinted: new Map() }
  const loose = LOOSE.map(({ name }) => byName.get(name)!)
  const posable = [...byName].filter(([name]) => !name.startsWith('Skirt') && !name.startsWith('Hair'))
  const blinks = Math.random() * 100
  const figure = modelFigure(model, held, size, {
    ...(dress.calm === undefined ? {} : { calm: dress.calm }), wears: [...dress.wears ?? [], ...(dress.grown ?? []).map((it) => it(body.moved, body.joints, body.scale))], single: true,
    settle(pose, seconds, sits) {
      const turns: Turns = new Map(posable.map(([name, bone]) => [name, bone.quaternion.toArray() as Turn]))
      if (pose === 'idle' && !sits && !busy.right && !busy.left) slacken(turns, body.joints, wardrobe.bones, 0.6)
      settle(turns, body, wardrobe.bones, { coat: clothes !== undefined })
      for (const side of ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm']) byName.get(side)!.quaternion.fromArray(turns.get(side) ?? [0, 0, 0, 1])
      for (const bone of loose) bone.quaternion.fromArray(turns.get(bone.name) ?? [0, 0, 0, 1])
      paint.blink = lidsAt(seconds + blinks)
    },
  })
  return { ...figure, seen: (pixels) => show(pixels > (now === 'close' ? CLOSE * 0.9 : CLOSE) ? 'close' : pixels > (now === 'far' ? MIDDLE * 1.1 : MIDDLE) ? 'middle' : 'far') }
}
/** The body in the file stands this high, in its own meters: 1.70. Its scale already is units of the world for each meter. */
const STANDS = 1.7
const SLACK = 0.3
/** How far the eyes are shut at a moment: every few seconds for a tenth of one, sometimes twice. */
export function lidsAt(t: number): number {
  const round = Math.floor(t / 3.7)
  const at = t - round * 3.7 - 0.4 - (((round * 7919) % 97) / 97) * 2.6
  const shut = (from: number) => Math.max(0, 1 - Math.abs(at - from) / 0.085)
  return Math.min(1, 1.3 * Math.max(shut(0.085), round % 4 === 1 ? shut(0.36) : 0))
}
function geometryOf({ place, normal }: Surface, { points, index, uv, bones, weights }: Cut, skin?: { man: Float32Array; rest: Float32Array }): BufferGeometry {
  const three = (from: Float32Array) => { const to = new Float32Array(points.length * 3); points.forEach((p, i) => { to[i * 3] = from[p * 3]!; to[i * 3 + 1] = from[p * 3 + 1]!; to[i * 3 + 2] = from[p * 3 + 2]! }); return new BufferAttribute(to, 3) }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', three(place))
  geometry.setAttribute('normal', three(normal))
  geometry.setAttribute('uv', new BufferAttribute(uv, 2, true))
  geometry.setAttribute('skinIndex', new BufferAttribute(bones, 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(weights, 4, true))
  if (skin) {
    geometry.setAttribute('man', new BufferAttribute(Float32Array.from(points, (p) => skin.man[p]!), 1))
    geometry.setAttribute('rest', three(skin.rest))
  }
  geometry.setIndex(new BufferAttribute(index, 1))
  return geometry
}
