// The folder "scenes", and in the same way the lists in "music": what may be read and written there, for the development server and for the desktop program.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isSeq, parseDocument, type YAMLMap } from 'yaml'
import { layFiles, type Where } from './layers.ts'

const NAME = /^[a-z0-9][a-z0-9-]{0,60}\.yaml$/
/** Portraits are inside, so a scene can be large. */
export const LIMIT = 30_000_000

const filesIn = (dir: string): Record<string, string> =>
  !existsSync(dir) ? {} : Object.fromEntries(readdirSync(dir).filter((file) => NAME.test(file)).sort().map((file) => [file.replace('.yaml', ''), readFileSync(join(dir, file), 'utf8')]))

/** Files by name. With several folders the upper one wins. */
export const readScenes = (where: Where): Record<string, string> => layScenes(where).things
export const layScenes = (where: Where, what = 'scenes') => layFiles(where, what, filesIn)

/** Scenes for players: without those that are only for trying things out, and without the ways that lead there. Everything else stays as it was written. */
export function finishedScenes(scenes: Record<string, string>): Record<string, string> {
  const read = Object.entries(scenes).map(([name, text]) => ({ name, text, doc: parseDocument(text) }))
  const gone = new Set(read.filter(({ doc }) => doc.get('tryout') === true).map(({ name }) => name))
  if (gone.size === 0) return scenes
  return Object.fromEntries(read.filter(({ name }) => !gone.has(name)).map(({ name, text, doc }) => {
    const ways = doc.get('passages')
    if (!isSeq<YAMLMap>(ways)) return [name, text]
    const left = ways.items.filter((way) => !gone.has(String(way.get('to'))))
    if (left.length === ways.items.length) return [name, text]
    ways.items = left
    return [name, String(doc)]
  }))
}

export interface Answer { status: number; body: unknown }
/** Answers one request of the Studio. `name` is what comes after "/__scenes/". Only with `drop` files may be deleted. Everything is written into `dir`. `where`: what can be read, if that is more. */
export function answer(dir: string, method: string, name: string, text: string, drop = false, where: Where = dir): Answer {
  if (method === 'GET') return { status: 200, body: readScenes(where) }
  const file = `${name}.yaml`
  if (method === 'DELETE' && drop && NAME.test(file)) {
    rmSync(join(dir, file), { force: true })
    return { status: 200, body: { file } }
  }
  if (method !== 'PUT' || !NAME.test(file)) return { status: 400, body: { problem: 'it needs a simple name' } }
  if (text.length > LIMIT) return { status: 413, body: { problem: 'this is too large' } }
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, file), text)
  return { status: 200, body: { file } }
}
