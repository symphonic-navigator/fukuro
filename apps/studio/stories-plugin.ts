// Serves the folders "stories" as "virtual:stories": the YAML as data, and hooks.ts, words.ts and sequences.ts where a story has them.
import { join } from 'node:path'
import { ENGINE, placesIn } from './game-folder.ts'
import { codeOfStory, storyIn, storyNames, type Told } from './stories-folder.ts'
import { watchFolder, type WatchServer } from './watch.ts'

const ID = 'virtual:stories'

/** The program text of the module. */
export function storiesModule(game: Told): string {
  const imports = [`import { layCode } from ${JSON.stringify(join(ENGINE, 'apps/studio/src/story/library.ts'))}`]
  const entries = storyNames(game).map((name, i) => {
    const layers = codeOfStory(game, name).map((files, k) => `{ ${files.map(({ part, file }) => {
      imports.push(`import { ${part} as ${part}${i}_${k} } from ${JSON.stringify(file)}`)
      return `${part}: ${part}${i}_${k}`
    }).join(', ')} }`)
    return `${JSON.stringify(name)}: { definitions: ${JSON.stringify(storyIn(game, name).definitions)}, ...layCode([${layers.join(', ')}]) }`
  })
  return `${imports.join('\n')}\nexport default { ${entries.join(',\n')} }`
}
export function stories(game: Told) {
  return {
    name: 'fukuro-stories',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? storiesModule(game) : undefined),
    configureServer(server: WatchServer) {
      // Changes in code are the business of Vite, but a new hooks.ts has to get into the module.
      for (const { dir } of placesIn(game, 'stories')) watchFolder(server, ID, dir, (path, event) => /\.ya?ml$/.test(path) || (event !== 'change' && /[\\/](hooks|words|sequences)\.ts$/.test(path)))
    },
  }
}
