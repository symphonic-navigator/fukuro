// Do the scenes of a game fit its stories, and can one play them? Says in sentences what is wrong.
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { existsSync } from 'node:fs'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Atlas, factionsOf, groundOf, inspectScene, mannerFaults, runaways, musicFaults, sceneFaults, squareAt, showFaults, statesOf, type Faction, type Finding, type Scene } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { cutSquares, squareKey } from '@fukuro/world'
import { codeIn } from './code-folder.ts'
import type { GameFolder } from './game-folder.ts'
import { musicFolderProblems, scriptsIn } from './music-folder.ts'
import { readScenes } from './scenes-folder.ts'
import { readScene } from './src/scene-file.ts'
import { itemsOfStories, Library, effectFaults, sequenceFaults, type StoryFolder } from './src/story/library.ts'
import { charactersOf, thingsOf } from './src/story/names.ts'
import { storyNames } from './stories-plugin.ts'

async function readStories(dir: string): Promise<Record<string, StoryFolder>> {
  const folders: Record<string, StoryFolder> = {}
  for (const name of storyNames(dir)) {
    const folder: StoryFolder = { definitions: loadFolder(join(dir, name), dir) }
    for (const part of ['hooks', 'words', 'sequences'] as const) {
      const file = join(dir, name, `${part}.ts`)
      if (existsSync(file)) Object.assign(folder, { [part]: (await import(/* @vite-ignore */ pathToFileURL(file).href) as Record<string, unknown>)[part] })
    }
    folders[name] = folder
  }
  return folders
}
const among = (known: string[]) => (known.length > 0 ? ` There are: ${known.join(', ')}.` : ' There are none yet.')

/** Everything of a game that its scenes need: definitions, stories, code and assets. */
export async function openGame(game: GameFolder) {
  const folders = await readStories(game.stories)
  const definitions = [...loadDefinitions(), ...game.content.flatMap((dir) => loadDefinitions(dir))]
  const content = rulesContent(definitions, itemsOfStories(folders, definitions))
  const library = new Library(folders, content)
  const code = await codeIn(game.code)
  const engine = new Set(BASE_ASSETS.map((asset) => asset.id))
  const own = code.assets.filter(({ id }, i, all) => !engine.has(id) && all.findIndex((it) => it.id === id) === i)
  const catalog = new Catalog(BASE_ASSETS, own)
  const assets = new Set([...engine, ...own.map((asset) => asset.id)])
  /** The factions of the story a scene tells. A story that cannot be read has none. */
  const factions = (scene: Scene): Record<string, Faction> => {
    try { return scene.story !== undefined && folders[scene.story] ? factionsOf(library.find(scene.story)!) : {} } catch { return {} }
  }
  const scenes = readScenes(game.scenes)
  /** A scene by the name of its file, ready to be looked at from above or fought through. */
  const scene = (name: string): Scene => {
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
  const { folders, content, library, code, engine, catalog, assets, factions: factionsFor, scenes: sceneFiles } = await openGame(game)
  const codeProblems = [...code.problems, ...code.assets.filter(({ id }) => engine.has(id)).map(({ id }) => `code: the engine has an asset "${id}" already.`)]

  const scripts = await scriptsIn(game.music)

  const checkScene = (scene: Scene, name: string): string[] => {
    const problems = [...musicFaults(scene, scripts), ...showFaults(scene, code)]
    if (scene.story === undefined) for (const { show, when } of scene.shows) if (when) problems.push(`the show "${show}" asks for "${when.state}", but the scene has no story.`)
    const nameless = [scene.floor, ...(scene.land ? [scene.land] : []), ...scene.walls.map((w) => w.asset), ...scene.props.map((p) => p.asset), ...scene.floors.map((f) => f.asset), ...scene.stairs.map((f) => f.asset), ...scene.objects.map((o) => o.asset)].filter((id) => !assets.has(id))
    for (const id of new Set(nameless)) problems.push(`there is no "${id}" to put down.${among([...assets].filter((known) => known.split('.')[0] === id.split('.')[0]))}`)
    if (nameless.length === 0) {
      const ground = groundOf(scene, catalog.footprint, catalog.land)
      const { spots, squareOf } = cutSquares(ground, { objects: statesOf(scene) })
      const taken = new Map<string, string>()
      const [width, height] = scene.size
      for (const { key, at, height: up } of scene.creatures) {
        const [x, y] = [Math.floor(at[0]), Math.floor(at[1])]
        const place = squareAt(ground, squareOf, { at, height: up })
        const square = squareKey(place.x, place.y, place.layer)
        if (x < 0 || y < 0 || x >= width || y >= height) problems.push(`${key} stands outside of the scene.`)
        else if (!spots.has(square)) problems.push(`${key} stands in a wall or in furniture, at [${at.join(', ')}].`)
        if (taken.has(square)) problems.push(`${key} stands where ${taken.get(square)} stands, at [${at.join(', ')}].`)
        taken.set(square, key)
      }
      problems.push(...sceneFaults(scene, ground, factionsFor(scene)))
      for (const { severity, where, text, code: kind } of inspectScene(new Atlas(scene, ground, content, catalog.footprint, { landOf: catalog.land, factions: factionsFor(scene), scripts: code.fights }), { scripts: code.fights })) {
        const line = `scenes/${name}.yaml: ${where}: ${text}`
        found({ severity, code: kind, where, text, scene: name, line })
        if (severity === 'fault') problems.push(`${where}: ${text}`)
        else hint(`${line} (${kind})`)
      }
    }
    problems.push(...mannerFaults(scene, content))
    const parts = scene.land === undefined ? {} : catalog.land(scene.land)?.parts ?? {}
    for (const [part, rules] of Object.entries(scene.parts ?? {})) {
      if (!parts[part]) problems.push(`the place has no part "${part}".${among(Object.keys(parts))}`)
      else for (const { shows } of rules) if (!parts[part].includes(shows)) problems.push(`the part ${part} cannot look "${shows}".${among(parts[part])}`)
    }
    const objects = scene.objects.map((o) => o.key)
    for (const o of scene.objects) if (o.kind === 'lever') for (const { set } of o.does) if (!objects.includes(set)) problems.push(`${o.key} sets off "${set}", which is not among the objects.${among(objects)}`)
    for (const { through } of scene.links) if (through !== undefined && !objects.includes(through)) problems.push(`a link leads through "${through}", which is not among the objects.${among(objects)}`)
    const deeds = scene.fights.flatMap((f) => f.events.flatMap((e, i) => e.do.flatMap((d) => ('effects' in d ? [{ effects: d.effects, of: `the event ${e.key ?? i + 1} of the fight "${f.key}"` }] : []))))
    if (scene.story === undefined) return [...problems, ...deeds.map(({ of }) => `${of} has effects, but the scene has no story.`)]
    if (!folders[scene.story]) return [...problems, `there is no story "${scene.story}".${among(library.names)}`]
    let story
    try {
      story = library.find(scene.story)
    } catch (error) {
      return [...problems, `the story "${scene.story}" cannot be read: ${(error as Error).message}`]
    }
    for (const fault of sequenceFaults(story!, folders[scene.story]!.sequences)) problems.push(`the story "${scene.story}": ${fault}`)
    for (const { effects, of } of deeds) problems.push(...effectFaults(story!, effects, of))
    problems.push(...runaways(scene, content, story!.content.all('quest')))
    const [characters, things] = [charactersOf(story).map((c) => c.value), thingsOf(story).map((t) => t.value)]
    for (const { key, character } of scene.creatures) if (character && !character.startsWith('hero:') && !characters.includes(character)) problems.push(`${key} is "${character}", whom the story does not know.${among(characters)}`)
    const states = story!.content.all('state').map((state) => state.id)
    for (const { show, when } of scene.shows) if (when && !states.includes(when.state)) problems.push(`the show "${show}" asks for "${when.state}", which the story does not know.${among(states)}`)
    for (const [part, rules] of Object.entries(scene.parts ?? {})) for (const { state } of rules) if (!states.includes(state)) problems.push(`the part ${part} asks for "${state}", which the story does not know.${among(states)}`)
    for (const { key, opens } of scene.spots) if (!things.includes(opens)) problems.push(`the spot ${key} opens "${opens}", which is no place of the story and no dialogue with "thing: true".${among(things)}`)
    if (!scene.creatures.some((c) => c.hero && (c.side ?? 'heroes') === 'heroes' && !c.character)) problems.push('nobody is there to play. It needs a creature with "hero" and without "character".')
    return problems
  }
  const scenes = Object.keys(sceneFiles)
  for (const screen of code.screens) if (screen.scene !== undefined && !scenes.includes(screen.scene)) codeProblems.push(`code: the screen "${screen.name}" wants the scene "${screen.scene}", which is not there.${among(scenes)}`)
  return [...codeProblems, ...musicFolderProblems(game.music, scripts), ...Object.entries(sceneFiles).flatMap(([name, text]) => {
    const read = readScene(text, content)
    return (read.ok ? checkScene(read.scene, name) : [read.problem]).map((problem) => `scenes/${name}.yaml: ${problem}`)
  })]
}
