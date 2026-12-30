// The files of a game as text: what the Studio may read and write there, for the development server and for the desktop program.
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CONTENT_DIR } from '@fukuro/rules-data/node'
import { ENGINE, readGameInfo, type GameFolder } from './game-folder.ts'
import { lookNames } from './interface-folder.ts'
import type { Answer } from './scenes-folder.ts'
import { hitsIn, MOST, type FileProblem, type GameFile, type Hit } from './src/project.ts'

/** What belongs to a game. Everything else in its folder, such as the setup of its tools, is none of the Studio's business. */
const FOLDERS = ['scenes', 'stories', 'content', 'code', 'music', 'sounds', 'movements', 'interface', 'ideas', 'docs']
const SINGLE = ['game.yaml', 'saves.ts', 'README.md', 'CLAUDE.md']
/** The definitions of the engine stand beside those of the game, to look things up and to copy from. */
const SHELF = 'engine'
const TEXT = /\.(ya?ml|tsx?|js|css|json|md|txt|glsl|wgsl)$/
const PART = /^[A-Za-z0-9_][A-Za-z0-9_.~ -]{0,100}$/
const LIMIT = 30_000_000
/** Larger ones are pictures in disguise. They are listed, but not searched. */
const SEARCHED = 1_000_000

const versionOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)
const same = (a: string, b: string) => join(a, '.') === join(b, '.')

export class GameFiles {
  #dir: string
  /** The engine itself is open: then its definitions are what one works on. */
  #own: boolean
  #problems: (path: string, text: string) => FileProblem[]
  /** `problems`: looks at code before it is written. */
  constructor(game: Pick<GameFolder, 'dir'>, problems: (path: string, text: string) => FileProblem[] = () => []) {
    this.#dir = game.dir
    this.#problems = problems
    this.#own = same(game.dir, ENGINE)
  }
  /** Where a file lies, or null if it is none of ours. No link leads out of the folder. */
  #find(path: string): { file: string; writable: boolean } | null {
    const parts = path.split('/')
    if (!TEXT.test(path) || !parts.every((part) => PART.test(part) && part !== 'node_modules')) return null
    const shelf = parts[0] === SHELF
    if (!shelf && !(parts.length === 1 ? SINGLE.includes(path) : FOLDERS.includes(parts[0]!))) return null
    const root = shelf ? CONTENT_DIR : this.#dir
    let at = root
    for (const part of shelf ? parts.slice(1) : parts) {
      at = join(at, part)
      if (lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) return null
    }
    return at === root ? null : { file: at, writable: !shelf || this.#own }
  }
  list(): GameFile[] {
    const files: GameFile[] = []
    const walk = (dir: string, name: string, writable: boolean) => {
      for (const it of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        if (!PART.test(it.name) || it.name === 'node_modules') continue
        if (it.isDirectory()) walk(join(dir, it.name), `${name}/${it.name}`, writable)
        else if (it.isFile() && TEXT.test(it.name)) files.push({ path: `${name}/${it.name}`, ...(writable ? {} : { fixed: true }) })
      }
    }
    for (const name of SINGLE) if (existsSync(join(this.#dir, name)) && this.#find(name)) files.push({ path: name })
    for (const name of FOLDERS) if (lstatSync(join(this.#dir, name), { throwIfNoEntry: false })?.isDirectory()) walk(join(this.#dir, name), name, true)
    walk(CONTENT_DIR, SHELF, this.#own)
    return files
  }
  read(path: string): string | null {
    const found = this.#find(path)
    return found && existsSync(found.file) ? readFileSync(found.file, 'utf8') : null
  }
  /** Lines with these words, in the files of the game first. */
  search(words: string): Hit[] {
    const hits: Hit[] = []
    for (const { path } of this.list()) {
      const text = this.read(path)
      if (text !== null && text.length < SEARCHED) hits.push(...hitsIn(path, text, words))
      if (hits.length >= MOST) break
    }
    return hits.slice(0, MOST)
  }
  /**
   * Answers one request of the Studio. `name` is what comes after "/__files/".
   * GET: all files; "?words": those lines; a path: one file. PUT: `{ text, was }`, with the version one has read, or null for a new file.
   */
  answer(method: string, name: string, body: string): Answer {
    if (method === 'GET' && name === '') return { status: 200, body: this.list() }
    if (method === 'GET' && name.startsWith('?')) return { status: 200, body: this.search(decoded(name.slice(1)) ?? '') }
    const path = decoded(name)
    const found = path === null ? null : this.#find(path)
    if (!found) return { status: 400, body: { problem: 'This is no file of the game. Folders and names take letters, digits, hyphens and dots.' } }
    const now = existsSync(found.file) ? readFileSync(found.file, 'utf8') : null
    if (method === 'GET') return now === null ? { status: 404, body: { problem: `There is no ${path}.` } } : { status: 200, body: { text: now, version: versionOf(now) } }
    if (method !== 'PUT') return { status: 400, body: { problem: 'The Studio only reads and writes files.' } }
    if (!found.writable) return { status: 403, body: { problem: 'This belongs to the engine. Copy it into the folder "content" of your game.' } }
    if (body.length > LIMIT) return { status: 413, body: { problem: 'This is too large.' } }
    const { text, was } = JSON.parse(body) as { text: unknown; was: unknown }
    if (typeof text !== 'string') return { status: 400, body: { problem: 'There is no text.' } }
    // Somebody else may have written it meanwhile, such as an agent.
    if ((now === null ? null : versionOf(now)) !== was) return { status: 409, body: now === null ? { text: null, version: null } : { text: now, version: versionOf(now) } }
    const problems = path === 'game.yaml' ? infoProblems(text, this.#dir) : this.#problems(path!, text)
    if (problems.length > 0) return { status: 422, body: { problems } }
    mkdirSync(dirname(found.file), { recursive: true })
    writeFileSync(found.file, text)
    return { status: 200, body: { version: versionOf(text) } }
  }
}
const decoded = (text: string): string | null => { try { return decodeURIComponent(text) } catch { return null } }
/** Without a readable game.yaml no Studio starts. */
function infoProblems(text: string, dir: string): FileProblem[] {
  try { return readGameInfo(text, lookNames(join(dir, 'interface'))), [] } catch (error) { return (error as Error).message.split('\n').map((line) => ({ text: line, stops: true })) }
}
