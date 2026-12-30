// Serves the folders "sounds" as "virtual:sounds".
import { mixesOf, takesOfAll, notesOfAll, spokenOfAll, voicesOfAll, withCommon } from './sounds-folder.ts'
import { dirsOf, type Where } from './layers.ts'
import { basename } from 'node:path'
import { forget, watchFolder, type WatchServer } from './watch.ts'

const ID = 'virtual:sounds'
/** The program text of the module. Recordings come as text inside a script of their own, for pages that may not fetch. */
export function soundsModule(where: Where): string {
  const files = Object.entries(takesOfAll(where)).map(([take, file]) => `${JSON.stringify(take)}: () => import(${JSON.stringify(`${file}?inline`)}).then((it) => it.default)`)
  return `export default { notes: ${JSON.stringify(notesOfAll(where))}, mixes: ${JSON.stringify(mixesOf(where))}, voices: ${JSON.stringify(voicesOfAll(where))}, spoken: ${JSON.stringify(spokenOfAll(where))}, files: { ${files.join(',\n')} } }`
}
export function sounds(where: Where) {
  return {
    name: 'fukuro-sounds',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? soundsModule(where) : undefined),
    configureServer(server: WatchServer) {
      for (const folder of dirsOf(withCommon(where))) watchFolder(server, ID, folder, (path, event) => {
        // The Studio writes this one while somebody listens. The next page that loads gets it.
        if (basename(path) === 'mix.yaml') return forget(server, ID), false
        return path.endsWith('.yaml') || event !== 'change'
      })
    },
  }
}
