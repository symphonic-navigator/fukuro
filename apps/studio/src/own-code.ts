// The code of the game, and that of its mods on top.
import gameCode from 'virtual:game-code'
import { bytesOf } from '@fukuro/assets-heroes'
import { openCode, type OpenCode } from '@fukuro/game'
import { modOf } from '@fukuro/rules'

export const ownCode = gameCode.reduce<OpenCode | undefined>((below, { layer, code: make, files }) => openCode(make, {
  has: (name) => Object.hasOwn(files, name),
  file: async (name) => { if (!Object.hasOwn(files, name)) throw new Error(`there is no file "${name}" in code/files`); return bytesOf(await files[name]!()) },
}, below && { code: below, mod: modOf(layer) }), undefined)!
