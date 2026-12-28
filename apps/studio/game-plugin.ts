// Tells the Studio which game it has open, as "virtual:game", and names the page after it. "virtual:saves" holds the steps for old saves.
import type { GameFolder } from './game-folder.ts'

export function game({ id, name, start, version, saves, experience, settings, interface: skin }: GameFolder) {
  const texts: Record<string, string> = {
    'virtual:game': `export default ${JSON.stringify({ id, name, start, version, experience, settings, interface: skin })}`,
    'virtual:saves': saves ? `export { saves as default } from ${JSON.stringify(saves)}` : 'export default []',
  }
  return {
    name: 'fukuro-game',
    resolveId: (asked: string) => (asked in texts ? `\0${asked}` : undefined),
    load: (asked: string) => (asked.startsWith('\0') ? texts[asked.slice(1)] : undefined),
    transformIndexHtml: (html: string) => html.replace(/<title>.*?<\/title>/, () => `<title>${name.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</title>`),
  }
}
