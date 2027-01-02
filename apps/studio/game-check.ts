// Do the scenes of a game fit its stories, and can one play them? Says in sentences what is wrong.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { joined, journeyFaults, type Finding, type Scene } from '@fukuro/crpg'
import { faultsOfLines } from '@fukuro/game'
import { combatFaults } from '@fukuro/game/scripts'
import { Catalog, withOwn } from '@fukuro/render'
import type { Cover } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { laidDefinitions } from '@fukuro/rules-data/node'
import type { CombatWords } from '@fukuro/story'
import { codeIn } from './code-folder.ts'
import { placesIn, type GameFolder } from './game-folder.ts'
import { interfaceIn, lookNames } from './interface-folder.ts'
import { layFiles } from './layers.ts'
import { musicFolderProblems, recordingsIn, scriptsIn } from './music-folder.ts'
import { mixOnTop } from './src/game/place-sound.ts'
import { mixesOf, soundFolderProblems } from './sounds-folder.ts'
import { movementFiles } from './movements-plugin.ts'
import { oldCopies } from './parts-folder.ts'
import { readRepertoire } from './src/movements.ts'
import { picturesIn } from './maps-plugin.ts'
import { finishedScenes, layScenes, readScenes } from './scenes-folder.ts'
import { readScripts } from './scripts-folder.ts'
import { lookFaults } from './src/look-check.ts'
import { among, checkScene, factionsIn, scenesIn } from './src/scene-check.ts'
import { readScene } from './src/scene-file.ts'
import { withScripts } from './src/code.ts'
import { itemsOfStories, Library } from './src/story/library.ts'
import { readStories } from './stories-folder.ts'

/** Everything of a game that its scenes need: definitions, stories, code and assets. */
export async function openGame(game: GameFolder) {
  const { folders, covers: told, faults } = await readStories(game)
  const { definitions, covers: said } = laidDefinitions(game)
  const scripts = readScripts(placesIn(game, 'scripts'))
  faults.push(...scripts.problems)
  const content = rulesContent(definitions, itemsOfStories(folders, definitions), scripts.pack)
  const library = new Library(folders, content, scripts.hooks)
  const code = withScripts(await codeIn(placesIn(game, 'code')), scripts)
  const engine = new Set(BASE_ASSETS.map((asset) => asset.id))
  const catalog = new Catalog(...withOwn([BASE_ASSETS], code.assets))
  const assets = new Set(catalog.assets.keys())
  const factions = (scene: Scene) => factionsIn(scene, library)
  const { things: scenes, ...laid } = layScenes(placesIn(game, 'scenes'))
  const others = [laid, layScenes(placesIn(game, 'music'), 'music'), layFiles(placesIn(game, 'music'), 'music', recordingsIn), layScenes(placesIn(game, 'movements'), 'movements'), layFiles(placesIn(game, 'maps'), 'maps', picturesIn)]
  /** Who covers whom, in the order of the layers of the rules, the stories and the files. */
  const covers: Cover[] = [...said, ...told, ...scripts.covers, ...others.flatMap((it) => it.covers.filter(({ id }) => id !== 'movements/uses'))]
  // A map shows a scene and has its name, whoever drew it.
  faults.push(...others.slice(0, -1).flatMap((it) => it.faults.filter((text) => !text.startsWith('movements/uses:'))))
  /** A scene by the name of its file, ready to be looked at from above or fought through. */
  const scene = (name: string): Scene => joined(written(name), written)
  const written = (name: string): Scene => {
    if (scenes[name] === undefined) throw new Error(`There is no scene "${name}".${among(Object.keys(scenes))}`)
    const read = readScene(scenes[name], content)
    if (!read.ok) throw new Error(`scenes/${name}.yaml: ${read.problem}`)
    return read.scene
  }
  return { folders: library.folders, content, library, code, scripts, engine, catalog, assets, factions, scenes, scene, covers, faults }
}
/** Something the inspection of a scene has found. `line` is how people read it. */
export interface Found extends Finding { scene: string; line: string }
/** `found`: hears of everything an inspection finds, as data. `hint`: hears of what may be meant that way. */
export async function sceneProblems(game: GameFolder, hint: (text: string) => void = () => undefined, found: (it: Found) => void = () => undefined): Promise<string[]> {
  const { content, library, code, scripts: more, catalog, scenes: sceneFiles, faults } = await openGame(game)
  const codeProblems = [...faults, ...code.problems]

  const scripts = [...await scriptsIn(placesIn(game, 'music')), ...more.music]

  const others = scenesIn(() => sceneFiles, (text) => { const read = readScene(text, content); return read.ok ? read.scene : null }, lookNames(placesIn(game, 'looks')))
  const repertoire = readRepertoire(movementFiles(placesIn(game, 'movements')))
  others.movements = Object.keys(repertoire.all)
  const journeys = Object.entries(library.folders).flatMap(([name, { definitions, sequences = {} }]) => [...Object.entries(sequences).flatMap(([id, { effects = [] }]) => journeyFaults(effects, others, `stories/${name}, the sequence "${id}"`)), ...definitions.flatMap(({ data, source }) => journeyFaults(data, others, source ? `stories/${source.replaceAll('\\', '/')}` : `stories/${name}`))])
  const { rooms } = mixOnTop(mixesOf(placesIn(game, 'sounds')))
  const problemsOf = (scene: Scene, name: string): string[] => checkScene(scene, { content, library, catalog, scripts, nights: more.nights, code, rooms: () => rooms, scenes: others }, name).flatMap(({ line: text, ...it }) => {
    const line = `scenes/${name}.yaml: ${text}`
    if (it.code !== 'other') found({ ...it, scene: name, line })
    if (it.severity === 'fault') return [text]
    hint(`${line} (${it.code})`)
    return []
  })
  const scenes = Object.keys(sceneFiles)
  for (const screen of code.screens) if (screen.scene !== undefined && !scenes.includes(screen.scene)) codeProblems.push(`code: the screen "${screen.name}" wants the scene "${screen.scene}", which is not there.${among(scenes)}`)
  const finished = finishedScenes(sceneFiles)
  const lacks = (scene: string) => scene in sceneFiles && !(scene in finished)
  if (game.start !== undefined && lacks(game.start)) codeProblems.push(`game.yaml: the game starts in "${game.start}", which is only for trying things out (tryout) and not in the finished game.`)
  for (const screen of code.screens) if (screen.scene !== undefined && lacks(screen.scene)) codeProblems.push(`code: the screen "${screen.name}" wants the scene "${screen.scene}", which is only for trying things out (tryout) and not in the finished game.`)
  // What frames a fight is named by nobody, so what it is given stands in the settings of the game, of a story, or of a scene.
  const framed = (settings: unknown) => combatFaults('settings.combat', (settings as { combat?: Partial<CombatWords> } | undefined)?.combat?.scripts, more.combat)
  const forAll = framed(game.settings)
  codeProblems.push(...forAll.map((text) => `game.yaml: ${text}`))
  for (const [name, { definitions }] of Object.entries(library.folders)) for (const { data } of definitions) {
    if ((data as { id?: unknown } | null)?.id === 'settings') codeProblems.push(...framed(data).filter((text) => !forAll.includes(text)).map((text) => `stories/${name}: ${text}`))
  }
  const own = interfaceIn(placesIn(game, 'looks'), new Set(content.ofKind('item').map((it) => it.id.slice('item.'.length))))
  for (const { dir } of placesIn(game, 'code')) for (const text of oldCopies(dir)) hint(text)
  return [...codeProblems, ...own.problems, ...lookFaults(content, catalog, Object.keys(own.items), code.grounds), ...faultsOfLines(own.lines, code), ...journeys, ...(await Promise.all(placesIn(game, 'music').map(async ({ dir }) => musicFolderProblems(dir, await scriptsIn(dir))))).flat(), ...placesIn(game, 'sounds').flatMap(({ dir }) => soundFolderProblems(dir)), ...repertoire.problems.map((line) => `movements/${line}`), ...Object.entries(sceneFiles).flatMap(([name, text]) => {
    const read = readScene(text, content)
    return (read.ok ? [...problemsOf(read.scene, name), ...combatFaults('combat', read.scene.combat?.scripts, more.combat)] : [read.problem]).map((problem) => `scenes/${name}.yaml: ${problem}`)
  })]
}
