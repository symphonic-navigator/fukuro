// During development the Studio reads and writes the folder "scenes" through the development server.
import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { dirsOf, type Where } from './layers.ts'
import { serveLocally, type DevServer } from './local-api.ts'
import { answer, finishedScenes, LIMIT, readScenes } from './scenes-folder.ts'
import { watchFolder, type WatchServer } from './watch.ts'

/** `dir`: where the Studio writes. `where`: with the folders of mods. `finished`: for players. */
export function scenes(dir: string, where: Where = dir, finished = false) {
  /** What the Studio itself has saved last, by file name. */
  const saved = new Map<string, string | null>()
  return {
    name: 'fukuro-scenes',
    resolveId: (id: string) => (id === 'virtual:scenes' ? '\0virtual:scenes' : undefined),
    load: (id: string) => (id === '\0virtual:scenes' ? `export default ${JSON.stringify(finished ? finishedScenes(readScenes(where)) : readScenes(where))}` : undefined),
    configureServer(server: DevServer & WatchServer) {
      serveLocally(server, '/__scenes', LIMIT, (method, name, text) => {
        if (method === 'PUT') saved.set(`${name}.yaml`, text)
        if (method === 'DELETE') saved.set(`${name}.yaml`, null)
        return answer(dir, method, name, text, true, where)
      })
      // Somebody else has written a scene, such as an agent. What the Studio has saved is on the screen already.
      for (const folder of dirsOf(where)) watchFolder(server, 'virtual:scenes', folder, (path) => path.endsWith('.yaml') && saved.get(basename(path)) !== (existsSync(path) ? readFileSync(path, 'utf8') : null))
    },
  }
}
