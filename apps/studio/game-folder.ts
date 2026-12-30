// The folder of a game, and those of mods that lie on top of it. A game has game.yaml, a mod has mod.yaml, and beside it "scenes", "stories", "music", "sounds", "movements", "interface", "code" and "content". The repository of the engine is one too.
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { delimiter, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { ExperienceSchema, MOD } from '@fukuro/rules'
import { SKIN_NAMES } from '@fukuro/ui/skins'
import { SaidLevelRulesSchema } from '@fukuro/crpg'
import { GameSettingsSchema } from '@fukuro/story'
import { z } from 'zod'
import { lookNames } from './interface-folder.ts'
import type { Place } from './layers.ts'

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
  /** What lies below the game: "rules" is everything the rulebook has, "nothing" is nothing at all. docs/cookbook/change-what-the-engine-brings.md */
  base: z.enum(['rules', 'nothing']).default('rules'),
  /** Definitions of the engine that this game goes without: [leaning.good-and-evil]. */
  without: z.array(z.string()).optional(),
  /** The rules of the house for all stories of the game, such as `night: rulebook`. docs/cookbook/set-the-rules-of-the-house.md */
  settings: GameSettingsSchema.optional(),
  /** The level a game begins with, and what players may change about it. docs/cookbook/make-a-level-of-difficulty.md */
  difficulty: SaidLevelRulesSchema.optional(),
  /** The look of the interface until a story changes it. docs/cookbook/change-the-look-of-the-interface.md */
  interface: z.string().optional(),
})
export type GameInfo = z.infer<typeof GameSchema>
/** mod.yaml. Everything else in the folder of a mod is as in the folder of a game. */
const ModSchema = z.strictObject({
  /** Stands in front of everything new it brings: item.frost-axe, scenes/frost-hall.yaml. Saves know it, so it never changes. */
  id: GameSchema.shape.id,
  name: z.string().min(1),
  doc: z.string().optional(),
  version: GameSchema.shape.version,
  /** The ids of the games it is for. Without them it is for every game. */
  games: z.array(z.string()).optional(),
  experience: GameSchema.shape.experience,
  without: GameSchema.shape.without,
  settings: GameSchema.shape.settings,
  difficulty: GameSchema.shape.difficulty,
})
export type ModInfo = z.infer<typeof ModSchema>
/** What a game and a mod have in common. */
interface Folders {
  dir: string
  scenes: string
  stories: string
  /** Recordings, lists of tracks, and scripts that choose. */
  music: string
  /** Recordings of steps, blows and weather. Those of the engine are for every game. */
  sounds: string
  /** How people of this game move. Those of the engine are for every game. */
  movements: string
  /** Pictures of scenes from above, for the player's map. */
  maps: string
  /** Code that decides something: handlers of the rules, story hooks, scripts for fights and music. */
  scripts: string
  /** Shaders, shows, panels, looks and screens. */
  code: string
  /** Looks of the interface, symbols and pictures of items. */
  looks: string
  /** Folders with definitions. */
  content: string[]
}
export interface ModFolder extends ModInfo, Folders { /** "mod:" and its id. */ layer: string }
export interface GameFolder extends GameInfo, Folders {
  /** The file with the steps that bring old saves up to date. */
  saves: string | null
  /** From below to above. */
  mods: ModFolder[]
  /** The definitions of the game and its mods, for the rules. */
  layers: { layer: string; content: string[]; without?: string[] | undefined }[]
}
type Kind = 'scenes' | 'stories' | 'music' | 'sounds' | 'movements' | 'maps' | 'scripts' | 'code' | 'looks'
/** The folders of one kind, from below to above: that of the game, then those of its mods. */
export const placesIn = <K extends Kind>(game: Pick<GameFolder, 'name' | 'mods'> & Record<K, string>, kind: K): Place[] => [{ layer: game.name, dir: game[kind] }, ...game.mods.map((mod) => ({ layer: mod.layer, dir: mod[kind] }))]
/** The game and its mods, from below to above. */
export const layersOf = <G extends object, M extends object>(game: G & { mods: readonly M[] }): (G | M)[] => [game, ...game.mods]
const foldersIn = (dir: string): Folders => {
  const content = join(dir, 'content')
  return { dir, scenes: join(dir, 'scenes'), stories: join(dir, 'stories'), music: join(dir, 'music'), sounds: join(dir, 'sounds'), movements: join(dir, 'movements'), maps: join(dir, 'maps'), looks: join(dir, 'interface'), scripts: join(dir, 'scripts'), code: join(dir, 'code'), content: existsSync(content) ? [content] : [] }
}
/** The folder of a mod. */
export function modFolder(folder: string): ModFolder {
  const dir = resolve(folder)
  const file = join(dir, 'mod.yaml')
  if (!existsSync(file)) throw new Error(`${dir} is no mod: it has no mod.yaml. docs/cookbook/make-a-mod.md says what belongs into it.`)
  const read = ModSchema.safeParse(parse(readFileSync(file, 'utf8')))
  if (!read.success) throw new Error(read.error.issues.map((issue) => `${file}: ${issue.path.join('.') || 'the file'}: ${issue.message}`).join('\n'))
  return { ...read.data, ...foldersIn(dir), layer: `${MOD}${read.data.id}` }
}

/** The text of game.yaml. Throws what is wrong with it, one sentence a line. `looks`: those of the game. Without them nobody asks whether the look is there. */
export function readGameInfo(text: string, looks?: readonly string[]): GameInfo {
  const read = GameSchema.safeParse(parse(text))
  if (!read.success) throw new Error(read.error.issues.map((issue) => `${issue.path.join('.') || 'the file'}: ${issue.message}`).join('\n'))
  const { interface: look } = read.data
  const all = [...new Set([...SKIN_NAMES, ...looks ?? []])]
  if (looks && look !== undefined && !all.includes(look)) throw new Error(`interface: there is no look "${look}". There are: ${all.join(', ')}.`)
  return read.data
}
const real = (dir: string): string => { try { return realpathSync(dir) } catch { return resolve(dir) } }
/** The mods that FUKURO_MODS names for the game in FUKURO_GAME. No other game gets them. */
const modsFor = (dir: string): string[] => (real(process.env['FUKURO_GAME'] ?? ENGINE) === real(dir) ? (process.env['FUKURO_MODS'] ?? '').split(delimiter).filter(Boolean) : [])
/** Without a folder: the game that FUKURO_GAME names, otherwise the repository of the engine. `mods`: folders, from below to above. */
export function gameFolder(folder: string = process.env['FUKURO_GAME'] ?? ENGINE, mods: readonly string[] = modsFor(folder)): GameFolder {
  const dir = resolve(folder)
  const file = join(dir, 'game.yaml')
  if (!existsSync(file)) throw new Error(`${dir} is no game: it has no game.yaml. docs/cookbook/start-a-game.md says what belongs into it.`)
  let info: GameInfo
  try {
    info = readGameInfo(readFileSync(file, 'utf8'), lookNames(join(dir, 'interface')))
  } catch (error) {
    throw new Error((error as Error).message.split('\n').map((line) => `${file}: ${line}`).join('\n'))
  }
  if (info.start !== undefined && !existsSync(join(dir, 'scenes', `${info.start}.yaml`))) throw new Error(`${file}: start: there is no scenes/${info.start}.yaml`)
  const above = mods.map(modFolder)
  for (const [i, { id, name, dir: where, games }] of above.entries()) {
    if (above.findIndex((it) => it.id === id) !== i) throw new Error(`${where}: there are two mods "${id}".`)
    if (games && !games.includes(info.id)) throw new Error(`${where}: "${name}" is for other games: ${games.join(', ')}.`)
  }
  const folders = foldersIn(dir)
  const saves = join(dir, 'saves.ts')
  const layers = [{ layer: info.name, content: folders.content, without: info.without }, ...above.map(({ layer, content, without }) => ({ layer, content, without }))]
  return { ...info, ...folders, saves: existsSync(saves) ? saves : null, mods: above, layers }
}
