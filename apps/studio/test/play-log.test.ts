// The play log follows a fight: orders, dice, turns, how it ends, and what comes after it.
import { begin, prepare, SceneSchema } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { PlayLog, Recorder, unpackedText, type LogEntry } from '@fukuro/blackbox'
import { Catalog } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answer, execute, type AnyCommand } from '@fukuro/rules'
import { readSave, Session } from '../src/game/session.ts'
import { followPlay, type Watched } from '../src/play-log.ts'

const content = rulesContent(loadDefinitions())
const catalog = new Catalog(BASE_ASSETS)
const scene = SceneSchema.parse({ name: 'Test', size: [14, 12], creatures: [{ key: 'a', hero: hero('fighter', 5), at: [2, 4], controller: 'ai' }, { key: 'c', monster: 'creature.orc', at: [6, 4] }] })
beforeEach(() => { vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} }); vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('removeEventListener', () => {}) })
afterEach(() => { vi.unstubAllGlobals() })

function setup() {
  const prepared = prepare(scene, content, { seed: 4 })
  const begun = begin(scene, prepared, content, catalog.footprint)
  if (!begun.ok) throw new Error(begun.reason)
  const listeners = new Set<() => void>()
  const changed = () => { for (const listener of listeners) listener() }
  const recorder = new Recorder({ store: { get: () => null, set() {}, drop() {}, keys: () => [] }, id: 'x', now: () => 0, date: () => new Date(0) })
  const table = { mode: 'play' as const, paused: false, notice: null as Watched['notice'], bark: null as Watched['bark'], soundOutput: null as Watched['soundOutput'], session: null as Session | null, tale: null, tray: { lanes: [] as Watched['tray']['lanes'] }, backstage: { combat: { banner: null as Watched['backstage']['combat']['banner'] } }, stage: null, drawnWith: 'low', recorder, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }, saveText: () => table.session?.save() ?? null }
  let die = 0
  const session = new Session(content, { setActors() {}, play: async () => {}, skip() {}, roll: async (...lanes) => { table.tray.lanes = lanes.map((throws) => throws.map((it) => ({ ...it, id: ++die, seconds: 0, lies: true }))); changed() } }, { scene, ids: prepared.ids, state: begun.state, events: begun.events })
  session.watch = (command, work) => { if (command.type !== 'think') recorder.crumb('short', JSON.stringify(command)); return work() }
  const lines: LogEntry[] = []
  const games: string[] = []
  const packed: string[] = []
  const log = new PlayLog({ id: 'x', now: () => 0, date: () => new Date(0), keep: async (table_, _id, sheet) => { if (table_ === 'playgames') { games.push(String(sheet.why)); packed.push(String(sheet.packed)) } else lines.splice(0, Infinity, ...(sheet.lines as LogEntry[])); return true } })
  const end = followPlay(table, log, content)
  return { table, session, changed, log, lines, games, packed, end, recorder, open: () => { table.session = session; session.subscribe(changed); changed() } }
}
test('a whole fight can be read afterwards, and what falls after its end', async () => {
  const { table, session, changed, log, lines, games, end, open } = setup()
  open()
  await session.start()
  const winner = session.real.state.encounter!.winner
  expect(winner).not.toBeNull()
  table.tray.lanes = [[{ ...table.tray.lanes[0]![0]!, id: 9999, what: 'Late roll' }]]
  changed()
  changed()
  await log.flush()
  end()
  const of = (kind: string) => lines.filter((it) => it.kind === kind)
  expect(of('fight').map((it) => it.text)).toEqual(['A fight begins', expect.stringContaining(`Winner: ${winner}`)])
  expect(games).toEqual(['a fight begins'])
  expect(of('order').some((it) => it.text.includes('"type":"attack"') || it.text.includes('"type":"charge"') || it.text.includes('full-attack'))).toBe(true)
  expect(of('turn')[0]).toMatchObject({ text: expect.stringMatching(/^Round 1: /), standing: [expect.stringMatching(/\d+\/\d+ at \d+,\d+/), expect.any(String)] })
  // Everything in the combat log is here, once.
  expect(of('log').map((it) => it.text)).toEqual(session.real.log.map((it) => it.text))
  // The roll after the end stands after it.
  expect(lines.at(-1)).toMatchObject({ kind: 'die', text: expect.stringContaining('Late roll') })
  expect(lines.findIndex((it) => it.text.startsWith('The fight is over'))).toBeLessThan(lines.length - 1)
})
test('gaps in the sound are noted when they happen', async () => {
  vi.useFakeTimers()
  try {
    const { table, log, lines, end } = setup()
    table.soundOutput = { gaps: 0, seconds: 0, behind: 0.04 }
    vi.advanceTimersByTime(3000)
    table.soundOutput = { gaps: 2, seconds: 0.05, behind: 0.04 }
    vi.advanceTimersByTime(3000)
    await log.flush()
    end()
    expect(lines.filter((it) => it.kind === 'sound').map((it) => it.text)).toEqual(['2 gaps in the sound, 50 ms together: the machine was too late'])
  } finally { vi.useRealTimers() }
})
test('it says that time stands still, and that somebody wanted to walk nevertheless', async () => {
  const { table, session, changed, log, lines, end } = setup()
  const tale = { fighting: false, talk: null, asking: null, showing: false, lines: [], goods: null, map: null, company: null, night: null, inRounds: false, halts: 0 }
  Object.assign(table, { tale, session })
  changed()
  tale.inRounds = true
  changed()
  tale.halts = 1
  changed()
  changed()
  tale.inRounds = false
  table.paused = true
  changed()
  await log.flush()
  end()
  expect(lines.filter((it) => it.kind === 'now' || it.kind === 'note').map((it) => it.text)).toEqual(['nothing', 'walking', 'walking, round by round', 'Nobody gets any further in this round', 'walking, paused'])
})
test('the saved game and the orders after it play the same fight again', async () => {
  const { session, log, lines, packed, open } = setup()
  open()
  await session.start()
  await log.flush()
  const saved = readSave(await unpackedText(packed[0]!), content)
  if (!saved.ok) throw new Error(saved.problems.join())
  let { state } = saved
  for (const { text } of lines.filter((it) => it.kind === 'order')) {
    const order = JSON.parse(text) as { type: string }
    const result = order.type.startsWith('answer ') ? answer(state, order.type.slice(7), content) : execute(state, order as AnyCommand, content)
    if (result.status !== 'rejected') state = result.state
  }
  expect(state).toEqual(session.real.state)
})
test('an error brings its place and the game as it was, and nobody else loses it', async () => {
  const { table, log, lines, games, open, recorder, changed } = setup()
  open()
  table.notice = { text: 'Saved.', bad: false }
  table.backstage.combat.banner = { id: 1, title: 'Victory', sub: 'After 2 rounds' }
  changed()
  recorder.run('draw', () => { throw new Error('no paint') })
  await log.flush()
  expect(lines.find((it) => it.kind === 'error')).toMatchObject({ text: 'error in "draw": no paint', stack: expect.stringContaining('no paint') })
  expect(games).toEqual(['a fight begins', 'no paint'])
  expect(lines.filter((it) => it.kind === 'notice' || it.kind === 'banner').map((it) => it.text)).toEqual(['Saved.', 'Victory. After 2 rounds'])
})
test('a fault in what is watched never reaches the game', async () => {
  const { table, log, lines, changed } = setup()
  Object.defineProperty(table, 'tray', { get() { throw new Error('gone') } })
  expect(changed).not.toThrow()
  changed()
  await log.flush()
  expect(lines.filter((it) => it.kind === 'trouble')).toHaveLength(1)
})
test('what the page tells the console stands in the log as well, until nobody listens any more', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { log, lines, end } = setup()
  console.warn('The graphics chip refused')
  end()
  console.warn('Too late')
  await log.flush()
  expect(lines.filter((it) => it.kind === 'console').map((it) => it.text)).toEqual(['warn: The graphics chip refused'])
  warn.mockRestore()
})
