// The files of the open game as text. The development server, the desktop program and the page speak of them in the same way.

/** `path` as seen from the folder of the game, or "engine/…" for the definitions of the engine. `fixed`: to read, not to change. */
export interface GameFile { path: string; fixed?: true }
export interface Hit { path: string; /** Counted from 1. */ line: number; text: string }
/** So many hits are shown. Whoever finds more looks for something more exact. */
export const MOST = 200
const PER_FILE = 20

/** Lines in which the words stand, as one piece and in any case. */
export function hitsIn(path: string, text: string, words: string): Hit[] {
  const wanted = words.trim().toLowerCase()
  if (wanted.length < 2 || !text.toLowerCase().includes(wanted)) return []
  const hits: Hit[] = []
  for (const [i, line] of text.split('\n').entries()) {
    const at = line.toLowerCase().indexOf(wanted)
    if (at < 0) continue
    // Long lines are shown around the place that was found.
    hits.push({ path, line: i + 1, text: (at > 80 ? `… ${line.slice(at - 60)}` : line.trim()).slice(0, 200) })
    if (hits.length === PER_FILE) break
  }
  return hits
}

export interface FileProblem { text: string; line?: number; /** Another file than the one that was looked at. */ path?: string; /** Saved like this, the Studio could not start any more. */ stops?: true }

const FOLDER_WORDS: Record<string, string> = { scenes: 'places, with everybody in them', stories: 'people, conversations, quests', content: 'monsters, items, spells of the game', code: 'shaders, shows, panels, screens', movements: 'how figures walk, fight and dance', music: 'lists of tracks', ideas: 'told, not built yet', docs: '', engine: 'definitions of the engine, to look up' }
export const aboutFolder = (folder: string): string => FOLDER_WORDS[folder] ?? ''

/** What a new file begins with, so that nobody starts from an empty page. Null: files like this are not made here. */
export function firstText(path: string): string | null {
  const name = (/([^/]+)\.\w+$/.exec(path)?.[1] ?? '').replace(/[-_.]+/g, ' ').trim()
  const title = name.charAt(0).toUpperCase() + name.slice(1)
  if (path.endsWith('.md')) return `# ${title}\n`
  if (/\.ya?ml$/.test(path)) return `# ${title}\n`
  return /\.(tsx?|js|css|json|txt|glsl|wgsl)$/.test(path) ? '' : null
}
