// Do the scenes of a game fit its stories, and can one play them? Says in sentences what is wrong.
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { existsSync } from 'node:fs'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { joined, journeyFaults, type Finding, type Scene } from '@fukuro/crpg'
import { faultsOfLines } from '@fukuro/game'
import { Catalog } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { definitionsOf } from '@fukuro/rules-data/node'
import { withGameSettings } from '@fukuro/story'
import { loadFolder } from '@fukuro/story/node'
import { codeIn } from './code-folder.ts'
import type { GameFolder } from './game-folder.ts'
import { interfaceIn, lookNames } from './interface-folder.ts'
import { musicFolderProblems, scriptsIn } from './music-folder.ts'
import { movementFiles } from './movements-plugin.ts'
import { oldCopies } from './parts-folder.ts'
import { readRepertoire } from './src/movements.ts'
import { readScenes } from './scenes-folder.ts'
import { among, checkScene, factionsIn, scenesIn } from './src/scene-check.ts'
import { readScene } from './src/scene-file.ts'
import { itemsOfStories, Library, type StoryFolder } from './src/story/library.ts'
import { storyNames } from './stories-plugin.ts'

async function readStories({ stories: dir, settings }: GameFolder): Promise<Record<string, StoryFolder>> {
  const folders: Record<string, StoryFolder> = {}
  for (const name of storyNames(dir)) {
    const folder: StoryFolder = { definitions: withGameSettings(loadFolder(join(dir, name), dir), settings) }
    for (const part of ['hooks', 'words', 'sequences'] as const) {
      const file = join(dir, name, `${part}.ts`)
      if (existsSync(file)) Object.assign(folder, { [part]: (await import(/* @vite-ignore */ pathToFileURL(file).href) as Record<string, unknown>)[part] })
    }
    folders[name] = folder
  }
  return folders
}

/** Everything of a game that its scenes need: definitions, stories, code and assets. */
export async function openGame(game: GameFolder) {
  const folders = await readStories(game)
  const definitions = definitionsOf(game)
  const content = rulesContent(definitions, itemsOfStories(folders, definitions))
  const library = new Library(folders, content)
  const code = await codeIn(game.code)
  const engine = new Set(BASE_ASSETS.map((asset) => asset.id))
  const own = code.assets.filter(({ id }, i, all) => !engine.has(id) && all.findIndex((it) => it.id === id) === i)
  const catalog = new Catalog(BASE_ASSETS, own)
  const assets = new Set([...engine, ...own.map((asset) => asset.id)])
  const factions = (scene: Scene) => factionsIn(scene, library)
  const scenes = readScenes(game.scenes)
  /** A scene by the name of its file, ready to be looked at from above or fought through. */
  const scene = (name: string): Scene => joined(written(name), written)
  const written = (name: string): Scene => {
    if (scenes[name] === undefined) throw new Error(`There is no scene "${name}".${among(Object.keys(scenes))}`)
    const read = readScene(scenes[name], content)
    if (!read.ok) throw new Error(`scenes/${name}.yaml: ${read.problem}`)
    return read.scene
  }
  return { folders, content, library, code, engine, catalog, assets, factions, scenes, scene }
}
/** Something the inspection of a scene has found. `line` is how people read it. */
export interface Found extends Finding { scene: string; line: string }
/** `found`: hears of everything an inspection finds, as data. `hint`: hears of what may be meant that way. */
export async function sceneProblems(game: GameFolder, hint: (text: string) => void = () => undefined, found: (it: Found) => void = () => undefined): Promise<string[]> {
  const { content, library, code, engine, catalog, scenes: sceneFiles } = await openGame(game)
  const codeProblems = [...code.problems, ...code.assets.filter(({ id }) => engine.has(id)).map(({ id }) => `code: the engine has an asset "${id}" already.`)]

  const scripts = await scriptsIn(game.music)

  const others = scenesIn(() => sceneFiles, (text) => { const read = readScene(text, content); return read.ok ? read.scene : null }, lookNames(game.looks))
  const journeys = Object.entries(library.folders).flatMap(([name, { definitions }]) => definitions.flatMap(({ data, source }) => journeyFaults(data, others, source ? `stories/${source.replaceAll('\\', '/')}` : `stories/${name}`)))
  const problemsOf = (scene: Scene, name: string): string[] => checkScene(scene, { content, library, catalog, scripts, code, scenes: others }, name).flatMap(({ line: text, ...it }) => {
    const line = `scenes/${name}.yaml: ${text}`
    if (it.code !== 'other') found({ ...it, scene: name, line })
    if (it.severity === 'fault') return [text]
    hint(`${line} (${it.code})`)
    return []
  })
  const scenes = Object.keys(sceneFiles)
  for (const screen of code.screens) if (screen.scene !== undefined && !scenes.includes(screen.scene)) codeProblems.push(`code: the screen "${screen.name}" wants the scene "${screen.scene}", which is not there.${among(scenes)}`)
  const own = interfaceIn(game.looks, new Set(content.ofKind('item').map((it) => it.id.slice('item.'.length))))
  for (const text of oldCopies(game.code)) hint(text)
  return [...codeProblems, ...own.problems, ...faultsOfLines(own.lines, code), ...journeys, ...musicFolderProblems(game.music, scripts), ...readRepertoire(movementFiles(game.movements)).problems.map((line) => `movements/${line}`), ...Object.entries(sceneFiles).flatMap(([name, text]) => {
    const read = readScene(text, content)
    return (read.ok ? problemsOf(read.scene, name) : [read.problem]).map((problem) => `scenes/${name}.yaml: ${problem}`)
  })]
}
