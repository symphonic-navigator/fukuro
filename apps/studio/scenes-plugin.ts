// During development the Studio reads and writes the folder "scenes" through the development server.
import { serveLocally, type DevServer } from './local-api.ts'
import { answer, LIMIT, readScenes } from './scenes-folder.ts'

export function scenes(dir: string) {
  return {
    name: 'fukuro-scenes',
    resolveId: (id: string) => (id === 'virtual:scenes' ? '\0virtual:scenes' : undefined),
    load: (id: string) => (id === '\0virtual:scenes' ? `export default ${JSON.stringify(readScenes(dir))}` : undefined),
    configureServer(server: DevServer) {
      serveLocally(server, '/__scenes', LIMIT, (method, name, text) => answer(dir, method, name, text))
    },
  }
}
