// Copies of our pages in the code of a game: where they come from, and whether ours has changed since.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ENGINE } from './game-folder.ts'

const OURS = join(ENGINE, 'apps/studio/src/parts')
/** Our pages that can be copied. */
export const copyable = (): string[] => readdirSync(OURS).filter((it) => it.endsWith('.tsx')).map((it) => it.slice(0, -'.tsx'.length)).sort()
const stampOf = (text: string): string => createHash('sha256').update(text.replaceAll('\r\n', '\n')).digest('hex').slice(0, 12)
/** Our page as a file for a game. It remembers what it was made from. Null: there is none of this name. */
export function copyOf(id: string): string | null {
  if (!copyable().includes(id)) return null
  const text = readFileSync(join(OURS, `${id}.tsx`), 'utf8')
  const [pragma, ...rest] = text.split('\n')
  return [pragma, `// Copied from the page "${id}" of the engine, as of ${stampOf(text)}. "pnpm check" says when ours has changed since.`, ...rest].join('\n')
}
/** Copies whose original is another by now. Nothing is broken by that, but something may be worth taking over. */
export function oldCopies(code: string): string[] {
  if (!existsSync(code)) return []
  return readdirSync(code, { recursive: true, encoding: 'utf8' }).filter((it) => /\.tsx?$/.test(it) && !it.includes('node_modules')).sort().flatMap((file) => {
    const [, id, stamp] = /^\/\/ Copied from the page "([a-z0-9-]+)" of the engine, as of ([0-9a-f]{12})\./m.exec(readFileSync(join(code, file), 'utf8')) ?? []
    if (!id) return []
    const where = `code/${file.replaceAll('\\', '/')}`
    if (!copyable().includes(id)) return [`${where} is a copy of the page "${id}", which the engine does not have any more.`]
    const now = stampOf(readFileSync(join(OURS, `${id}.tsx`), 'utf8'))
    return now === stamp ? [] : [`${where} is a copy of the page "${id}", which has changed in the engine since. Compare it with apps/studio/src/parts/${id}.tsx there, take over what you want, and write ${now} into its second line.`]
  })
}
