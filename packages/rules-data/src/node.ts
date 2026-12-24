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
let loaded: ReturnType<typeof rulesContent> | null = null
/** The whole rules content, checked and ready. */
export const loadRules = () => (loaded ??= rulesContent(loadDefinitions()))
