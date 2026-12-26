// Serves the folder "code" as "virtual:game-code".
import { codeFile, filesOfCode } from './code-folder.ts'
import { watchFolder, type WatchServer } from './watch.ts'

const ID = 'virtual:game-code'
/** The program text of the module. Files come as text inside a script of their own, for pages that may not fetch. */
export function codeModule(dir: string): string {
  const code = codeFile(dir)
  const files = Object.entries(filesOfCode(dir)).map(([name, file]) => `${JSON.stringify(name)}: () => import(${JSON.stringify(`${file}?inline`)}).then((it) => it.default)`)
  return `${code ? `import code from ${JSON.stringify(code)}` : 'const code = undefined'}\nexport default { code, files: { ${files.join(',\n')} } }`
}
export function gameCode(dir: string) {
  return {
    name: 'fukuro-game-code',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? codeModule(dir) : undefined),
    configureServer(server: WatchServer) {
      // Changed code is the business of Vite. Here it is about files that come and go, and about those the code reads.
      watchFolder(server, ID, dir, (path, event) => event !== 'change' || !/\.(tsx?|css)$/.test(path))
    },
  }
}
