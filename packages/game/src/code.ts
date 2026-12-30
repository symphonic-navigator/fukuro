// Opens the code of a game: runs it once, adds what is always there, and says what is wrong with it.
import { declarationFaults } from '@fukuro/crpg'
import { GLYPHS, isGlyph } from '@fukuro/ui/glyphs'
import { ENGINE_VERSION, PAGE_IDS, SCREEN_IDS, WHEEL_IDS, WINDOW_IDS, type Part, type CodeOfGame, type Engine, type GameCode } from './contract.ts'
import { HINT_MOMENTS } from './hints.ts'
import { LOOKS } from './looks/index.ts'
import { PASSING_STORM } from './passing-storm.ts'

export type OpenCode = Required<GameCode> & { problems: string[] }
const PARTS = ['assets', 'shows', 'panels', 'looks', 'grounds', 'screens', 'parts', 'lines', 'fights', 'hints', 'tempos', 'css'] as const
const EMPTY: Required<GameCode> = { assets: [], shows: [], panels: [], looks: [], grounds: [], screens: [], parts: [], lines: [], fights: [], hints: [], tempos: {}, css: '' }
/** Something of ours that a part can take the place of. */
const isOurs = (id: string) => [...PAGE_IDS, ...WINDOW_IDS].some((it) => it === id)
/** Never throws. Code that cannot run counts as none. `below`: the code this one lies on, and the mod this one belongs to, if it is one. The upper one wins at the same name. */
export function openCode(make: unknown, files: Pick<Engine, 'file' | 'has'> = { file: async (name) => { throw new Error(`there is no file "${name}"`) }, has: () => false }, below?: { code: OpenCode; mod: string | null }): OpenCode {
  const under: OpenCode = below?.code ?? { ...EMPTY, looks: LOOKS, shows: [PASSING_STORM], problems: [] }
  const nothing = (problem?: string): OpenCode => ({ ...under, problems: [...under.problems, ...(problem ? [problem] : [])] })
  if (make === undefined || make === null) return nothing()
  if (typeof make !== 'function') return nothing('code/index.ts: it has to export defineCode(…) as its default.')
  let code: GameCode
  try {
    code = (make as CodeOfGame)({ version: ENGINE_VERSION, ...files })
  } catch (error) {
    return nothing(`code/index.ts: ${(error as Error).message}`)
  }
  const problems: string[] = [...under.problems]
  // Something for a newer engine is no reason to refuse the rest.
  for (const key of Object.keys(code)) if (!(PARTS as readonly string[]).includes(key)) problems.push(`code/index.ts: this engine does not know "${key}". It knows: ${PARTS.join(', ')}.`)
  const own: Required<GameCode> = { ...EMPTY, ...code }
  const twice = (what: string, names: string[]) => { for (const name of new Set(names.filter((it, i) => names.indexOf(it) !== i))) problems.push(`code: there are two ${what} "${name}".`) }
  const nameOf = (it: { id: string } | { name: string }): string => ('id' in it ? it.id : it.name)
  const mod = below?.mod ?? null
  /** Own things first, then those from below that are not covered. */
  const over = <T extends { id: string } | { name: string }>(what: string, mine: readonly T[], theirs: readonly T[]): T[] => {
    twice(what, mine.map(nameOf))
    if (mod !== null) for (const name of mine.map(nameOf)) if (!theirs.some((it) => nameOf(it) === name) && !(what === 'parts' && isOurs(name)) && !name.startsWith(`${mod}-`)) problems.push(`code: "${name}" in ${what}: something new of a mod carries its name: "${mod}-${name}".`)
    return [...mine, ...theirs.filter((it) => !mine.some((o) => nameOf(o) === nameOf(it)))]
  }
  /** A part remembers the one it covers. That one shows if this one breaks. */
  const parts = (own.parts as readonly Part[]).map((part) => { const covered = (under.parts as readonly Part[]).find((it) => it.id === part.id); return covered ? { ...(covered.page ? { page: covered.page } : {}), ...part, below: covered } : part })
  const open: OpenCode = {
    assets: over('assets', own.assets, under.assets), shows: over('shows', own.shows, under.shows), panels: over('panels', own.panels, under.panels), looks: over('looks', own.looks, under.looks), grounds: over('grounds', own.grounds, under.grounds), screens: over('screens', own.screens, under.screens),
    parts: over('parts', parts, under.parts as readonly Part[]) as OpenCode['parts'], lines: over('lines', own.lines, under.lines), fights: over('fights', own.fights, under.fights), hints: over('hints', own.hints, under.hints),
    tempos: { ...under.tempos, ...own.tempos }, css: [under.css, own.css].filter(Boolean).join('\n'), problems,
  }
  for (const [what, list] of [['show', own.shows], ['line', own.lines], ['fight script', own.fights]] as const) for (const { name, params } of list) problems.push(...declarationFaults(`code: the ${what} "${name}"`, params ?? {}))
  const known = (list: readonly { name: string }[], name: string) => list.some((it) => it.name === name)
  for (const { name, shows = [], look } of own.screens) {
    for (const { show } of shows) if (!known(open.shows, show)) problems.push(`code: the screen "${name}" wants the show "${show}", which is not there.`)
    if (look !== undefined && !known(open.looks, look)) problems.push(`code: the screen "${name}" wants the look "${look}", which is not there.`)
  }
  for (const { id, at } of own.hints) if (!Object.hasOwn(HINT_MOMENTS, at)) problems.push(`code: the hint "${id}" comes at "${at}", which nobody knows. There are: ${Object.keys(HINT_MOMENTS).join(', ')}.`)
  for (const { id, page } of parts) {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) problems.push(`code: the part "${id}" needs a name of small letters, digits and hyphens.`)
    if ((WINDOW_IDS as readonly string[]).includes(id)) { if (page) problems.push(`code: the part "${id}" is no page of the book, so it cannot have "page".`); continue }
    if (!page) { if (!isOurs(id)) problems.push(`code: the part "${id}" takes the place of no page of ours, so it needs "page" with a name and a symbol. Ours are: ${[...PAGE_IDS, ...WINDOW_IDS].join(', ')}.`); continue }
    if (!isGlyph(page.glyph)) problems.push(`code: the part "${id}" has the symbol "${page.glyph}", which nobody has drawn. There are: ${Object.keys(GLYPHS).join(', ')}.`)
    if (page.after !== undefined && !(PAGE_IDS as readonly string[]).includes(page.after) && !open.parts.some((it) => it.id as string === page.after)) problems.push(`code: the part "${id}" stands behind "${page.after}", which is no page.`)
    if (page.screen !== undefined && !(SCREEN_IDS as readonly string[]).includes(page.screen)) problems.push(`code: the part "${id}" wants to stand on the screen "${page.screen}". There are: ${SCREEN_IDS.join(', ')}.`)
    for (const place of page.wheel ?? []) if (!(WHEEL_IDS as readonly string[]).includes(place)) problems.push(`code: the part "${id}" wants the place of "${place}" in the wheel. There are: ${WHEEL_IDS.join(', ')}.`)
  }
  return open
}
