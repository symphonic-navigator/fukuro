// Serves the folder "scripts" as "virtual:game-scripts", to the page and to the worker with the minds.
import type { Plugin } from 'vite'
import { placesIn, type GameFolder } from './game-folder.ts'
import { placesOf, type Where } from './layers.ts'
import { indexOfScripts } from './scripts-folder.ts'
import { stories } from './stories-plugin.ts'
import { watchFolder } from './watch.ts'

const ID = 'virtual:game-scripts'
/** The program text of the module. */
export function scriptsModule(where: Where): string {
  const layers = placesOf(where).map(({ layer, dir }) => ({ layer, file: indexOfScripts(dir) }))
  const imports = layers.map(({ file }, i) => (file ? `import { scripts as scripts${i} } from ${JSON.stringify(file)}\n` : ''))
  return `${imports.join('')}export default [${layers.map(({ layer, file }, i) => `{ layer: ${JSON.stringify(layer)}, scripts: ${file ? `scripts${i}` : '[]'} }`).join(', ')}]`
}
export function gameScripts(where: Where) {
  return {
    name: 'fukuro-game-scripts',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? scriptsModule(where) : undefined),
    configureServer(server) {
      // Changes in code are the business of Vite, but a new index.ts has to get into the module.
      for (const { dir } of placesOf(where)) watchFolder(server, ID, dir, (path, event) => event !== 'change' && path.endsWith('.ts'))
    },
  } satisfies Plugin
}
/** For the worker in a build, which is packed by itself. It needs the stories only if there are scripts that may ask for them. */
export function forWorker(open: GameFolder): Plugin[] {
  const where = placesIn(open, 'scripts')
  const none: Plugin = { name: 'fukuro-no-stories', resolveId: (id) => (id === 'virtual:stories' ? `\0${id}` : undefined), load: (id) => (id === '\0virtual:stories' ? 'export default {}' : undefined) }
  return [gameScripts(where), where.some(({ dir }) => indexOfScripts(dir)) ? stories(open) as Plugin : none]
}
