// Serves the YAML definitions to a Vite app as "virtual:rules-data", and the license as "virtual:rules-license".
import { existsSync, readFileSync, watch } from 'node:fs'
import { dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONTENT_DIR, writtenIn, type GameContent } from './node.ts'

const DATA = 'virtual:rules-data'
const LICENSE = 'virtual:rules-license'

interface Watcher { add(path: string): unknown; on(event: string, listener: (path: string) => void): unknown }
interface Server {
  watcher: Watcher
  moduleGraph: { getModuleById(id: string): unknown; invalidateModule(module: any): void }
  ws: { send(message: { type: 'full-reload' }): void }
}

/** The content of the engine, that of a game, and that of its mods, each with its layer. */
export function rulesData(game: GameContent = { layers: [] }) {
  const dirs = [CONTENT_DIR, ...game.layers.flatMap((it) => it.content)]
  return {
    name: 'fukuro-rules-data',
    resolveId: (id: string) => (id === DATA || id === LICENSE ? `\0${id}` : undefined),
    load(id: string) {
      if (id === `\0${DATA}`) return `export default ${JSON.stringify(writtenIn(game))}`
      if (id === `\0${LICENSE}`) return `export default ${JSON.stringify(readFileSync(fileURLToPath(new URL('../OGL.txt', import.meta.url)), 'utf8'))}`
      return undefined
    },
    configureServer(server: Server) {
      const renew = () => {
        const module = server.moduleGraph.getModuleById(`\0${DATA}`)
        if (module) server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload' })
      }
      for (const dir of dirs) {
        if (existsSync(dir) || !existsSync(dirname(dir))) { server.watcher.add(dir); continue }
        // A game that begins small has no such folder yet. The watcher of Vite does not notice when it comes.
        const waiting = watch(dirname(dir), { persistent: false }, () => {
          if (!existsSync(dir)) return
          waiting.close()
          server.watcher.add(dir)
          // Whatever came along with it was there before anybody looked.
          setTimeout(renew, 300)
        })
      }
      for (const event of ['add', 'change', 'unlink']) server.watcher.on(event, (path) => {
        if (!path.endsWith('.yaml') || !dirs.some((dir) => path.startsWith(dir.endsWith(sep) ? dir : dir + sep))) return
        renew()
      })
    },
  }
}
