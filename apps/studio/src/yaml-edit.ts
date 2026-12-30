// Changes one place in a YAML text and leaves the rest as somebody has written it: comments, line breaks, order.
import { isCollection, isMap, isNode, isScalar, isSeq, parseAllDocuments, type Document, type Node, type Pair, type Scalar, type YAMLMap, type YAMLSeq } from 'yaml'

export type Path = readonly (string | number)[]
export type Change =
  /** Undefined takes the field away. */
  | { at: Path; set: unknown }
  /** Into a list, which may not be there yet. Without an index at its end. */
  | { at: Path; insert: unknown; index?: number }
  /** An entry of a list. The last one takes the list with it. */
  | { at: Path; remove: number }
  /** An entry and the one after it change places. */
  | { at: Path; swap: number }

/** Where a new field goes: after the last one that is named before it here. */
const ORDER = ['id', 'summary', 'was', 'name', 'names', 'part-of', 'not-built-yet', 'main', 'visibility', 'start', 'text', 'journal', 'needs', 'optional', 'hidden', 'must-hold', 'done', 'when', 'because', 'warned', 'warning', 'status', 'worth', 'effects', 'stages', 'objectives', 'then', 'outcomes', 'lock-outs', 'reopens', 'missed']
const WIDE = 150

// ---- writing ----

const PLAIN = /^[A-Za-z(][^:#\n"\\{}[\],&*!|>%@`]* [^:#\n"\\{}[\],&*!|>%@`]*[^\s:#\n"\\{}[\],&*!|>%@`]$/
const WORD = /^[A-Za-z][\w.~/-]*$/
const NO_WORD = /^(true|false|null|yes|no|on|off|y|n)$/i
export function scalarText(value: unknown): string {
  if (typeof value !== 'string') return JSON.stringify(value ?? null)
  return PLAIN.test(value) || (WORD.test(value) && !NO_WORD.test(value)) ? value : JSON.stringify(value)
}
const fields = (value: object) => Object.entries(value).filter(([, v]) => v !== undefined)
/** On one line. */
export function flowText(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(flowText).join(', ')}]`
  if (typeof value !== 'object' || value === null) return scalarText(value)
  return fields(value).length === 0 ? '{}' : `{ ${fields(value).map(([key, v]) => `${scalarText(key)}: ${flowText(v)}`).join(', ')} }`
}
/** On as many lines as it takes to be read. `indent`: of the fields. */
function blockText(value: object, indent: number): string {
  const pad = ' '.repeat(indent)
  return fields(value).map(([key, v]) => {
    const flat = flowText(v)
    const list = Array.isArray(v) && v.length > 0 && v.every((it) => typeof it === 'object' && it !== null)
    if (!list || (v.length === 1 && key !== 'objectives' && key !== 'stages' && key !== 'outcomes' && indent + flat.length < WIDE)) return `${scalarText(key)}: ${flat}`
    return `${scalarText(key)}:\n${v.map((it: object) => `${pad}  - ${entryText(it, indent + 4)}`).join('\n')}`
  }).join(`\n${pad}`)
}
/** An entry of a list, behind its dash. */
function entryText(value: unknown, indent: number): string {
  const flat = flowText(value)
  const deep = typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).some((key) => key === 'objectives' || key === 'stages')
  return typeof value === 'object' && value !== null && !Array.isArray(value) && (deep || indent + flat.length > WIDE) ? blockText(value, indent) : flat
}
/** A whole definition, as a document of its own. */
export const definitionText = (value: object): string => `${blockText(value, 0)}\n`

// ---- finding ----

const isFlow = (node: Node) => isCollection(node) && node.flow === true
const nodeOf = (pair: Pair): Node => (isNode(pair.value) ? pair.value : (pair.key as Node))
function endOf(node: Node, text: string): number {
  if (isCollection(node) && !node.flow && node.items.length > 0) {
    const last = node.items.at(-1)!
    return endOf(isMap(node) ? nodeOf(last as Pair) : (last as Node), text)
  }
  const [start, end] = node.range!
  return start + text.slice(start, end).trimEnd().length
}
const lineStart = (text: string, at: number) => text.lastIndexOf('\n', at - 1) + 1
/** Behind the last character of the line. */
const lineEnd = (text: string, at: number) => { const end = text.indexOf('\n', at); return end < 0 ? text.length : end }
const columnOf = (text: string, at: number) => at - lineStart(text, at)

/** Where an entry of a block list begins: its dash. */
function dashOf(text: string, item: Node): number | null {
  const before = text.slice(0, item.range![0])
  const at = /-\s*$/.exec(before)?.index
  return at !== undefined && text.slice(lineStart(text, at), at).trim() === '' ? at : null
}
/** What an entry takes up, from the start of its line to the end of its last. */
function linesOf(text: string, item: Node): [number, number] | null {
  const dash = dashOf(text, item)
  return dash === null ? null : [lineStart(text, dash), lineEnd(text, endOf(item, text))]
}

// ---- changing ----

const cut = (text: string, from: number, to: number, by: string) => text.slice(0, from) + by + text.slice(to)
const pairOf = (map: YAMLMap, key: string | number) => (map.items as Pair[]).find((it) => isScalar(it.key) && String(it.key.value) === String(key))
const without = (text: string, [from, to]: [number, number]) => (to < text.length ? cut(text, from, to + 1, '') : text.slice(0, Math.max(0, from - 1)) + text.slice(to))
/** Takes a part of `{ a, b }` or `[a, b]` out, with its comma. */
function withoutPart(text: string, from: number, to: number): string {
  const after = /^\s*,\s*/.exec(text.slice(to))
  if (after) return cut(text, from, to + after[0].length, '')
  const before = /\s*,\s*$/.exec(text.slice(0, from))
  return before ? cut(text, before.index, to, '') : cut(text, from, to, '')
}
const spanOf = (text: string, pair: Pair): [number, number] => [(pair.key as Node).range![0], endOf(nodeOf(pair), text)]

function setIn(text: string, map: YAMLMap, key: string, value: unknown): string | null {
  const pair = pairOf(map, key)
  if (value === undefined) {
    if (!pair) return text
    const [from, to] = spanOf(text, pair)
    if (isFlow(map)) return withoutPart(text, from, to)
    return map.items.indexOf(pair) === 0 ? null : without(text, [lineStart(text, from), lineEnd(text, to)])
  }
  if (pair && isNode(pair.value)) {
    const old = pair.value
    const colon = (pair.key as Node).range![1]
    const gap = text.slice(colon, old.range![0])
    // What stands on lines of its own comes up beside its name.
    const from = /^\s*:\s*\n\s*$/.test(gap) ? colon + gap.indexOf(':') + 1 : old.range![0]
    return cut(text, from, endOf(old, text), `${from === old.range![0] ? '' : ' '}${flowText(value)}`)
  }
  if (pair) return null
  if (isFlow(map)) {
    if (map.items.length === 0) return cut(text, map.range![0], map.range![1], flowText({ [key]: value }))
    return insertBehind(text, spanOf(text, map.items.at(-1) as Pair)[1], `, ${scalarText(key)}: ${flowText(value)}`)
  }
  const rank = ORDER.indexOf(key)
  const before = rank < 0 ? map.items.at(-1) : [...map.items].reverse().find((it) => { const at = ORDER.indexOf(String((it.key as Scalar).value)); return at >= 0 && at < rank }) ?? map.items.at(-1)
  if (!before) return null
  const indent = columnOf(text, (map.items[0]!.key as Node).range![0])
  return insertBehind(text, lineEnd(text, spanOf(text, before as Pair)[1]), `\n${' '.repeat(indent)}${blockText({ [key]: value }, indent)}`)
}
const insertBehind = (text: string, at: number, what: string) => cut(text, at, at, what)

function insertIn(text: string, list: YAMLSeq, index: number, value: unknown): string | null {
  const items = list.items as Node[]
  if (items.length === 0) return cut(text, list.range![0], list.range![1], `[${flowText(value)}]`)
  if (isFlow(list)) return index < items.length ? insertBehind(text, items[index]!.range![0], `${flowText(value)}, `) : insertBehind(text, endOf(items.at(-1)!, text), `, ${flowText(value)}`)
  const beside = items[Math.min(index, items.length - 1)]!
  const [dash, lines] = [dashOf(text, beside), linesOf(text, beside)]
  if (dash === null || !lines) return null
  const pad = ' '.repeat(columnOf(text, dash))
  const entry = `${pad}- ${entryText(value, pad.length + 2)}`
  return index < items.length ? insertBehind(text, lines[0], `${entry}\n`) : insertBehind(text, lines[1], `\n${entry}`)
}
function removeFrom(text: string, list: YAMLSeq, index: number): string | null {
  const item = list.items[index] as Node
  if (isFlow(list)) return withoutPart(text, item.range![0], endOf(item, text))
  const lines = linesOf(text, item)
  return lines && without(text, lines)
}
function swapIn(text: string, list: YAMLSeq, index: number): string | null {
  const [a, b] = [list.items[index], list.items[index + 1]] as [Node, Node]
  const spans = isFlow(list) ? [a, b].map((it): [number, number] => [it.range![0], endOf(it, text)]) : [linesOf(text, a), linesOf(text, b)]
  const [one, two] = spans
  if (!one || !two) return null
  return text.slice(0, one[0]) + text.slice(...two) + text.slice(one[1], two[0]) + text.slice(...one) + text.slice(two[1])
}

/** The same change to the plain data, to compare with. */
function done(data: any, { at, ...change }: Change): any {
  const next = structuredClone(data)
  const parent = at.slice(0, -1).reduce((it: any, key) => it[key], next)
  const key = at.at(-1)!
  if ('set' in change) {
    if (change.set === undefined) delete parent[key]
    else parent[key] = JSON.parse(JSON.stringify(change.set))
  } else if ('insert' in change) {
    parent[key] ??= []
    parent[key].splice(change.index ?? parent[key].length, 0, JSON.parse(JSON.stringify(change.insert)))
  } else if ('remove' in change) {
    parent[key].splice(change.remove, 1)
    if (parent[key].length === 0) delete parent[key]
  } else parent[key].splice(change.swap, 2, parent[key][change.swap + 1], parent[key][change.swap])
  return next
}
const sorted = (value: unknown): unknown => (Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : value)
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b))

function spliced(text: string, document: Document.Parsed, change: Change): string | null {
  const key = change.at.at(-1)!
  const up = change.at.slice(0, -1)
  const parent = (up.length === 0 ? document.contents : document.getIn(up, true)) as Node | undefined
  if ('set' in change) {
    if (isMap(parent)) return setIn(text, parent, String(key), change.set)
    const item = isSeq(parent) ? (parent.items[Number(key)] as Node | undefined) : undefined
    return item && change.set !== undefined ? cut(text, item.range![0], endOf(item, text), flowText(change.set)) : null
  }
  const list = document.getIn([...change.at], true) as Node | undefined
  if ('insert' in change && list === undefined) return isMap(parent) ? setIn(text, parent, String(key), [change.insert]) : null
  if (!isSeq(list)) return null
  if ('insert' in change) return insertIn(text, list, change.index ?? list.items.length, change.insert)
  if ('remove' in change) return list.items.length === 1 && isMap(parent) ? setIn(text, parent, String(key), undefined) : removeFrom(text, list, change.remove)
  return swapIn(text, list, change.swap)
}

/** Makes a change in the definition with this ID, or in what is said with `change: <id>`. Null: it is not there, or the change makes no sense. */
export const changeYaml = (text: string, id: string, change: Change): string | null =>
  changed(text, (all) => all.findIndex((it) => it.errors.length === 0 && isMap(it.contents) && (it.get('id') ?? it.get('change')) === id), change)
/** The same in the document with this number, the first one being 0: for files such as scenes, whose definitions have no ID. */
export const changeYamlAt = (text: string, document: number, change: Change): string | null => changed(text, () => document, change)
function changed(text: string, which: (documents: Document.Parsed[]) => number, change: Change): string | null {
  const read = (it: string): Document.Parsed[] => { const all = parseAllDocuments(it); return 'empty' in all ? [] : all }
  const documents = read(text)
  const at = which(documents)
  const document = documents[at]
  if (!document || document.errors.length > 0) return null
  let wanted: unknown
  try { wanted = done(document.toJS(), change) } catch { return null }
  let next: string | null = null
  try { next = spliced(text, document, change) } catch { /* Written in a way nobody has thought of. */ }
  const fits = (it: string) => {
    const after = read(it)
    return after.length === documents.length && after.every((d, i) => d.errors.length === 0 && (i === at ? same(d.toJS(), wanted) : true))
  }
  if (next !== null && fits(next)) return next
  // Written anew, with its comments. The other definitions of the file stay as they are.
  const contents = document.contents!
  const [from, to] = [contents.range![0], endOf(contents, text)]
  if ('set' in change && change.set === undefined) document.deleteIn([...change.at])
  else document.setIn([...change.at], document.createNode(change.at.reduce((it: any, key) => it?.[key], wanted)))
  document.commentBefore = contents.commentBefore = document.comment = null
  next = cut(text, from, to, document.toString({ lineWidth: 0 }).replace(/^---\s/, '').trimEnd())
  return fits(next) ? next : null
}
/** Appends a definition to a file. */
export const withDefinition = (text: string, value: object): string => (text.trim() ? `${text.trimEnd()}\n---\n${definitionText(value)}` : definitionText(value))
/** The definition with this ID and everything in it, gone. */
export function withoutDefinition(text: string, id: string): string {
  const parts = text.split(/^---[ \t]*\n/m)
  const kept = parts.filter((part) => !new RegExp(`^(?:id|change): *["']?${id.replace(/[^\w-]/g, '\\$&')}["']?\\s*(#.*)?$`, 'm').test(part))
  return kept.length === parts.length ? text : kept.join('---\n')
}
