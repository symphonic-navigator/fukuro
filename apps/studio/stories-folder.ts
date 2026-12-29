// The stories of a game, with what mods have laid over them.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { closest, fill, lay, type Cover } from '@fukuro/rules'
import { levelRulesOf, type LevelRules } from '@fukuro/crpg'
import { withGameSettings, type GameSettings, type RawDefinition } from '@fukuro/story'
import { loadFolder } from '@fukuro/story/node'
import { layersOf, placesIn, type GameFolder } from './game-folder.ts'
import { layCode, type StoryCode, type StoryFolder } from './src/story/library.ts'

export const PARTS = ['hooks', 'words', 'sequences'] as const
export type Told = Pick<GameFolder, 'name' | 'stories' | 'settings' | 'mods'>
const foldersIn = (dir: string) => (!existsSync(dir) ? [] : readdirSync(dir, { withFileTypes: true }).filter((it) => it.isDirectory() && it.name !== 'node_modules').map((it) => it.name))
/** The folders in "stories" that hold a story: those with settings, in the game or in a mod. */
export const storyNames = (game: Pick<GameFolder, 'name' | 'stories' | 'mods'>): string[] =>
  [...new Set(placesIn(game, 'stories').flatMap(({ dir }) => foldersIn(dir).filter((name) => existsSync(join(dir, name, 'settings.yaml')))))].sort()

/** The definitions of a story as they count. Below: the settings of the game. Above: definitions and settings of its mods. */
export function storyIn(game: Told, name: string): { definitions: RawDefinition[]; covers: Cover[]; faults: string[] } {
  const written = placesIn(game, 'stories').flatMap(({ layer, dir }, i) => (existsSync(join(dir, name)) ? loadFolder(join(dir, name), dir).map((it) => ({ ...it, ...(i === 0 ? {} : { layer }) })) : []))
  // Without mods nothing is to be laid, and lines in messages stay exact.
  if (game.mods.length === 0) return { definitions: withGameSettings(written, game.settings), covers: [], faults: [] }
  const has = written.some((it) => (it.data as { id?: unknown } | null)?.id === 'settings')
  const told = has ? written : [...written, { data: { id: 'settings' } }]
  const own = game.mods.flatMap(({ layer, settings }): (RawDefinition & { layer: string })[] => (settings ? [{ data: { change: 'settings', ...settings }, layer, source: 'mod.yaml' }] : []))
  const { definitions, covers, faults } = lay([...withGameSettings(told, game.settings), ...own], { bottom: game.name, near: closest })
  return {
    definitions: definitions.map(({ layer: _, ...it }: RawDefinition & { layer?: string }) => it),
    covers: covers.map((it) => ({ ...it, id: `stories/${name}: ${it.id}` })),
    faults: faults.map(({ source, id, path, message }) => `stories/${source}: ${id} → ${path}: ${message}`),
  }
}
/** The files with the code of a story, from below to above. */
export const codeOfStory = (game: Pick<GameFolder, 'name' | 'stories' | 'mods'>, name: string): { part: typeof PARTS[number]; file: string }[][] =>
  placesIn(game, 'stories').map(({ dir }) => PARTS.map((part) => ({ part, file: join(dir, name, `${part}.ts`) })).filter(({ file }) => existsSync(file)))

export async function readStories(game: Told): Promise<{ folders: Record<string, StoryFolder>; covers: Cover[]; faults: string[] }> {
  const folders: Record<string, StoryFolder> = {}
  const [covers, faults]: [Cover[], string[]] = [[], []]
  for (const name of storyNames(game)) {
    const told = storyIn(game, name)
    covers.push(...told.covers)
    faults.push(...told.faults)
    const code: StoryCode[] = []
    for (const files of codeOfStory(game, name)) {
      const own: StoryCode = {}
      for (const { part, file } of files) Object.assign(own, { [part]: (await import(/* @vite-ignore */ pathToFileURL(file).href) as Record<string, unknown>)[part] })
      code.push(own)
    }
    folders[name] = { definitions: told.definitions, ...layCode(code) }
  }
  return { folders, covers, faults }
}
/** The settings for scenes without a story. */
export const houseOf = (game: Pick<GameFolder, 'settings' | 'mods'>): GameSettings | undefined => {
  const all = layersOf(game).flatMap(({ settings }) => settings ?? [])
  return all.length === 0 ? undefined : all.reduce((below, above) => fill(below, above) as GameSettings)
}
/** What the game says about its levels of difficulty, with its mods above it. */
export const levelRulesIn = (game: Pick<GameFolder, 'difficulty' | 'mods'>): LevelRules => levelRulesOf(...layersOf(game).map(({ difficulty }) => difficulty))
