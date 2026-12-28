// Serves the folders "movements" as "virtual:movements": that of the engine, for every game, and that of the open game. During development the Studio writes there.
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fill } from '@fukuro/rules'
import { parse, stringify } from 'yaml'
import { ENGINE } from './game-folder.ts'
import { dirsOf, layFiles, placesOf, type Where } from './layers.ts'
import { serveLocally, type DevServer } from './local-api.ts'
import { answer, LIMIT, readScenes } from './scenes-folder.ts'
import { watchFolder, type WatchServer } from './watch.ts'

const ID = 'virtual:movements'
export const EVERY = join(ENGINE, 'movements')
/** The engine is a game too, and its movements are for every game. */
export const movementFiles = (where: Where) => ({ every: readScenes(EVERY), game: dirsOf(where).every((dir) => resolve(dir) === resolve(EVERY)) ? null : ownMovements(where) })
/** Who uses what is said figure by figure, so there all layers count. */
function ownMovements(where: Where): Record<string, string> {
  const every = placesOf(where).filter(({ dir }) => resolve(dir) !== resolve(EVERY))
  const { things } = layFiles(every.map(({ layer, dir }) => ({ layer, dir })), 'movements', readScenes)
  const uses = placesOf(where).flatMap(({ dir }) => readScenes(dir)['uses'] ?? [])
  return uses.length < 2 ? things : { ...things, uses: stringify(uses.map((text) => (parse(text) ?? {}) as Record<string, unknown>).reduce(fill)) }
}
export function movements(dir: string, where: Where = dir) {
  /** What the Studio itself has saved last, by path. */
  const saved = new Map<string, string | null>()
  return {
    name: 'fukuro-movements',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? `export default ${JSON.stringify(movementFiles(where))}` : undefined),
    configureServer(server: DevServer & WatchServer) {
      serveLocally(server, '/__movements', LIMIT, (method, path, text) => {
        if (method === 'GET') return { status: 200, body: movementFiles(where) }
        const [scope, name] = [dirname(path), basename(path)]
        if (scope !== 'every' && scope !== 'game') return { status: 400, body: { problem: 'for every game, or for this one?' } }
        const folder = scope === 'every' ? EVERY : dir
        if (method === 'PUT' || method === 'DELETE') saved.set(join(folder, `${name}.yaml`), method === 'PUT' ? text : null)
        return answer(folder, method, name, text, true)
      })
      const own = (path: string) => saved.has(path) && saved.get(path) === (existsSync(path) ? readFileSync(path, 'utf8') : null)
      for (const folder of new Set([EVERY, ...dirsOf(where).map((it) => resolve(it))])) watchFolder(server, ID, folder, (path) => path.endsWith('.yaml') && !own(path))
    },
  }
}
