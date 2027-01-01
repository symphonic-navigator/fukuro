// Figures of a game that come from its own model files in "code/files".
import { figureFromFile, mimicFromFile, serpentFromFile, type FigureFromFile, type MimicFromFile, type SerpentFromFile } from '@fukuro/assets-base'
import type { FigureAsset } from '@fukuro/render'
import type { Engine } from './contract.ts'

export { heldShield, heldWeapon, SHIELDS, WEAPONS } from '@fukuro/assets-base'
export type { FigureAsset, Grip, ModelInfo } from '@fukuro/render'
/** For things and places from model files: `const { scene } = await readGlb(await engine.file('hut.glb'))`. One after the other, and again if a browser drops a picture. */
export { readGlb } from '@fukuro/render'
/** `file`: its name in "code/files". While it is missing, a figure built by code stands in. */
export const modelFrom = (engine: Engine, { file, ...figure }: Omit<FigureFromFile, 'here' | 'bytes'> & { file: string }): FigureAsset =>
  figureFromFile({ ...figure, here: () => engine.has(file), bytes: () => engine.file(file) })
/** The same for a body without legs, such as a snake or an eel: it lies straight in the file and needs bones, but no clips. */
export const serpentFrom = (engine: Engine, { file, ...figure }: Omit<SerpentFromFile, 'here' | 'bytes'> & { file: string }): FigureAsset =>
  serpentFromFile({ ...figure, here: () => engine.has(file), bytes: () => engine.file(file) })
/** A mimic that wears the chest of a file, so that it looks like the chests of your game: docs/cookbook/disguise-somebody-as-a-chest.md */
export const mimicFrom = (engine: Engine, { file, ...figure }: Omit<MimicFromFile, 'here' | 'bytes'> & { file: string }): FigureAsset =>
  mimicFromFile({ ...figure, here: () => engine.has(file), bytes: () => engine.file(file) })
