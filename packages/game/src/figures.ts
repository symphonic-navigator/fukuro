// Figures of a game that come from its own model files in "code/files".
import { figureFromFile, type FigureFromFile } from '@fukuro/assets-base'
import type { FigureAsset } from '@fukuro/render'
import type { Engine } from './contract.ts'

export { heldShield, heldWeapon, SHIELDS, WEAPONS } from '@fukuro/assets-base'
export type { FigureAsset, Grip, ModelInfo } from '@fukuro/render'
/** `file`: its name in "code/files". While it is missing, a figure built by code stands in. */
export const modelFrom = (engine: Engine, { file, ...figure }: Omit<FigureFromFile, 'here' | 'bytes'> & { file: string }): FigureAsset =>
  figureFromFile({ ...figure, here: () => engine.has(file), bytes: () => engine.file(file) })
