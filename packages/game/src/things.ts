// Things of a game that come from its own model files in "code/files", for the list in the Studio and for every scene.
import { propFromFile, type PropFromFile } from '@fukuro/assets-base'
import type { PropAsset } from '@fukuro/render'
import type { Engine } from './contract.ts'

export type { PropAsset } from '@fukuro/render'
/** For materials of your own: they make way for the camera, and take the `tint` of a scene. */
export { dissolving, tinted } from '@fukuro/render'
/** Stones from a few numbers, for the list as well: docs/cookbook/make-a-stone.md */
export { stoneProp, type LaidStone, type StoneProp } from '@fukuro/assets-base'
export type PropOfGame = PropFromFile & { /** Its name in "code/files". */ file: string }
/** While the file is missing, a plain block of the same size stands in. */
export const propFrom = (engine: Engine, prop: PropOfGame): PropAsset =>
  propFromFile({ ...prop, here: () => engine.has(prop.file), bytes: () => engine.file(prop.file) })
