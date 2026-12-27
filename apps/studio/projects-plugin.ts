// During development the projects sit behind the development server. A build knows nothing of them.
import type { GameFolder } from './game-folder.ts'
import { serveLocally, type DevServer } from './local-api.ts'
import { Projects, PROJECTS_LIMIT } from './projects-folder.ts'

export function projects(game: GameFolder) {
  return {
    name: 'fukuro-projects',
    configureServer(server: DevServer & { restart(): Promise<void> }) {
      // A moment later, so that the page still hears what came of it. It loads itself anew when the server is back.
      const again = () => { setTimeout(() => void server.restart(), 1500) }
      const all = new Projects({
        open: () => game.dir,
        house: {
          async show(dir) {
            process.env['FUKURO_GAME'] = dir
            again()
          },
          async renewed(packages) {
            if (packages) return 'It brought new packages: please end "pnpm dev" in the terminal with Ctrl + C and start it again.'
            again()
            return null
          },
        },
      })
      serveLocally(server, '/__projects', PROJECTS_LIMIT, (method, name, text) => all.answer(method, name, text))
    },
  }
}
