// Everything a player has to be told about licenses, as one text: what the game says itself, the engine, the rules, and whoever wrote what is packed into it.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ENGINE } from '../studio/game-folder.ts'

const LINE = '='.repeat(72)
const chapter = (title: string, text: string): string => `${LINE}\n${title}\n${LINE}\n\n${text.trim()}\n`
const TERMS = /^(licen[cs]e|copying|notice|ofl)([.-].*)?$/i

export interface Library { name: string; version: string; license: string; text: string }
/** The library a bundled file comes from. Null for files that are no library. */
function folderOf(file: string): string | null {
  const path = file.replace(/^\0/, '').replace(/[?#].*$/, '')
  if (!path.includes('/node_modules/')) return null
  for (let dir = dirname(path); basename(dir) !== 'node_modules' && dir !== dirname(dir); dir = dirname(dir)) {
    const about = join(dir, 'package.json')
    // Some have one more in each folder, which only says how to read the scripts there.
    if (existsSync(about) && JSON.parse(readFileSync(about, 'utf8')).name) return dir
  }
  return null
}
/** What a stylesheet takes from libraries, fonts above all, also through other stylesheets. No script knows of it. */
export function importsOf(css: string): string[] {
  return [...readFileSync(css, 'utf8').matchAll(/@import\s+['"]([^'"]+)['"]/g)].flatMap(([, name]) => {
    if (name!.startsWith('.')) return importsOf(join(dirname(css), name!))
    let home = dirname(css)
    const library = name!.split('/').slice(0, name!.startsWith('@') ? 2 : 1).join('/')
    while (!existsSync(join(home, 'node_modules', library))) {
      if (home === dirname(home)) throw new Error(`${css}: there is no "${library}".`)
      home = dirname(home)
    }
    return [join(home, 'node_modules', library, 'package.json')]
  })
}
export function librariesOf(files: Iterable<string>): Library[] {
  const found = new Map<string, Library>()
  for (const dir of new Set([...files].map(folderOf))) {
    if (!dir) continue
    const { name, version, license } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    if (name.startsWith('@fukuro/')) continue
    const terms = readdirSync(dir).filter((it) => TERMS.test(it)).sort()
    found.set(`${name} ${version}`, { name, version, license: typeof license === 'string' ? license : 'see its text', text: terms.map((it) => readFileSync(join(dir, it), 'utf8').trim()).join('\n\n') })
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'))
}
/** The texts in the folder "licenses" of a game, in the order of their names. */
export function ownTexts(dir: string): { name: string; text: string }[] {
  const folder = join(dir, 'licenses')
  if (!existsSync(folder)) return []
  return readdirSync(folder).filter((it) => it.endsWith('.txt')).sort().map((it) => ({ name: it, text: readFileSync(join(folder, it), 'utf8') }))
}
export function allLicenses(game: { dir: string; name: string }, files: Iterable<string>): string {
  const own = ownTexts(game.dir).map(({ name, text }) => chapter(`${game.name}: ${name.replace(/^\d+-/, '').replace(/\.txt$/, '').replaceAll('-', ' ')}`, text))
  const engine = `This game runs on Fukuro, which is free software under the Mozilla Public License 2.0.\nIts source: https://github.com/symphonic-navigator/fukuro\n\n${readFileSync(join(ENGINE, 'LICENSE'), 'utf8')}`
  const rules = readFileSync(fileURLToPath(new URL('../../packages/rules-data/OGL.txt', import.meta.url)), 'utf8')
  return [...own, chapter('The engine: Fukuro', engine), chapter('The rules: Open Game Content', rules), ...librariesOf(files).map(({ name, version, license, text }) => chapter(`${name} ${version} (${license})`, text || `License: ${license}`))].join('\n\n')
}
