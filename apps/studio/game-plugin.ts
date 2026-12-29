// Tells the Studio which game it has open, as "virtual:game", and names the page after it. "virtual:saves" holds the steps for old saves.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { layersOf, readGameInfo, type GameFolder } from './game-folder.ts'
import { lookNames } from './interface-folder.ts'
import { houseOf, levelRulesIn } from './stories-folder.ts'
import { watchFile, type WatchServer } from './watch.ts'

function textsOf(open: GameFolder): Record<string, string> {
  const { id, name, start, version, saves, interface: skin } = open
  const pace = layersOf(open).flatMap((it) => it.experience ?? [])
  const experience = pace.length > 0 ? Object.assign({}, ...pace) as GameFolder['experience'] : undefined
  const mods = open.mods.map((mod) => ({ id: mod.id, name: mod.name, version: mod.version }))
  return {
    'virtual:game': `export default ${JSON.stringify({ id, name, start, version, experience, settings: houseOf(open), difficulty: levelRulesIn(open), interface: skin, mods })}`,
    'virtual:saves': saves ? `export { saves as default } from ${JSON.stringify(saves)}` : 'export default []',
  }
}
export function game(open: GameFolder) {
  let texts = textsOf(open)
  return {
    name: 'fukuro-game',
    resolveId: (asked: string) => (asked in texts ? `\0${asked}` : undefined),
    load: (asked: string) => (asked.startsWith('\0') ? texts[asked.slice(1)] : undefined),
    transformIndexHtml: (html: string) => html.replace(/<title>.*?<\/title>/, () => `<title>${open.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</title>`),
    configureServer(server: WatchServer) {
      const file = join(open.dir, 'game.yaml')
      // While it has mistakes, the last one that could be read counts.
      watchFile(server, 'virtual:game', file, () => {
        try {
          const info = readGameInfo(readFileSync(file, 'utf8'), lookNames(open.looks))
          texts = textsOf({ ...open, interface: undefined, experience: undefined, start: undefined, settings: undefined, difficulty: undefined, ...info })
          // What the game goes without is part of its content.
          open.layers[0]!.without = info.without
          const content = server.moduleGraph.getModuleById('\0virtual:rules-data')
          if (content) server.moduleGraph.invalidateModule(content)
        } catch { return false }
        return true
      })
    },
  }
}
