// During development: loads the page anew when files of the game change, come or go.
import { existsSync, readdirSync, watch } from 'node:fs'
import { dirname, join, sep } from 'node:path'

export interface WatchServer {
  watcher: { add(path: string): unknown; on(event: string, listener: (path: string) => void): unknown }
  moduleGraph: { getModuleById(id: string): unknown; invalidateModule(module: any): void }
  ws: { send(message: { type: 'full-reload' }): void }
}
/** The module is made anew when somebody asks for it again. */
export function forget(server: WatchServer, id: string): void {
  const module = server.moduleGraph.getModuleById(`\0${id}`)
  if (module) server.moduleGraph.invalidateModule(module)
}
function renew(server: WatchServer, id: string): void {
  forget(server, id)
  server.ws.send({ type: 'full-reload' })
}
/** `id`: the virtual module made from the folder. `counts`: whether a file matters for it. */
export function watchFolder(server: WatchServer, id: string, dir: string, counts: (path: string, event: string) => boolean): void {
  for (const event of ['add', 'change', 'unlink']) server.watcher.on(event, (path) => {
    if (path.startsWith(dir + sep) && counts(path, event)) renew(server, id)
  })
  if (existsSync(dir)) return void server.watcher.add(dir)
  // A game that begins small has no such folder yet. The watcher of Vite does not notice when it comes.
  if (!existsSync(dirname(dir))) return
  const waiting = watch(dirname(dir), { persistent: false }, () => {
    if (!existsSync(dir)) return
    waiting.close()
    server.watcher.add(dir)
    // Whatever came along with it was there before anybody looked.
    setTimeout(() => { if (readdirSync(dir).some((file) => counts(join(dir, file), 'add'))) renew(server, id) }, 300)
  })
}
/** One file. `read` takes it in, and says whether it makes sense. */
export function watchFile(server: WatchServer, id: string, file: string, read: () => boolean): void {
  server.watcher.add(file)
  server.watcher.on('change', (path) => { if (path === file && read()) renew(server, id) })
}
