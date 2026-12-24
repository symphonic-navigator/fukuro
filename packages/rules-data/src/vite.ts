// Serves the YAML definitions to a Vite app as "virtual:rules-data", and the license as "virtual:rules-license".
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CONTENT_DIR, loadDefinitions } from './node.ts'

const DATA = 'virtual:rules-data'
const LICENSE = 'virtual:rules-license'

interface Watcher { add(path: string): unknown; on(event: string, listener: (path: string) => void): unknown }
interface Server {
  watcher: Watcher
  moduleGraph: { getModuleById(id: string): unknown; invalidateModule(module: any): void }
  ws: { send(message: { type: 'full-reload' }): void }
}

export function rulesData() {
  return {
    name: 'fukuro-rules-data',
    resolveId: (id: string) => (id === DATA || id === LICENSE ? `\0${id}` : undefined),
    load(id: string) {
      if (id === `\0${DATA}`) return `export default ${JSON.stringify(loadDefinitions())}`
      if (id === `\0${LICENSE}`) return `export default ${JSON.stringify(readFileSync(fileURLToPath(new URL('../OGL.txt', import.meta.url)), 'utf8'))}`
      return undefined
    },
    configureServer(server: Server) {
      server.watcher.add(CONTENT_DIR)
      server.watcher.on('change', (path) => {
        if (!path.startsWith(CONTENT_DIR)) return
        const module = server.moduleGraph.getModuleById(`\0${DATA}`)
        if (module) server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload' })
      })
    },
  }
}
