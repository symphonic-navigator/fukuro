// For Node only: files, folders, line numbers and stamps.
import { randomInt } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isMap, isScalar, isSeq, LineCounter, parseAllDocuments, type Node, type ParsedNode, type Scalar } from 'yaml'
import { readContent, type RawDefinition, type StoryContent } from './content.ts'
import type { AnyHook } from './hooks.ts'
import type { Host, Vocabulary } from './host.ts'
import { keyOf, nameOf, PERMANENT } from './names.ts'
import type { Problem } from './problems.ts'
import { newWorld, referenceHost, type WorldInput } from './testing.ts'

export interface TextFile { path: string; text: string }
interface Broken { broken: Problem }

/** The definitions in a text. A document that is no YAML becomes a problem of its own; see readContent. */
export function parseDefinitions(text: string, source?: string): RawDefinition[] {
  const lines = new LineCounter()
  const documents = parseAllDocuments(text, { lineCounter: lines })
  if ('empty' in documents) return []
  return documents.flatMap((document): RawDefinition[] => {
    const error = document.errors[0]
    if (error) {
      const broken: Problem = { code: 'yaml', severity: 'error', message: error.message.split('\n')[0]!, ...(source === undefined ? {} : { file: source }), line: lines.linePos(error.pos[0]).line }
      return [{ data: { broken } satisfies Broken, ...(source === undefined ? {} : { source }) }]
    }
    if (document.contents === null) return []
    const line = (path: readonly PropertyKey[]): number | undefined => {
      // The deepest part of the path that is really there; the missing rest belongs to it.
      for (let n = path.length; n >= 0; n--) {
        const node = (n === 0 ? document.contents : document.getIn(path.slice(0, n) as (string | number)[], true)) as Node | null | undefined
        if (node?.range) return lines.linePos(node.range[0]).line
      }
      return undefined
    }
    return [{ data: document.toJS() as unknown, line, ...(source === undefined ? {} : { source }) }]
  })
}
export function readFiles(folder: string): TextFile[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((p) => /\.ya?ml$/.test(p) && !p.includes('node_modules')).sort()
    .map((p) => ({ path: join(folder, p), text: readFileSync(join(folder, p), 'utf8') }))
}
export const loadFolder = (folder: string, from = process.cwd()): RawDefinition[] =>
  readFiles(resolve(folder)).flatMap(({ path, text }) => parseDefinitions(text, relative(from, path)))
/** The code that belongs to a folder of content: host.ts and hooks.ts, if there are any. */
export async function loadCode(folder: string, file: string): Promise<Record<string, unknown>> {
  const path = resolve(folder, file)
  return existsSync(path) ? ((await import(pathToFileURL(path).href)) as Record<string, unknown>) : {}
}

/** A folder of content with everything that belongs to it. "host" and "casts" are of the same world, whatever that is. */
export interface Project { folder: string; content: StoryContent; problems: Problem[]; host: Host<any>; casts: Record<string, any> }
/**
 * Reads all YAML of a folder, "hooks" from its hooks.ts, and its host: the module that the settings name,
 * which exports "host", "casts" and, if it likes, "definitions", or the reference host with the words and casts of the settings.
 */
export async function loadProject(folder: string): Promise<Project> {
  const definitions = loadFolder(folder)
  const settings = definitions.find((d) => (d.data as { id?: string } | null)?.id === 'settings')?.data as { host?: string; vocabulary?: Partial<Vocabulary>; casts?: Record<string, WorldInput> } | undefined
  const hooks = ((await loadCode(folder, 'hooks.ts'))['hooks'] ?? []) as AnyHook[]
  let host: Host<any>
  let casts: Record<string, any>
  let known: RawDefinition[] = []
  if (settings?.host !== undefined) {
    const code = await loadCode(folder, settings.host)
    if (!code['host'] || !code['casts']) throw new Error(`${join(folder, settings.host)} has to export "host" and "casts".`)
    host = code['host'] as Host<any>
    casts = code['casts'] as Record<string, any>
    // What the game brings along, such as the items of its rules. The folder may say more about one of them.
    const mine = new Set(definitions.map((d) => (d.data as { id?: string } | null)?.id))
    known = ((code['definitions'] ?? []) as RawDefinition[]).filter((d) => !mine.has((d.data as { id?: string }).id))
  } else {
    host = referenceHost(settings?.vocabulary)
    casts = Object.fromEntries(Object.entries(settings?.casts ?? { default: {} }).map(([name, input]) => [name, newWorld(input)]))
  }
  const { content, problems } = readContent({ definitions: [...known, ...definitions], vocabulary: host.vocabulary, hooks })
  return { folder, content, problems, host, casts }
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789'
const randomStamp = (): string => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
const STAMPED = ['nodes', 'options', 'lines', 'objectives', 'stages', 'lock-outs', 'add', 'by', 'stock']
const REFERS = ['option', 'objective', 'node', 'remove', 'choose']

/**
 * Gives every node, option, line, objective, stage, lock-out and entry in a stock its permanent ID, and corrects references to them:
 * those without a stamp, if the name is unique, and those whose name is out of date. Leaves everything else as it is.
 */
export function stamp(files: TextFile[], random: () => string = randomStamp): TextFile[] {
  interface Found { file: number; node: Scalar; under: string }
  const [ids, others]: [Found[], Found[]] = [[], []]
  files.forEach(({ text }, file) => {
    const documents = parseAllDocuments(text)
    if ('empty' in documents) return
    const visit = (node: ParsedNode | null, under: string, depth: number): void => {
      if (isSeq(node)) for (const item of node.items) visit(item as ParsedNode, under, depth + 1)
      else if (isMap(node)) for (const { key, value } of node.items) {
        const name = isScalar(key) ? String(key.value) : ''
        if (name === 'id' && depth > 0 && isScalar(value)) {
          if (STAMPED.includes(under)) ids.push({ file, node: value, under })
        } else if (name !== 'was' && name !== 'retired') visit(value as ParsedNode | null, name, depth + 1)
      }
      else if (isScalar(node) && typeof node.value === 'string') others.push({ file, node, under })
    }
    for (const document of documents) if (document.errors.length === 0) visit(document.contents, '', 0)
  })
  const edits: { file: number; node: Scalar; to: string }[] = []
  const byKey = new Map<string, string>()
  const byName = new Map<string, string | null>()
  for (const { file, node } of ids) {
    let id = String(node.value)
    if (!id.includes('~')) {
      id = `${id}~${random()}`
      edits.push({ file, node, to: id })
    }
    byKey.set(keyOf(id), id)
    byName.set(nameOf(id), byName.has(nameOf(id)) ? null : id)
  }
  for (const { file, node, under } of others) {
    const text = String(node.value)
    const to = PERMANENT.test(text) ? byKey.get(keyOf(text)) : REFERS.includes(under) ? byName.get(text) : undefined
    if (to && to !== text) edits.push({ file, node, to })
  }
  return files.map(({ path, text }, file) => {
    for (const { node, to } of edits.filter((e) => e.file === file).sort((a, b) => b.node.range![0] - a.node.range![0])) {
      const [start, end] = node.range!
      const quote = /^['"]/.exec(text.slice(start, end))?.[0] ?? ''
      text = text.slice(0, start) + quote + to + quote + text.slice(end)
    }
    return { path, text }
  })
}
export function stampFolder(folder: string): string[] {
  const before = readFiles(resolve(folder))
  const changed = stamp(before).filter((file, i) => file.text !== before[i]!.text)
  for (const { path, text } of changed) writeFileSync(path, text)
  return changed.map((file) => file.path)
}
