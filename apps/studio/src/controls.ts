// The scripts that a file of the game names, and what it gives them: found in the YAML itself, so that every kind of script has its controls.
import type { Param, Params, ParamValue } from '@fukuro/crpg'
import type { AnyHandler } from '@fukuro/rules'
import type { AnyHook } from '@fukuro/story'
import { isMap, isScalar, isSeq, LineCounter, parseAllDocuments, type Node } from 'yaml'
import { z } from 'zod'
import { changeYamlAt, type Path } from './yaml-edit.ts'

/** Something that can be named and wants to know something. `rest`: what it takes that no control can show. */
export interface Known { name: string; doc: string; params: Params; rest?: readonly string[] }
export type Namer = 'show' | 'script' | 'hook' | 'handler' | 'combat'
/** `where`: the folder of the file, because "script" is one thing in a scene and another on a page. `slot`: the field the script stands in, such as "calm" or "orders". */
export type Knows = (namer: Namer, name: string, slot: string) => Known | undefined
export interface Use {
  /** The same as long as the file has the same scripts in the same order. */
  key: string
  known: Known
  /** What it is there for, in a few words of the file. */
  about: string
  line: number
  given: Readonly<Record<string, unknown>>
  document: number
  /** Where what is given stands, and whether it is there already. */
  at: Path
  there: boolean
}

type Schema = { type?: string; enum?: unknown[]; minimum?: number; maximum?: number; pattern?: string; description?: string; default?: unknown; properties?: Record<string, Schema>; prefixItems?: Schema[] }
const HUGE = Number.MAX_SAFE_INTEGER
/** What a schema of zod says, as far as there is a control for it. Handlers of the engine and older hooks have such schemas. */
export function paramsOfSchema(schema: unknown): { params: Record<string, Param>; rest: string[] } {
  const params: Record<string, Param> = {}
  const rest: string[] = []
  let all: Schema
  try { all = z.toJSONSchema(schema as z.ZodType, { io: 'input', unrepresentable: 'any' }) as Schema } catch { return { params, rest } }
  for (const [name, it] of Object.entries(all.properties ?? {})) {
    const said = { doc: it.description ?? '', ...(it.default === undefined ? {} : { default: it.default as ParamValue }) }
    const [from, to] = [it.minimum, it.maximum].map((end) => (end === undefined || Math.abs(end) >= HUGE ? undefined : end))
    const ends = { ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) }
    if (it.enum?.length && it.enum.every((o) => typeof o === 'string')) params[name] = { kind: 'choice', options: it.enum as string[], ...said }
    else if (it.type === 'number' || it.type === 'integer') params[name] = { kind: 'number', ...ends, ...(it.type === 'integer' ? { step: 1 } : {}), ...said }
    else if (it.type === 'boolean') params[name] = { kind: 'yes-no', ...said }
    else if (it.type === 'string') params[name] = { kind: 'text', ...said }
    else rest.push(name)
  }
  return { params, rest }
}
const ofSchema = ({ name, doc, params }: { name: string; doc: string; params: unknown }): Known => ({ name, doc, ...paramsOfSchema(params) })

type Listed = { name: string; doc: string; params?: Params | undefined }
export interface AllScripts {
  shows: readonly Listed[]; music: readonly Listed[]; fights: readonly Listed[]; lines: readonly Listed[]; combat: readonly Listed[]
  /** Those that say who comes at night. */
  nights?: readonly Listed[]
  hooks: readonly AnyHook[]; handlers: readonly AnyHandler[]
  /** Those of `defineScript`: they say more about their params than the schema that is made of them. */
  own: readonly Listed[]
}
/** Everything the open game knows by name. The first one of a name counts. */
export function knowing({ shows, music, fights, lines, combat, nights = [], hooks, handlers, own }: AllScripts): Knows {
  const listed = (list: readonly Listed[], name: string): Known | undefined => { const it = list.find((o) => o.name === name); return it && { name, doc: it.doc, params: it.params ?? {} } }
  const coded = (list: readonly { name: string; doc: string; params: unknown }[], name: string): Known | undefined => {
    const it = list.find((o) => o.name === name)
    const said = it && own.find((o) => o.name === name && o.params)
    return said ? listed([said], name) : it && ofSchema(it)
  }
  return (namer, name, slot) => {
    if (namer === 'show') return listed(shows, name)
    if (namer === 'combat') return listed(combat, name)
    if (namer === 'hook') return coded(hooks, name)
    if (namer === 'handler') return coded(handlers, name)
    return listed(slot === 'orders' ? fights : slot === 'comers' ? nights : ['calm', 'fight', 'around'].includes(slot) ? music : lines, name)
  }
}

const plain = (node: Node | null | undefined): Record<string, unknown> => { const data = node?.toJSON() as unknown; return typeof data === 'object' && data !== null && !Array.isArray(data) ? data as Record<string, unknown> : {} }
const NAMERS = ['show', 'script', 'hook', 'handler'] as const
/** All scripts that a text names and the game knows, from top to bottom. Those that want to know nothing are left out. */
export function usesIn(text: string, knows: Knows): Use[] {
  if (!/\b(?:show|script|hook|handler|scripts)["']?:/.test(text)) return []
  const lines = new LineCounter()
  const documents = parseAllDocuments(text, { lineCounter: lines })
  if ('empty' in documents) return []
  const uses: Use[] = []
  const add = (known: Known | undefined, about: string, node: Node, given: Node | undefined, document: number, at: Path) => {
    if (!known || (Object.keys(known.params).length === 0 && !known.rest?.length)) return
    uses.push({ key: `${document} ${at.join('.')} ${known.name}`, known, about, line: lines.linePos(node.range![0]).line, given: plain(given), document, at, there: isMap(given) })
  }
  documents.forEach((document, index) => {
    if (document.errors.length > 0) return
    const id = isMap(document.contents) ? String(document.get('id') ?? '') : ''
    const walk = (node: unknown, at: Path, slot: string): void => {
      if (isSeq(node)) return node.items.forEach((it, i) => walk(it, [...at, i], slot))
      if (!isMap(node)) return
      for (const namer of NAMERS) {
        const name = node.get(namer)
        if (typeof name !== 'string') continue
        // Music scripts have "params" where those of fights and pages have "with".
        const field = namer === 'show' || (namer === 'script' && !['calm', 'fight', 'around'].includes(slot)) ? 'with' : 'params'
        const said = ['who', 'name', 'at'].map((key) => node.get(key)).find((it) => typeof it === 'string') as string | undefined
        add(knows(namer, name, slot), [id, slot, said].filter(Boolean).join(', '), node, node.get(field, true) as unknown as Node | undefined, index, [...at, field])
      }
      for (const pair of node.items) {
        const key = isScalar(pair.key) ? String(pair.key.value) : ''
        if (slot === 'combat' && key === 'scripts' && isMap(pair.value)) {
          for (const { key: name, value } of pair.value.items) if (isScalar(name)) add(knows('combat', String(name.value), slot), 'every fight', name, value as Node, index, [...at, key, String(name.value)])
        } else if (key !== 'params' && key !== 'with') walk(pair.value, [...at, key], key)
      }
    }
    walk(document.contents, [], '')
  })
  return uses.sort((a, b) => a.line - b.line)
}
/** Writes one value into the text, and nothing else. Undefined takes it out again, so that the default counts. Null: it cannot be done. */
export function giveTo(text: string, use: Use, param: string, value: ParamValue | undefined): string | null {
  if (!use.there) return value === undefined ? text : changeYamlAt(text, use.document, { at: use.at, set: { [param]: value } })
  if (value === undefined && use.given[param] === undefined) return text
  // The last one takes its field with it.
  const last = value === undefined && Object.keys(use.given).length === 1 && ['params', 'with'].includes(String(use.at.at(-1)))
  if (last) return changeYamlAt(text, use.document, { at: use.at, set: undefined })
  return changeYamlAt(text, use.document, { at: [...use.at, param], set: value })
}
