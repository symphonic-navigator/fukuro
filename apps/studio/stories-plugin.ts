// Serves the folder "stories" as "virtual:stories": the YAML as data, and hooks.ts and words.ts where a story has them.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { loadFolder } from '@fukuro/story/node'

const ID = 'virtual:stories'
interface Server {
  watcher: { add(path: string): unknown; on(event: string, listener: (path: string) => void): unknown }
  moduleGraph: { getModuleById(id: string): unknown; invalidateModule(module: any): void }
  ws: { send(message: { type: 'full-reload' }): void }
}

/** The program text of the module. */
export function storiesModule(dir: string): string {
  const names = readdirSync(dir, { withFileTypes: true }).filter((it) => it.isDirectory() && existsSync(join(dir, it.name, 'settings.yaml'))).map((it) => it.name).sort()
  const imports: string[] = []
  const entries = names.map((name, i) => {
    const code = (['hooks', 'words'] as const).filter((part) => existsSync(join(dir, name, `${part}.ts`)))
    for (const part of code) imports.push(`import { ${part} as ${part}${i} } from ${JSON.stringify(join(dir, name, `${part}.ts`))}`)
    return `${JSON.stringify(name)}: { definitions: ${JSON.stringify(loadFolder(join(dir, name), dir))}${code.map((part) => `, ${part}: ${part}${i}`).join('')} }`
  })
  return `${imports.join('\n')}\nexport default { ${entries.join(',\n')} }`
}
export function stories(dir: string) {
  return {
    name: 'fukuro-stories',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? storiesModule(dir) : undefined),
    configureServer(server: Server) {
      server.watcher.add(dir)
      server.watcher.on('change', (path) => {
        if (!path.startsWith(dir) || !/\.ya?ml$/.test(path)) return
        const module = server.moduleGraph.getModuleById(`\0${ID}`)
        if (module) server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload' })
      })
    },
  }
}
