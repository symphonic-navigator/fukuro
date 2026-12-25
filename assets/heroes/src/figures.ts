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

const standIn = BASE_ASSETS.find((asset): asset is FigureAsset => asset.id === 'figure.humanoid' && asset.group === 'figure')!

function hero(id: string, name: string, file: string, info: ModelInfo): FigureAsset {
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
      return modelFigure(model, kind === 'bow' ? { left: thing } : { right: thing, both: kind !== null && TWO_HANDED.has(kind) }, Number(look['height'] ?? 1))
    },
  }
}
export const HERO_ASSETS: FigureAsset[] = [hero('figure.brana', 'Brana', 'brana.glb', BRANA)]
