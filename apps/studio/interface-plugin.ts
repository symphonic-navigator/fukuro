// Serves the folder "interface" as "virtual:interface": looks, symbols, pictures of items, lines and the layout.
import { interfaceIn } from './interface-folder.ts'
import { dirsOf, type Where } from './layers.ts'
import { watchFolder, type WatchServer } from './watch.ts'

const ID = 'virtual:interface'
const load = (file: string): string => `() => import(${JSON.stringify(`${file}?inline`)}).then((it) => it.default)`
const object = (entries: [string, string][]): string => `{ ${entries.map(([key, value]) => `${JSON.stringify(key)}: ${value}`).join(',\n')} }`
const loads = (files: Record<string, string>): string => object(Object.entries(files).map(([name, file]) => [name, load(file)]))
/** The program text of the module. */
export function interfaceModule(where: Where): string {
  const { looks, symbols, items, lines, layout, problems } = interfaceIn(where)
  const own = Object.entries(looks).map(([id, { fonts, frames, symbols: signs, items: things, ...about }]): [string, string] => [id, `{ ...${JSON.stringify(about)}, fonts: ${object(Object.entries(fonts).map(([use, font]) => [use, 'file' in font ? load(font.file) : JSON.stringify(font.family)]))}, frames: ${loads(frames)}, symbols: ${loads(signs)}, items: ${loads(things)} }`])
  /** Of an SVG only the shape counts. */
  const shapes = [symbols, ...Object.values(looks).map((it) => it.symbols)].map((it) => Object.keys(it).filter((name) => it[name]!.endsWith('.svg')))
  const [every, ...each] = shapes
  return `export default { looks: ${object(own)}, symbols: ${loads(symbols)}, items: ${loads(items)}, tinted: ${JSON.stringify({ every, looks: Object.fromEntries(Object.keys(looks).map((id, i) => [id, each[i]])) })}, lines: ${JSON.stringify(lines)}, layout: ${JSON.stringify(layout)}, problems: ${JSON.stringify(problems)} }`
}
export function looks(where: Where) {
  return {
    name: 'fukuro-interface',
    resolveId: (id: string) => (id === ID ? `\0${ID}` : undefined),
    load: (id: string) => (id === `\0${ID}` ? interfaceModule(where) : undefined),
    configureServer(server: WatchServer) { for (const dir of dirsOf(where)) watchFolder(server, ID, dir, () => true) },
  }
}
