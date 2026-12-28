// The folder of a game: game.yaml, and beside it "scenes", "stories", "music", "movements", "interface", "code" and "content". The repository of the engine is one too.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { ExperienceSchema } from '@fukuro/rules'
import { SKIN_NAMES } from '@fukuro/ui/skins'
import { GameSettingsSchema } from '@fukuro/story'
import { z } from 'zod'
import { lookNames } from './interface-folder.ts'

export const ENGINE = fileURLToPath(new URL('../../', import.meta.url))
const GameSchema = z.strictObject({
  /** Keeps the saves of several games apart. Never change it once somebody plays. */
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'only small letters, digits and hyphens'),
  name: z.string().min(1),
  /** The scene that opens first: a file in "scenes", without ".yaml". */
  start: z.string().optional(),
  /** Shown to players and written into saves and reports. Raise it with every release. */
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'three numbers with dots, such as 0.1.0').default('0.1.0'),
  /** The curve of the levels, and what is worth how much. docs/cookbook/set-the-pace-of-levels.md */
  experience: ExperienceSchema.optional(),
  /** Definitions of the engine that this game goes without, or says anew in "content": [leaning.good-and-evil]. */
  without: z.array(z.string()).optional(),
  /** The rules of the house for all stories of the game, such as `night: rulebook`. docs/cookbook/set-the-rules-of-the-house.md */
  settings: GameSettingsSchema.optional(),
  /** The look of the interface until a story changes it. docs/cookbook/change-the-look-of-the-interface.md */
  interface: z.string().optional(),
})
export type GameInfo = z.infer<typeof GameSchema>
export interface GameFolder extends GameInfo {
  dir: string
  /** The file with the steps that bring old saves up to date. */
  saves: string | null
  scenes: string
  stories: string
  /** Recordings, lists of tracks, and scripts that choose. */
  music: string
  /** How people of this game move. Those of the engine are for every game. */
  movements: string
  /** Pictures of scenes from above, for the player's map. */
  maps: string
  /** Shaders, shows, panels, looks and screens. */
  code: string
  /** Looks of the interface, symbols and pictures of items. */
  looks: string
  /** Folders with definitions of the game, on top of those of the engine. */
  content: string[]
}

/** The text of game.yaml. Throws what is wrong with it, one sentence a line. `looks`: those of the game. Without them nobody asks whether the look is there. */
export function readGameInfo(text: string, looks?: readonly string[]): GameInfo {
  const read = GameSchema.safeParse(parse(text))
  if (!read.success) throw new Error(read.error.issues.map((issue) => `${issue.path.join('.') || 'the file'}: ${issue.message}`).join('\n'))
  const { interface: look } = read.data
  const all = [...SKIN_NAMES, ...looks ?? []]
  if (looks && look !== undefined && !all.includes(look)) throw new Error(`interface: there is no look "${look}". There are: ${all.join(', ')}.`)
  return read.data
}
/** Without a folder: the game that FUKURO_GAME names, otherwise the repository of the engine. */
export function gameFolder(folder: string = process.env['FUKURO_GAME'] ?? ENGINE): GameFolder {
  const dir = resolve(folder)
  const file = join(dir, 'game.yaml')
  if (!existsSync(file)) throw new Error(`${dir} is no game: it has no game.yaml. docs/cookbook/start-a-game.md says what belongs into it.`)
  let info: GameInfo
  try {
    info = readGameInfo(readFileSync(file, 'utf8'), lookNames(join(dir, 'interface')))
  } catch (error) {
    throw new Error((error as Error).message.split('\n').map((line) => `${file}: ${line}`).join('\n'))
  }
  const scenes = join(dir, 'scenes')
  if (info.start !== undefined && !existsSync(join(scenes, `${info.start}.yaml`))) throw new Error(`${file}: start: there is no scenes/${info.start}.yaml`)
  const content = join(dir, 'content')
  const saves = join(dir, 'saves.ts')
  return { ...info, dir, saves: existsSync(saves) ? saves : null, scenes, stories: join(dir, 'stories'), music: join(dir, 'music'), movements: join(dir, 'movements'), maps: join(dir, 'maps'), looks: join(dir, 'interface'), code: join(dir, 'code'), content: existsSync(content) ? [content] : [] }
}
