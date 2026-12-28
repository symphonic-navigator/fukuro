// Pages of ours that a game shows its own way: the copy, and the list in the code of the game that brings it in. For the Studio and for "pnpm new part".

const COPIED = /^\/\/ Copied from the page "([a-z0-9-]+)" of the engine, as of ([0-9a-f]{12})\./m
/** What a copy was made from. Null: it is no copy. */
export function madeFrom(text: string): { id: string; stamp: string } | null {
  const [, id, stamp] = COPIED.exec(text) ?? []
  return id && stamp ? { id, stamp } : null
}
/** Our page as a file for a game. It remembers what it was made from. */
export function asCopy(id: string, text: string, stamp: string): string {
  const [pragma, ...rest] = text.split('\n')
  return [pragma, `// Copied from the page "${id}" of the engine, as of ${stamp}. "pnpm check" says when ours has changed since.`, ...rest].join('\n')
}
export const fileOf = (id: string): string => `code/parts/${id}.tsx`
export const variableOf = (id: string): string => id.replace(/-(.)/g, (_, letter: string) => letter.toUpperCase())
export const importOf = (id: string, name = variableOf(id)): string => `import ${name} from './parts/${id}.tsx'`
/** The code of a game that had none. */
export const FIRST_INDEX = (id: string): string => `// What this game brings along in code.\nimport { defineCode } from '@fukuro/game'\n${importOf(id)}\n\nexport default defineCode(() => ({\n  parts: [${variableOf(id)}],\n}))\n`

const importedAs = (code: string, id: string): string | null => new RegExp(`^import\\s+([\\w$]+)\\s*(?:,\\s*\\{[^}]*\\}\\s*)?from\\s+['"]\\./parts/${id}\\.tsx['"]`, 'm').exec(code)?.[1] ?? null
interface List { from: number; to: number; names: string[] }
/** The one list "parts: […]" with nothing but names in it. Null: there is none. False: somebody has written it another way. */
function listIn(code: string): List | null | false {
  const named = [...code.matchAll(/\bparts\s*[,:}]/g)]
  if (named.length === 0) return null
  const [found, ...more] = [...code.matchAll(/\bparts\s*:\s*\[([^\][]*)\]/g)]
  if (!found || more.length > 0 || named.length > 1) return false
  const names = found[1]!.split(',').map((it) => it.trim()).filter(Boolean)
  if (!names.every((it) => /^[\w$]+$/.test(it))) return false
  const from = found.index + found[0].indexOf('[') + 1
  return { from, to: from + found[1]!.length, names }
}
function withNames(code: string, { from, to }: List, names: string[]): string {
  const inside = code.slice(from, to)
  const indent = /\n([ \t]*)\S/.exec(inside)?.[1]
  const text = names.length > 0 && indent !== undefined ? `\n${names.map((it) => `${indent}${it},\n`).join('')}${/[ \t]*$/.exec(inside)![0]}` : names.join(', ')
  return code.slice(0, from) + text + code.slice(to)
}
/** Whether the code of the game brings in its own version of this page. */
export function listedIn(code: string, id: string): boolean {
  const [name, list] = [importedAs(code, id), listIn(code)]
  return name !== null && !!list && list.names.includes(name)
}
/** The code with this page brought in. Null: it is written in a way that only a person can change. */
export function withOwn(code: string, id: string): string | null {
  const known = importedAs(code, id)
  const list = listIn(code)
  if (list === false) return null
  if (known !== null && list?.names.includes(known)) return code
  const wanted = variableOf(id)
  const name = known ?? (new RegExp(`\\b${wanted}\\b`).test(code) ? `own${wanted[0]!.toUpperCase()}${wanted.slice(1)}` : wanted)
  // From the end to the beginning, so that the places before stay true.
  let next = code
  if (list) next = withNames(next, list, [...list.names, name])
  else {
    const begin = /defineCode\(\s*(?:\([^)]*\)|[\w$]+)\s*=>\s*\(\{/.exec(code)
    if (!begin) return null
    const at = begin.index + begin[0].length
    next = `${code.slice(0, at)}${/^[ \t]*\r?\n/.test(code.slice(at)) ? `\n  parts: [${name}],` : ` parts: [${name}],`}${code.slice(at)}`
  }
  if (known !== null) return next
  const last = [...code.matchAll(/^import\b(?:[^'"]*\bfrom\s+)?\s*['"][^'"]+['"];?/gm)].at(-1)
  const at = last ? last.index + last[0].length : 0
  return at === 0 ? `${importOf(id, name)}\n${next}` : `${next.slice(0, at)}\n${importOf(id, name)}${next.slice(at)}`
}
/** The code without it, so that ours shows again. The import stays: it may bring styles along. */
export function withoutOwn(code: string, id: string): string | null {
  const [name, list] = [importedAs(code, id), listIn(code)]
  if (name === null || !list || !list.names.includes(name)) return null
  return withNames(code, list, list.names.filter((it) => it !== name))
}
