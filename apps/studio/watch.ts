// During development: loads the page anew when files of the game change, come or go.
import { sep } from 'node:path'

export interface WatchServer {
  watcher: { add(path: string): unknown; on(event: string, listener: (path: string) => void): unknown }
  moduleGraph: { getModuleById(id: string): unknown; invalidateModule(module: any): void }
  ws: { send(message: { type: 'full-reload' }): void }
}
/** `id`: the virtual module made from the folder. `counts`: whether a file matters for it. */
export function watchFolder(server: WatchServer, id: string, dir: string, counts: (path: string, event: string) => boolean): void {
  server.watcher.add(dir)
  for (const event of ['add', 'change', 'unlink']) server.watcher.on(event, (path) => {
    if (!path.startsWith(dir + sep) || !counts(path, event)) return
    const module = server.moduleGraph.getModuleById(`\0${id}`)
    if (module) server.moduleGraph.invalidateModule(module)
    server.ws.send({ type: 'full-reload' })
  })
}
