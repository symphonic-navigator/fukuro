// Serves the folder "stories" as "virtual:stories": the YAML as data, and hooks.ts, words.ts and sequences.ts where a story has them.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { withGameSettings, type GameSettings } from '@fukuro/story'
import { loadFolder } from '@fukuro/story/node'
import type { GameFolder } from './game-folder.ts'
import { watchFolder, type WatchServer } from './watch.ts'

const ID = 'virtual:stories'

/** The folders in "stories" that hold a story. */
export const storyNames = (dir: string): string[] => (!existsSync(dir) ? [] : readdirSync(dir, { withFileTypes: true }).filter((it) => it.isDirectory() && existsSync(join(dir, it.name, 'settings.yaml'))).map((it) => it.name).sort())
/** The program text of the module. */
export function storiesModule(dir: string, settings?: GameSettings): string {
  const imports: string[] = []
  const entries = storyNames(dir).map((name, i) => {
    const code = (['hooks', 'words', 'sequences'] as const).filter((part) => existsSync(join(dir, name, `${part}.ts`)))
    for (const part of code) imports.push(`import { ${part} as ${part}${i} } from ${JSON.stringify(join(dir, name, `${part}.ts`))}`)
    return `${JSON.stringify(name)}: { definitions: ${JSON.stringify(withGameSettings(loadFolder(join(dir, name), dir), settings))}${code.map((part) => `, ${part}: ${part}${i}`).join('')} }`
  })
  return `${imports.join('\n')}\nexport default { ${entries.join(',\n')} }`
}
export function stories({ stories: dir, settings }: Pick<GameFolder, 'stories' | 'settings'>) {
  return {
    name: 'fukuro-stories',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? storiesModule(dir, settings) : undefined),
    configureServer(server: WatchServer) {
      // Changes in code are the business of Vite, but a new hooks.ts has to get into the module.
      watchFolder(server, ID, dir, (path, event) => /\.ya?ml$/.test(path) || (event !== 'change' && /[\\/](hooks|words|sequences)\.ts$/.test(path)))
    },
  }
}
