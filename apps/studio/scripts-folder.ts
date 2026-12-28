// The folder "scripts" of a game: index.ts exports "scripts", a list of everything that decides something. docs/cookbook/write-a-script.md
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative } from 'node:path'
import { impurities, type OpenScripts } from '@fukuro/game/scripts'
import { placesOf, type Where } from './layers.ts'
import { scriptsOf } from './src/game/rules.ts'

export const indexOfScripts = (dir: string): string | null => (existsSync(join(dir, 'index.ts')) ? join(dir, 'index.ts') : null)
const load = createRequire(import.meta.url)

/** Reads the scripts of a game and its mods in Node, and looks for what no script may do. */
export function readScripts(where: Where): OpenScripts {
  const problems: string[] = []
  const layers = placesOf(where).map(({ layer, dir }) => {
    if (existsSync(dir)) {
      const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !file.includes('node_modules'))
      const texts = files.map((file) => [`scripts/${file.replaceAll('\\', '/')}`, readFileSync(join(dir, file), 'utf8')] as const)
      // A repository may keep its tools in a folder of this name, as the engine does. They are none of ours.
      const ours = indexOfScripts(dir) || texts.some(([, text]) => text.includes('@fukuro/game/scripts'))
      if (ours) for (const [name, text] of texts) problems.push(...impurities(name, text))
      if (ours && !indexOfScripts(dir)) problems.push('scripts: there is no index.ts, so none of these scripts is known')
    }
    const file = indexOfScripts(dir)
    try {
      return { layer, scripts: file ? (load(file) as { scripts?: unknown }).scripts ?? null : [] }
    } catch (error) {
      problems.push(`scripts/${file ? relative(dir, file) : ''}: ${(error as Error).message}`)
      return { layer, scripts: [] }
    }
  })
  const open = scriptsOf(layers)
  return { ...open, problems: [...problems, ...open.problems] }
}
