// Looks at a file before it is saved: is it readable, and does it still fit the game? The Studio asks this while somebody writes.
import { storyProblems } from '@fukuro/crpg'
import { MOODS } from './movements.ts'
import type { OpenScripts } from '@fukuro/game/scripts'
import { modOf } from '@fukuro/rules'
import type { RawDefinition } from '@fukuro/rules-data'
import { formatProblem, type Problem } from '@fukuro/story'
import { parseDefinitions } from '@fukuro/story/yaml'
import { LineCounter, parseAllDocuments } from 'yaml'
import { contentOf, type GameRules } from './game/rules.ts'
import type { FileProblem } from './project.ts'
import { checkScene, type Game } from './scene-check.ts'
import { readScene } from './scene-file.ts'
import type { StoryFolder } from './story/library.ts'

export interface OpenGame { rules: GameRules; scripts?: OpenScripts; stories: Record<string, StoryFolder>; game: Game }

const MOST = 40
const isYaml = (path: string) => /\.ya?ml$/.test(path)

/** The definitions of the engine and those of a game say in different ways where they come from. */
function isFrom(source: string | undefined, path: string): boolean {
  const from = source?.replaceAll('\\', '/') ?? ''
  const engine = 'packages/rules-data/content/'
  return path.startsWith('engine/') ? from === engine + path.slice('engine/'.length) : !from.startsWith(engine) && (from === path || from.endsWith(`/${path}`))
}
function checkYaml(text: string): FileProblem[] {
  const lines = new LineCounter()
  const documents = parseAllDocuments(text, { lineCounter: lines })
  if ('empty' in documents) return []
  return documents.flatMap((it) => it.errors).map((error): FileProblem => ({ text: `This is not valid YAML: ${error.message.split('\n')[0]!.replace(/ at line \d+, column \d+:?$/, '')}`, line: lines.linePos(error.pos[0]).line, stops: true }))
}
function checkContent(path: string, text: string, { rules, scripts }: OpenGame): FileProblem[] {
  const [data] = parseDefinitions(text)
  const others = rules.definitions.filter((it) => !isFrom(it.source, path))
  // It lies where the file lay that is being changed, a new one beside the others of the game.
  const layer = path.startsWith('engine/') ? undefined : rules.definitions.find((it) => it.layer !== undefined && modOf(it.layer) === null)?.layer ?? 'the game'
  const definition: RawDefinition = { data: data?.data ?? null, source: path, ...(layer === undefined ? {} : { layer }) }
  try {
    contentOf({ ...rules, definitions: [...others, definition] }, scripts)
    return []
  } catch (error) {
    return (error as Error).message.split('\n').filter(Boolean).map((line) => ({ text: line.replace(`${path}: `, ''), stops: true }))
  }
}
function checkStory(path: string, text: string, { stories, game }: OpenGame): FileProblem[] {
  const source = path.slice('stories/'.length)
  const [name = ''] = source.split('/')
  const folder = stories[name]
  const definitions = [...(folder?.definitions ?? []).filter((it) => it.source !== source), ...parseDefinitions(text, source)]
  // A folder without settings is not told yet, and the rest of it comes with the next files.
  if (!folder) return []
  const say = (it: Problem): FileProblem => {
    const other = it.file !== undefined && it.file !== source
    return { text: formatProblem({ ...it, file: undefined as never, id: it.id ?? name }).replace('\n    → ', ' '), ...(it.line === undefined ? {} : { line: it.line }), ...(other ? { path: `stories/${it.file}` } : {}) }
  }
  const { hooks } = folder
  const words = { ...folder.words, ...(game.movements ? { gestures: game.movements() } : {}), moods: MOODS }
  // What others have done wrong before is not the business of whoever writes here, only what this file makes of it.
  const before = new Set(storyProblems(game.content, { ...folder, words }).filter((it) => it.file !== source).map(formatProblem))
  return storyProblems(game.content, { definitions, ...(hooks ? { hooks } : {}), words }).filter((it) => it.severity !== 'note' && !before.has(formatProblem(it))).map(say)
}
function checkSceneFile(text: string, { game }: OpenGame): FileProblem[] {
  const read = readScene(text, game.content)
  if (!read.ok) return [{ text: read.problem }]
  return checkScene(read.scene, game).filter((it) => it.severity === 'fault').map((it) => ({ text: it.line, ...lineOf(text, it.where) }))
}
/** Where in the text a part of the scene stands, such as "creatures.odo". */
function lineOf(text: string, where: string): { line?: number } {
  const key = /^\w+\.(.+)$/.exec(where)?.[1]
  const at = key === undefined ? -1 : text.split('\n').findIndex((line) => new RegExp(`\\bkey: *["']?${key.replace(/[^\w-]/g, '.')}["']?\\s*(#|,|}|$)`).test(line))
  return at < 0 ? {} : { line: at + 1 }
}

export function checkFile(path: string, text: string, open: OpenGame): FileProblem[] {
  try {
    if (path.endsWith('.json')) JSON.parse(text)
    if (!isYaml(path)) return []
    const broken = checkYaml(text)
    if (broken.length > 0) return broken
    const [folder] = path.split('/')
    const found = folder === 'scenes' ? checkSceneFile(text, open) : folder === 'stories' ? checkStory(path, text, open) : folder === 'content' || folder === 'engine' ? checkContent(path, text, open) : []
    return found.slice(0, MOST)
  } catch (error) {
    return [{ text: (error as Error).message }]
  }
}
