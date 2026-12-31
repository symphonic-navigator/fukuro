// Heroes with a model of their own. Without the file, or until it has arrived, the figure built by code stands in.
import { BASE_ASSETS, heldShield, heldWeapon, type ShieldShape, TWO_HANDED } from '@fukuro/assets-base'
import { cornersOf, figureSkin, modelFigure, readModel, type Dress, type FigureAsset, type Look, type Model, type ModelInfo } from '@fukuro/render'
import { DoubleSide, Group, Matrix4, Mesh, MeshStandardMaterial, Vector3, type BufferGeometry, type Material, type Object3D } from 'three/webgpu'
import { fileBytes, hasFile } from './files.ts'
import { BEARDS, growHair, HAIR, scalpOf, type Scalp } from './hair.ts'

const LIMBS: Pick<ModelInfo['bones'], 'legs' | 'arms'> = {
  legs: [['LeftUpLeg', 'LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg', 'RightFoot']],
  arms: [['RightArm', 'RightForeArm', 'RightHand'], ['LeftArm', 'LeftForeArm', 'LeftHand']],
}
/** Pieces of the clips in `brana.glb`. */
export const BRANA: ModelInfo = {
  height: 1.19,
  bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand', feet: ['LeftFoot', 'RightFoot'], ...LIMBS },
  // The fingers are closed around this line.
  grips: {
    right: { at: [-0.505, 0.94, 0.08], up: [-0.775, 0.392, 0.495], edge: [-0.42, -0.9, 0.1] }, left: { at: [0.505, 0.94, 0.08], up: [0.775, 0.392, 0.495], edge: [0.42, -0.9, 0.1] },
  },
  carry: [-0.35, 0.75, -0.6],
  poses: {
    idle: { clip: 'idle' }, walk: { clip: 'run', rate: 1.5 }, swing: { clip: 'swing', hit: 1.2, to: 2.5 }, shoot: { clip: 'aim', from: 0.36, hit: 0.4, to: 0.44 }, hurt: { clip: 'hurt', from: 0.1, hit: 0.4, to: 0.95 }, dodge: { clip: 'dodge' },
  },
  seconds: { walk: 0.22, swing: 1.1, shoot: 0.8, hurt: 0.5, dodge: 0.7 },
}

/** Pieces of the clips in `hedda.glb`. */
export const HEDDA: ModelInfo = {
  height: 1.12,
  bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand', feet: ['LeftFoot', 'RightFoot'], ...LIMBS },
  grips: { right: { at: [-0.58, 0.9, 0.05], up: [0, 0.3, 1], edge: [0, -1, 0.3] }, left: { at: [0.58, 0.9, 0.05], up: [0, 0.3, 1], edge: [0, -1, 0.3] } },
  poses: {
    idle: { clip: 'idle' }, talk: { clip: 'talk' }, walk: { clip: 'walk', rate: 2.4 }, swing: { clip: 'swing', from: 0.3, hit: 1.15, to: 2.2 }, hurt: { clip: 'hurt', hit: 0.4 }, dodge: { clip: 'hurt', hit: 0.3, to: 0.8 },
  },
  seconds: { walk: 0.32, swing: 1, hurt: 0.6, dodge: 0.5 },
}
/** Two people in plain clothes, for heroes whom the player makes. Hair, skin and cloth get the colors of the look. */
const person = (height: number, own: ModelInfo['own'], grips: ModelInfo['grips']): ModelInfo => ({
  height, own: own!, grips: grips!, carry: BRANA.carry!,
  bones: BRANA.bones,
  poses: { ...BRANA.poses, idle: { clip: 'idle' }, talk: { clip: 'talk' }, walk: { clip: 'walk', rate: 2.4 }, run: { clip: 'run', rate: 1.5 } },
  seconds: { ...BRANA.seconds, walk: 0.32, run: 0.22 },
})
export const MAN = person(1.2, { hair: '#492214', skin: '#a77c65', cloth: '#a49788' }, {
  right: { at: [-0.491, 0.945, 0.124], up: [-0.944, 0.186, 0.272], edge: [-0.089, -0.914, 0.397] }, left: { at: [0.475, 0.943, 0.118], up: [0.977, 0.008, 0.214], edge: [-0.054, -0.921, 0.386] },
})
export const WOMAN = person(1.14, { hair: '#582e1d', skin: '#ab8675', cloth: '#b0a194' }, {
  right: { at: [-0.518, 0.905, 0.114], up: [-0.829, 0.388, 0.402], edge: [-0.253, -0.886, 0.389] }, left: { at: [0.503, 0.897, 0.11], up: [0.918, 0.211, 0.335], edge: [0.107, -0.927, 0.359] },
})
/** Clips made by `tools/rig-beast.ts`. */
export const RAT: ModelInfo = {
  height: 0.45, falls: 'side',
  bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand' },
  poses: { idle: { clip: 'idle' }, walk: { clip: 'walk' }, bite: { clip: 'bite', hit: 0.5 }, hurt: { clip: 'hurt', hit: 0.3 }, dodge: { clip: 'dodge', hit: 0.45 } },
  seconds: { walk: 0.17, bite: 0.8, hurt: 0.45, dodge: 0.55 },
}
/** Clips made by `tools/rig-beast.ts` from `tools/hound.json`. */
export const HOUND: ModelInfo = {
  height: 0.62, falls: 'side',
  bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand' },
  poses: { idle: { clip: 'idle' }, walk: { clip: 'walk', rate: 1.5 }, run: { clip: 'run', rate: 1.3 }, bite: { clip: 'bite', hit: 0.5 }, hurt: { clip: 'hurt', hit: 0.3 }, dodge: { clip: 'dodge', hit: 0.45 }, sit: { clip: 'sit' } },
  more: { lick: { clip: 'lick', hit: 0.4 } },
  seconds: { sit: 1, walk: 0.36, run: 0.24, bite: 0.8, hurt: 0.45, dodge: 0.55 },
}
/** Skeleton and clips made by hand in Blender. Dots in the names of bones are lost while the file is read. */
export const WOLF: ModelInfo = {
  height: 0.82, falls: 'side',
  bones: { hips: 'spine', right: 'handR', left: 'handL' },
  poses: { idle: { clip: 'idle' }, walk: { clip: 'walk', rate: 1.7 }, bite: { clip: 'attack', hit: 0.5 }, hurt: { clip: 'hit', hit: 0.13 }, dodge: { clip: 'hit', hit: 0.2 } },
  seconds: { walk: 0.2, bite: 0.85, hurt: 0.45, dodge: 0.5 },
}

/** Clips of a skeleton from Rigify, put together by `tools/hang-bones.ts`. The fire in its left hand belongs to the model. */
export const IMP: ModelInfo = {
  height: 0.86,
  // Dots in the names of bones are lost while the file is read.
  bones: { hips: 'DEF-spine', right: 'DEF-handR', left: 'DEF-handL' },
  poses: { idle: { clip: 'idle' }, walk: { clip: 'walk', rate: 1.6 }, bite: { clip: 'attack', hit: 0.47 }, cast: { clip: 'attack', hit: 0.47 }, hurt: { clip: 'hit', hit: 0.15 }, dodge: { clip: 'hit', hit: 0.2 } },
  seconds: { walk: 0.34, bite: 0.9, cast: 0.95, hurt: 0.45, dodge: 0.5 },
}

const scalps = new WeakMap<Model, Scalp>()
const grown = new WeakMap<Model, Map<string, BufferGeometry>>()
const hairs = new Map<string, Material>()
/** Hair or a beard on the head of a model. The shape is kept, the color is only a material. */
function hairOn(model: Model, style: (typeof HAIR)[number], color: string): Mesh {
  if (!scalps.has(model)) scalps.set(model, scalpOf(cornersOf(model, 'Head')))
  const shapes = grown.get(model) ?? new Map<string, BufferGeometry>()
  grown.set(model, shapes)
  if (!shapes.has(style.id)) {
    const geometry = growHair(style, scalps.get(model)!)
    geometry.userData['shared'] = true
    shapes.set(style.id, geometry)
  }
  if (!hairs.has(color)) hairs.set(color, figureSkin(new MeshStandardMaterial({ color, roughness: 0.5, vertexColors: true, side: DoubleSide })))
  return new Mesh(shapes.get(style.id)!, hairs.get(color)!)
}
/** On the outside of the left arm, its top toward the elbow. */
export function shieldAt(elbow: Vector3, wrist: Vector3, scale: number, kind: ShieldShape, color: string): Object3D {
  const up = elbow.clone().sub(wrist).normalize()
  const side = new Vector3().crossVectors(up, new Vector3(1, 0.4, 0)).normalize()
  const out = new Vector3().crossVectors(side, up)
  const holder = new Group()
  holder.applyMatrix4(new Matrix4().makeBasis(side, up, out).setPosition(elbow.clone().lerp(wrist, 0.65).addScaledVector(out, 0.09)))
  holder.scale.setScalar(1 / scale)
  holder.add(heldShield(kind, color))
  return holder
}
function shieldOn(model: Model, kind: ShieldShape, color: string): Object3D {
  const place = (name: string) => new Vector3().setFromMatrixPosition(model.scene.getObjectByName(name)!.matrixWorld)
  return shieldAt(place('LeftForeArm'), place('LeftHand'), model.scale, kind, color)
}
const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined)
/** Colors, hair and shield as the look asks for them. */
function dressed(model: Model, look: Look): Dress {
  const calm = look['calm'] ? { calm: 0.12 } : {}
  if (!model.info.own) return calm
  const [hair, skin, cloth, beard] = ['hair', 'skin', 'cloth', 'beard'].map((key) => text(look[key]))
  const [style, chin] = [HAIR.find((it) => it.id === look['style']), BEARDS.find((it) => it.id === look['beardStyle'])]
  const wears: NonNullable<Dress['wears']> = []
  if (hair && style) wears.push({ bone: 'Head', thing: hairOn(model, style, hair) })
  if (beard && chin) wears.push({ bone: 'Head', thing: hairOn(model, chin, beard) })
  const shield = text(look['shield']) as 'round' | undefined
  if (shield) wears.push({ bone: 'LeftForeArm', thing: shieldOn(model, shield, cloth ?? '#7a2f2f') })
  return { ...calm, tints: { ...(hair ? { hair } : {}), ...(skin ? { skin } : {}), ...(cloth ? { cloth } : {}) }, wears }
}

/** The model with other clips for some poses, if the look asks for them: `clips: { bite: lick }`. A name the model does not know changes nothing. */
export function posedAs(info: ModelInfo, look: Look): ModelInfo {
  const asked = Object.entries((look['clips'] ?? {}) as Record<string, string>).flatMap(([pose, name]) => { const use = info.more?.[name]; return use ? [[pose, use] as const] : [] })
  return asked.length === 0 ? info : { ...info, poses: { ...info.poses, ...Object.fromEntries(asked) } }
}
/** Another figure stands in until the model is there. `sizeOf` reads from the look how big it is, 1 is the size of the model. */
function hero(id: string, name: string, file: string, info: ModelInfo, standInId = 'figure.humanoid', sizeOf = (look: Look) => Number(look['height'] ?? 1)): FigureAsset {
  const standIn = BASE_ASSETS.find((asset): asset is FigureAsset => asset.id === standInId && asset.group === 'figure')!
  let model: Model | null = null
  let coming: Promise<void> | null = null
  // One for each wish, because what is measured once is kept by it.
  const posed = new Map<string, ModelInfo>()
  const infoFor = (look: Look): ModelInfo => {
    if (!info.more || !look['clips']) return info
    const wish = JSON.stringify(look['clips'])
    return posed.get(wish) ?? posed.set(wish, posedAs(info, look)).get(wish)!
  }
  return {
    id, name, group: 'figure',
    loading() {
      if (model || !hasFile(file)) return null
      return coming ??= fileBytes(file).then((bytes) => readModel(bytes, info)).then((ready) => { model = ready })
    },
    build(look: Look) {
      if (!model) return standIn.build({ ...look, asset: standIn.id })
      const kind = (look['weapon'] as string | null | undefined) ?? null
      const thing = kind ? heldWeapon(kind, (look['weaponGlow'] as string | null | undefined) ?? undefined) : null
      return modelFigure({ ...model, info: infoFor(look) }, kind === 'bow' ? { left: thing } : { right: thing, both: kind !== null && TWO_HANDED.has(kind), stands: kind === 'staff' }, sizeOf(look), dressed(model, look))
    },
  }
}
export const HERO_ASSETS: FigureAsset[] = [
  hero('figure.brana', 'Brana', 'brana.glb', BRANA),
  hero('figure.hedda', 'Hedda', 'hedda.glb', HEDDA),
  hero('figure.man', 'Man', 'man.glb', MAN),
  hero('figure.woman', 'Woman', 'woman.glb', WOMAN),
  hero('figure.imp', 'Cinder imp', 'imp.glb', IMP, 'figure.humanoid', (look) => Number(look['height'] ?? 0.7) / 0.7),
  hero('figure.rat', 'Giant rat', 'rat.glb', RAT, 'figure.beast', (look) => Number(look['size'] ?? 0.42) / 0.42),
  hero('figure.hound', 'Hound', 'hound.glb', HOUND, 'figure.beast', (look) => Number(look['size'] ?? 0.5) / 0.5),
  hero('figure.wolf', 'Wolf', 'wolf.glb', WOLF, 'figure.beast', (look) => Number(look['size'] ?? 0.55) / 0.55),
]
