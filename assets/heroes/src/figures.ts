// Heroes with a model of their own. Without the file, or until it has arrived, the figure built by code stands in.
import { BASE_ASSETS, heldWeapon, TWO_HANDED } from '@fukuro/assets-base'
import { modelFigure, readModel, type FigureAsset, type Look, type Model, type ModelInfo } from '@fukuro/render'
import { fileBytes, hasFile } from './files.ts'

/** Pieces of the clips in `brana.glb`. */
export const BRANA: ModelInfo = {
  height: 1.19,
  bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand', feet: ['LeftFoot', 'RightFoot'] },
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
  bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand', feet: ['LeftFoot', 'RightFoot'] },
  grips: { right: { at: [-0.58, 0.9, 0.05], up: [0, 0.3, 1], edge: [0, -1, 0.3] }, left: { at: [0.58, 0.9, 0.05], up: [0, 0.3, 1], edge: [0, -1, 0.3] } },
  poses: {
    idle: { clip: 'idle' }, talk: { clip: 'talk' }, walk: { clip: 'walk', rate: 2.4 }, swing: { clip: 'swing', from: 0.3, hit: 1.15, to: 2.2 }, hurt: { clip: 'hurt', hit: 0.4 }, dodge: { clip: 'hurt', hit: 0.3, to: 0.8 },
  },
  seconds: { walk: 0.32, swing: 1, hurt: 0.6, dodge: 0.5 },
}
/** Clips made by `tools/rig-beast.ts`. */
export const RAT: ModelInfo = {
  height: 0.45, falls: 'side',
  bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand' },
  poses: { idle: { clip: 'idle' }, walk: { clip: 'walk' }, bite: { clip: 'bite', hit: 0.5 }, hurt: { clip: 'hurt', hit: 0.3 }, dodge: { clip: 'dodge', hit: 0.45 } },
  seconds: { walk: 0.17, bite: 0.8, hurt: 0.45, dodge: 0.55 },
}

/** Another figure stands in until the model is there. `sizeOf` reads from the look how big it is, 1 is the size of the model. */
function hero(id: string, name: string, file: string, info: ModelInfo, standInId = 'figure.humanoid', sizeOf = (look: Look) => Number(look['height'] ?? 1)): FigureAsset {
  const standIn = BASE_ASSETS.find((asset): asset is FigureAsset => asset.id === standInId && asset.group === 'figure')!
  let model: Model | null = null
  let coming: Promise<void> | null = null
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
      return modelFigure(model, kind === 'bow' ? { left: thing } : { right: thing, both: kind !== null && TWO_HANDED.has(kind) }, sizeOf(look))
    },
  }
}
export const HERO_ASSETS: FigureAsset[] = [
  hero('figure.brana', 'Brana', 'brana.glb', BRANA),
  hero('figure.hedda', 'Hedda', 'hedda.glb', HEDDA),
  hero('figure.rat', 'Giant rat', 'rat.glb', RAT, 'figure.beast', (look) => Number(look['size'] ?? 0.42) / 0.42),
]
