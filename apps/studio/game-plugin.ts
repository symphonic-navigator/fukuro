// Tells the Studio which game it has open, as "virtual:game", and names the page after it.
import type { GameFolder } from './game-folder.ts'

export function game({ id, name, start }: GameFolder) {
  return {
    name: 'fukuro-game',
    resolveId: (asked: string) => (asked === 'virtual:game' ? '\0virtual:game' : undefined),
    load: (asked: string) => (asked === '\0virtual:game' ? `export default ${JSON.stringify({ id, name, start })}` : undefined),
    transformIndexHtml: (html: string) => html.replace(/<title>.*?<\/title>/, () => `<title>${name.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</title>`),
  }
}
