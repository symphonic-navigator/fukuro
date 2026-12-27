// Starts a game in a folder of its own: node scripts/new-game.ts ../my-game "My Game"
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GAMES, workingFolder } from '../apps/studio/projects-folder.ts'

const ENGINE = fileURLToPath(new URL('..', import.meta.url))
const TEMPLATE = join(ENGINE, 'templates/game')
/** Where files go that would mean something to git or GitHub while they lie in the engine. */
const PLACES: Record<string, string> = { gitignore: '.gitignore', 'github-workflows/check.yml': '.github/workflows/check.yml' }

export const idOf = (name: string): string => name.normalize('NFKD').replaceAll(/[\u0300-\u036f'’]/g, '').toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replaceAll(/^-|-$/g, '')
/** Writes the files of a new game. What is there already stays as it is. */
export function newGame(folder: string, name: string): { id: string; written: string[]; kept: string[] } {
  const to = resolve(folder)
  const id = idOf(name)
  if (!id) throw new Error(`"${name}" needs at least one letter from a to z or a digit, for the ID of the game.`)
  if (existsSync(join(to, 'game.yaml'))) throw new Error(`${to} is a game already. It stays as it is.`)
  const inside = relative(ENGINE, to)
  // The working folder of the Studio has a link to the engine, so that a game says the same there as beside the engine.
  const working = dirname(inside) === GAMES
  if (!working && !inside.startsWith('..') && !isAbsolute(inside)) throw new Error(`The game has to lie in the folder "${GAMES}" of the engine, or outside of the engine, best beside it.`)
  if (working) workingFolder()
  const engine = working ? '../fukuro' : relative(to, ENGINE).replaceAll('\\', '/')
  const [written, kept]: [string[], string[]] = [[], []]
  for (const entry of readdirSync(TEMPLATE, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const from = join(entry.parentPath, entry.name)
    const path = relative(TEMPLATE, from).replaceAll('\\', '/')
    const file = PLACES[path] ?? path
    if (existsSync(join(to, file))) { kept.push(file); continue }
    const text = readFileSync(from, 'utf8').replaceAll('__ENGINE__', engine).replaceAll('__ID__', id).replaceAll('__NAME__', () => (file === 'game.yaml' ? JSON.stringify(name) : name))
    mkdirSync(dirname(join(to, file)), { recursive: true })
    writeFileSync(join(to, file), text)
    written.push(file)
  }
  return { id, written, kept }
}

if (import.meta.main) {
  const [folder, name] = process.argv.slice(2)
  if (!folder || !name) {
    console.error('node scripts/new-game.ts <folder beside the engine> "<name of the game>"')
    process.exit(1)
  }
  try {
    const { id, written, kept } = newGame(folder, name)
    console.log(`${name} (${id}): ${written.length} files in ${resolve(folder)}.${kept.length > 0 ? `\nStayed as they were, have a look whether something is missing there: ${kept.join(', ')}` : ''}\n\n  cd ${folder}\n  node setup.ts   # once\n  pnpm check\n  pnpm play       # the game\n  pnpm dev        # the Studio`)
  } catch (error) {
    console.error((error as Error).message)
    process.exitCode = 1
  }
}
