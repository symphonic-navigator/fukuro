// Reads YAML definitions from disk.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseDocument } from 'yaml'
import { rulesContent, type RawDefinition } from './index.ts'

export const CONTENT_DIR = fileURLToPath(new URL('../content', import.meta.url))
const REPOSITORY = fileURLToPath(new URL('../../..', import.meta.url))

/** Every .yaml file below a folder, one definition each. Syntax errors name the file and the line. */
export function loadDefinitions(dir = CONTENT_DIR): RawDefinition[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.yaml')).sort().map((file) => {
    const source = relative(REPOSITORY, join(dir, file))
    const document = parseDocument(readFileSync(join(dir, file), 'utf8'))
    if (document.errors.length > 0) throw new Error(document.errors.map((error) => `${source}: ${error.message}`).join('\n'))
    return { data: document.toJS() as unknown, source }
  })
}
/** A game: folders with its definitions, and what of the engine it goes without or says anew. */
export interface GameContent { content: string[]; without?: readonly string[] | undefined }
/** The definitions of the engine and those of a game on top. */
export function definitionsOf({ content, without = [] }: GameContent): RawDefinition[] {
  const engine = loadDefinitions()
  const ids = new Set(engine.map(({ data }) => (data as { id?: unknown } | null)?.id))
  const missing = without.filter((id) => !ids.has(id))
  if (missing.length > 0) throw new Error(`game.yaml: without: the engine has no ${missing.map((id) => `"${id}"`).join(', ')}`)
  return [...engine.filter(({ data }) => !without.includes(String((data as { id?: unknown } | null)?.id))), ...content.flatMap((dir) => loadDefinitions(dir))]
}
let loaded: ReturnType<typeof rulesContent> | null = null
/** The whole rules content, checked and ready. */
export const loadRules = () => (loaded ??= rulesContent(loadDefinitions()))
