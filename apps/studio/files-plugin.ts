// The files of the open game: through the development server to read and write, and in a built Studio as "virtual:files" to read.
import { parseSync } from 'vite'
import { GameFiles } from './files-folder.ts'
import type { GameFolder } from './game-folder.ts'
import { serveLocally, type DevServer } from './local-api.ts'
import { LIMIT } from './scenes-folder.ts'
import type { FileProblem } from './src/project.ts'

const ID = 'virtual:files'
/** Notes and ideas stay at home when a Studio is built and shown to somebody. */
const SHOWN = /^(scenes|stories|content|code|music|engine)\/|^game\.yaml$/

/** Mistakes that keep code from running at all. What the types say about it, "pnpm typecheck" knows. */
export function codeProblems(path: string, text: string): FileProblem[] {
  if (!/\.(tsx?|js)$/.test(path)) return []
  return parseSync(path, text).errors.map(({ message, labels }): FileProblem => ({ text: message, line: text.slice(0, labels[0]?.start ?? 0).split('\n').length, stops: true }))
}
export function files(game: GameFolder) {
  const ours = new GameFiles(game, codeProblems)
  let building = false
  return {
    name: 'fukuro-files',
    configResolved(config: { command: string }) { building = config.command === 'build' },
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load(id: string) {
      if (id !== `\0${ID}`) return undefined
      const shown = building ? ours.list().filter(({ path }) => SHOWN.test(path)) : []
      return `export default ${JSON.stringify(shown.map(({ path }) => ({ path, text: ours.read(path) })))}`
    },
    configureServer(server: DevServer) { serveLocally(server, '/__files', LIMIT, (method, name, text) => ours.answer(method, name, text)) },
  }
}
