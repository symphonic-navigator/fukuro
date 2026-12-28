// Serves the folder "code" as "virtual:game-code".
import { normalizePath } from 'vite'
import { codeFile, filesOfCode } from './code-folder.ts'
import { dirsOf, placesOf, type Where } from './layers.ts'
import { watchFolder, type WatchServer } from './watch.ts'

const ID = 'virtual:game-code'
/** The program text of the module. Files come as text inside a script of their own, for pages that may not fetch. */
export function codeModule(where: Where): string {
  const layers = placesOf(where).map(({ layer, dir }, i) => ({ layer, ...oneLayer(dir, i) }))
  return `${layers.map((it) => it.imports).join('')}export default [${layers.map(({ layer, made }) => `{ layer: ${JSON.stringify(layer)}, ${made} }`).join(',\n')}]`
}
function oneLayer(dir: string, i: number): { imports: string; made: string } {
  const code = codeFile(dir)
  const files = Object.entries(filesOfCode(dir)).map(([name, file]) => `${JSON.stringify(name)}: () => import(${JSON.stringify(`${file}?inline`)}).then((it) => it.default)`)
  return { imports: code ? `import code${i} from ${JSON.stringify(code)}\n` : '', made: `code: ${code ? `code${i}` : 'undefined'}, files: { ${files.join(',\n')} }` }
}
export function gameCode(where: Where) {
  return {
    name: 'fukuro-game-code',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? codeModule(where) : undefined),
    // The page begins anew and goes on where it was. Changing parts of a running game would start it a second time in the same page.
    configureServer(server: WatchServer) { for (const dir of dirsOf(where)) watchFolder(server, ID, dir, () => true) },
    hotUpdate: ({ file }: { file: string }): [] | undefined => (dirsOf(where).some((dir) => normalizePath(file).startsWith(`${normalizePath(dir)}/`)) ? [] : undefined),
  }
}
