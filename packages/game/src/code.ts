// Opens the code of a game: runs it once, adds what is always there, and says what is wrong with it.
import { GLYPHS, isGlyph } from '@fukuro/ui/glyphs'
import { ENGINE_VERSION, PAGE_IDS, WHEEL_IDS, type Part, type CodeOfGame, type Engine, type GameCode } from './contract.ts'
import { LOOKS } from './looks/index.ts'

export type OpenCode = Required<GameCode> & { problems: string[] }
const PARTS = ['assets', 'shows', 'panels', 'looks', 'screens', 'parts', 'lines', 'fights', 'tempos', 'css'] as const
const EMPTY: Required<GameCode> = { assets: [], shows: [], panels: [], looks: [], screens: [], parts: [], lines: [], fights: [], tempos: {}, css: '' }
/** Never throws. Code that cannot run counts as none. */
export function openCode(make: unknown, files: Pick<Engine, 'file' | 'has'> = { file: async (name) => { throw new Error(`there is no file "${name}"`) }, has: () => false }): OpenCode {
  const nothing = (problem?: string): OpenCode => ({ ...EMPTY, looks: LOOKS, problems: problem ? [problem] : [] })
  if (make === undefined || make === null) return nothing()
  if (typeof make !== 'function') return nothing('code/index.ts: it has to export defineCode(…) as its default.')
  let code: GameCode
  try {
    code = (make as CodeOfGame)({ version: ENGINE_VERSION, ...files })
  } catch (error) {
    return nothing(`code/index.ts: ${(error as Error).message}`)
  }
  const problems: string[] = []
  // Something for a newer engine is no reason to refuse the rest.
  for (const key of Object.keys(code)) if (!(PARTS as readonly string[]).includes(key)) problems.push(`code/index.ts: this engine does not know "${key}". It knows: ${PARTS.join(', ')}.`)
  const open: OpenCode = { ...EMPTY, ...code, looks: [...(code.looks ?? []), ...LOOKS], problems }
  const twice = (what: string, names: string[]) => { for (const name of new Set(names.filter((it, i) => names.indexOf(it) !== i))) problems.push(`code: there are two ${what} "${name}".`) }
  twice('assets', open.assets.map((it) => it.id))
  twice('parts', open.parts.map((it) => it.id))
  for (const part of ['shows', 'panels', 'looks', 'screens', 'lines', 'fights'] as const) twice(part, open[part].map((it) => it.name))
  const known = (list: readonly { name: string }[], name: string) => list.some((it) => it.name === name)
  for (const { name, shows = [], look } of open.screens) {
    for (const { show } of shows) if (!known(open.shows, show)) problems.push(`code: the screen "${name}" wants the show "${show}", which is not there.`)
    if (look !== undefined && !known(open.looks, look)) problems.push(`code: the screen "${name}" wants the look "${look}", which is not there.`)
  }
  for (const { id, page } of open.parts as readonly Part[]) {
    const ours = (PAGE_IDS as readonly string[]).includes(id)
    if (!/^[a-z][a-z0-9-]*$/.test(id)) problems.push(`code: the part "${id}" needs a name of small letters, digits and hyphens.`)
    if (!page) { if (!ours) problems.push(`code: the part "${id}" takes the place of no page of ours, so it needs "page" with a name and a symbol. Ours are: ${PAGE_IDS.join(', ')}.`); continue }
    if (!isGlyph(page.glyph)) problems.push(`code: the part "${id}" has the symbol "${page.glyph}", which nobody has drawn. There are: ${Object.keys(GLYPHS).join(', ')}.`)
    if (page.after !== undefined && !(PAGE_IDS as readonly string[]).includes(page.after) && !open.parts.some((it) => it.id as string === page.after)) problems.push(`code: the part "${id}" stands behind "${page.after}", which is no page.`)
    for (const place of page.wheel ?? []) if (!(WHEEL_IDS as readonly string[]).includes(place)) problems.push(`code: the part "${id}" wants the place of "${place}" in the wheel. There are: ${WHEEL_IDS.join(', ')}.`)
  }
  return open
}
