// Our own pages as text, for whoever copies one into a game: the browser's side of parts-folder.ts.
import { asCopy } from './own-parts.ts'

const FILES = import.meta.glob<string>('./parts/*.tsx', { query: '?raw', import: 'default', eager: true })
const TEXTS: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(FILES).map(([path, text]) => [path.slice('./parts/'.length, -'.tsx'.length), text.replaceAll('\r\n', '\n')]))
export const ORIGINALS: readonly string[] = Object.keys(TEXTS).sort()
/** What a page says about itself. */
export const docOf = (id: string): string => /definePart\([^']*'[^']*',\s*doc: '((?:[^'\\]|\\.)*)'/.exec(TEXTS[id] ?? '')?.[1]?.replaceAll("\\'", "'") ?? ''
export async function original(id: string): Promise<string | null> {
  const text = TEXTS[id]
  if (text === undefined) return null
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return asCopy(id, text, [...hash].map((it) => it.toString(16).padStart(2, '0')).join('').slice(0, 12))
}
