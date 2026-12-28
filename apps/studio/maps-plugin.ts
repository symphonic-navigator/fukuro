// Serves the pictures in the folder "maps" as "virtual:maps". They lie under the player's map.
import { existsSync, readdirSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { dirsOf, layFiles, type Where } from './layers.ts'
import { watchFolder, type WatchServer } from './watch.ts'

const ID = 'virtual:maps'
const PICTURE = /\.(webp|png|jpg)$/i
const shown = (dir: string): Record<string, string> =>
  !existsSync(dir) ? {} : Object.fromEntries(readdirSync(dir).filter((file) => PICTURE.test(file)).sort().map((file) => [basename(file, extname(file)), join(dir, file)]))
/** The pictures by the scene they show, as paths. */
export const picturesIn = (where: Where): Record<string, string> => layFiles(where, 'maps', shown).things
export function maps(where: Where) {
  return {
    name: 'fukuro-maps',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? `export default { ${Object.entries(picturesIn(where)).map(([scene, file]) => `${JSON.stringify(scene)}: () => import(${JSON.stringify(`${file}?inline`)}).then((it) => it.default)`).join(',\n')} }` : undefined),
    configureServer(server: WatchServer) { for (const dir of dirsOf(where)) watchFolder(server, ID, dir, () => true) },
  }
}
