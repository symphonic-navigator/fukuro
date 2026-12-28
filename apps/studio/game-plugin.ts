// Tells the Studio which game it has open, as "virtual:game", and names the page after it. "virtual:saves" holds the steps for old saves.
import { layersOf, type GameFolder } from './game-folder.ts'
import { houseOf } from './stories-folder.ts'

export function game(open: GameFolder) {
  const { id, name, start, version, saves, interface: skin } = open
  const pace = layersOf(open).flatMap((it) => it.experience ?? [])
  const experience = pace.length > 0 ? Object.assign({}, ...pace) as GameFolder['experience'] : undefined
  const mods = open.mods.map((mod) => ({ id: mod.id, name: mod.name, version: mod.version }))
  const texts: Record<string, string> = {
    'virtual:game': `export default ${JSON.stringify({ id, name, start, version, experience, settings: houseOf(open), interface: skin, mods })}`,
    'virtual:saves': saves ? `export { saves as default } from ${JSON.stringify(saves)}` : 'export default []',
  }
  return {
    name: 'fukuro-game',
    resolveId: (asked: string) => (asked in texts ? `\0${asked}` : undefined),
    load: (asked: string) => (asked.startsWith('\0') ? texts[asked.slice(1)] : undefined),
    transformIndexHtml: (html: string) => html.replace(/<title>.*?<\/title>/, () => `<title>${name.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</title>`),
  }
}
