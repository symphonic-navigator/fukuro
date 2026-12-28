// Serves the folder "music" as "virtual:music". During development the Studio writes its lists there.
import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { dirsOf, placesOf, type Where } from './layers.ts'
import { serveLocally, type DevServer } from './local-api.ts'
import { recordingsIn, scriptsFile } from './music-folder.ts'
import { answer, LIMIT, readScenes } from './scenes-folder.ts'
import { watchFolder, type WatchServer } from './watch.ts'

const ID = 'virtual:music'
/** The program text of the module. Recordings come as text inside a script of their own, for pages that may not fetch. */
export function musicModule(where: Where): string {
  /** From above to below: whoever asks for a script by its name gets the uppermost. */
  const scripts = placesOf(where).flatMap(({ dir }) => scriptsFile(dir) ?? []).reverse()
  const files = Object.entries(recordingsIn(where)).map(([track, file]) => `${JSON.stringify(track)}: () => import(${JSON.stringify(`${file}?inline`)}).then((it) => it.default)`)
  return `${scripts.map((file, i) => `import { scripts as scripts${i} } from ${JSON.stringify(file)}\n`).join('')}export default { lists: ${JSON.stringify(readScenes(where))}, scripts: [${scripts.map((_, i) => `...scripts${i}`).join(', ')}], files: { ${files.join(',\n')} } }`
}
export function music(dir: string, where: Where = dir) {
  /** What the Studio itself has saved last, by file name. */
  const saved = new Map<string, string | null>()
  return {
    name: 'fukuro-music',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? musicModule(where) : undefined),
    configureServer(server: DevServer & WatchServer) {
      serveLocally(server, '/__music', LIMIT, (method, name, text) => {
        if (method === 'PUT') saved.set(`${name}.yaml`, text)
        if (method === 'DELETE') saved.set(`${name}.yaml`, null)
        return answer(dir, method, name, text, true, where)
      })
      const own = (path: string) => saved.has(basename(path)) && saved.get(basename(path)) === (existsSync(path) ? readFileSync(path, 'utf8') : null)
      // Changes in code are the business of Vite, but a new scripts.ts has to get into the module.
      for (const folder of dirsOf(where)) watchFolder(server, ID, folder, (path, event) => (path.endsWith('.yaml') ? !own(path) : event !== 'change'))
    },
  }
}
