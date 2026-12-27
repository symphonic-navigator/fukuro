// Serves the pictures in the folder "maps" as "virtual:maps". They lie under the player's map.
import { existsSync, readdirSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { watchFolder, type WatchServer } from './watch.ts'

const ID = 'virtual:maps'
const PICTURE = /\.(webp|png|jpg)$/i
/** The pictures by the scene they show, as paths. */
export const picturesIn = (dir: string): Record<string, string> =>
  !existsSync(dir) ? {} : Object.fromEntries(readdirSync(dir).filter((file) => PICTURE.test(file)).sort().map((file) => [basename(file, extname(file)), join(dir, file)]))
export function maps(dir: string) {
  return {
    name: 'fukuro-maps',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? `export default { ${Object.entries(picturesIn(dir)).map(([scene, file]) => `${JSON.stringify(scene)}: () => import(${JSON.stringify(`${file}?inline`)}).then((it) => it.default)`).join(',\n')} }` : undefined),
    configureServer(server: WatchServer) { watchFolder(server, ID, dir, () => true) },
  }
}
