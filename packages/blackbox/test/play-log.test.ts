import { expect, test, vi } from 'vitest'
import { artifactKeeper, PlayLog, unpackedText, type Keeper } from '../src/index.ts'
import { readSheets, tellLog } from '../src/read-log.ts'

const START = Date.parse('2026-01-31T18:00:00Z')
function setup(keep?: Keeper) {
  const kept = new Map<string, Record<string, unknown>>()
  let now = 0
  const log = new PlayLog({ id: 'page-1abc', now: () => now, date: () => new Date(START + now), about: () => ({ scene: 'The Mill', nothing: undefined }), keep: keep ?? (async (table, id, sheet) => { kept.set(`${table}/${id}`, structuredClone(sheet)); return true }) })
  return { log, kept, wait: (ms: number) => { now += ms }, texts: () => [...kept].map(([id, data]) => JSON.stringify({ id, data })) }
}
test('what happens can be read afterwards, with the time of day', async () => {
  const { log, kept, wait, texts } = setup()
  log.note('order', 'attack')
  wait(1500)
  log.note('die', 'Ada: 14', { sums: ['Attack: 14 +3 Strength'] })
  await log.flush()
  expect([...kept.keys()]).toEqual(['playlogs/20260131T180000-ge1abc-001'])
  expect([log.state, log.kept?.toISOString()]).toEqual(['on', '2026-01-31T18:00:01.500Z'])
  expect(tellLog(readSheets([`{"count":1}\n<untrusted>\n${texts().join('\n')}\n</untrusted>`]).logs)).toBe('# Visit 20260131T180000-ge1abc\n- scene: The Mill\n\n18:00:00.0 order    attack\n18:00:01.5 die      Ada: 14\n                    sums: Attack: 14 +3 Strength')
  expect(tellLog(readSheets(texts()).logs, { since: '2026-01-31T18:00:01' })).not.toContain('attack')
  expect(tellLog(readSheets(texts()).logs, { only: ['order'] })).not.toContain('Ada')
})
test('it writes every five seconds at most, and only if there is something new', async () => {
  const keep = vi.fn<Keeper>(async () => true)
  const { log, wait } = setup(keep)
  log.tick()
  expect(keep).not.toHaveBeenCalled()
  log.note('a', '1')
  log.tick()
  await log.flush()
  log.note('a', '2')
  wait(4000)
  log.tick()
  await Promise.resolve()
  expect(keep).toHaveBeenCalledTimes(1)
  wait(1000)
  log.tick()
  await log.flush()
  expect(keep).toHaveBeenCalledTimes(2)
  expect(keep.mock.calls[1]![2]).toMatchObject({ part: 1, lines: [{ text: '1' }, { text: '2' }] })
})
test('a long visit fills several sheets, and none is too large for the database', async () => {
  const { log, kept } = setup()
  for (let i = 0; i < 300; i++) log.note('log', 'x'.repeat(5000))
  await log.flush()
  const sizes = [...kept.values()].map((it) => JSON.stringify(it).length)
  expect(sizes.length).toBeGreaterThan(3)
  expect(Math.max(...sizes)).toBeLessThan(100_000)
  expect([...kept.values()].reduce((sum, it) => sum + (it.lines as unknown[]).length, 0)).toBe(300)
})
test('a saved game comes back as it was, also in several pieces', async () => {
  const { log, kept, texts } = setup()
  const text = JSON.stringify(Array.from({ length: 60_000 }, (_, i) => Math.imul(i, 0x9e3779b1) ^ (i << 7)))
  log.game(text, 'a fight begins')
  log.game('{"small":"ä"}', 'an error')
  await log.flush()
  const { games } = readSheets(texts())
  expect(games.map((it) => [it.why, it.whole])).toEqual([['a fight begins', true], ['an error', true]])
  expect([...kept.keys()].filter((id) => id.includes('g001')).length).toBeGreaterThan(1)
  expect(await Promise.all(games.map((it) => unpackedText(it.packed)))).toEqual([text, '{"small":"ä"}'])
  expect(readSheets(texts().filter((it) => !it.includes('g001-2'))).games[0]!.whole).toBe(false)
  for (const it of kept.values()) expect(JSON.stringify(it).length).toBeLessThan(256 * 1024)
})
test('where nobody keeps it, nothing is gathered', async () => {
  const keep = vi.fn<Keeper>(async () => false)
  const { log } = setup(keep)
  log.note('a', '1')
  await log.flush()
  log.note('a', '2')
  log.game('{}', 'x')
  await log.flush()
  expect(log.state).toBe('off')
  expect(keep).toHaveBeenCalledTimes(1)
})
test('what could not be kept is tried again, slower each time, and given up in the end', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  let broken = true
  const kept: unknown[] = []
  const { log } = setup(async (_table, _id, sheet) => { if (broken) throw new Error('not now'); kept.push(sheet); return true })
  log.note('a', '1')
  await log.flush()
  log.note('a', '2')
  broken = false
  await log.flush()
  expect(kept).toMatchObject([{ lines: [{ text: '1' }, { text: '2' }] }])
  broken = true
  log.note('a', '3')
  for (let i = 0; i < 5; i++) await log.flush()
  expect(log.state).toBe('stuck')
})
test('the database of an artifact gets the sheets, and loses those of long ago', async () => {
  const docs = new Map<string, Record<string, unknown>>([['playlogs/old', { at: '2025-12-01T00:00:00.000Z' }], ['playlogs/new', { at: '2026-01-30T00:00:00.000Z' }]])
  const db = { collection: (table: string) => ({
    doc: (id: string) => ({ set: async (data: Record<string, unknown>) => { docs.set(`${table}/${id}`, data) }, delete: async () => { docs.delete(`${table}/${id}`) } }),
    where: (_field: string, _op: string, value: unknown) => ({ limit: () => ({ get: async () => ({ docs: [...docs].filter(([id, it]) => id.startsWith(`${table}/`) && String(it.at) < String(value)).map(([id]) => ({ id: id.split('/')[1]! })) }) }) }),
  }) }
  const keep = artifactKeeper({ use: async () => db }, () => new Date(START))
  expect(await keep('playlogs', 'a', { at: '2026-01-31', x: undefined, n: 1 })).toBe(true)
  await vi.waitFor(() => expect([...docs.keys()]).toEqual(['playlogs/new', 'playlogs/a']))
  expect(docs.get('playlogs/a')).toEqual({ at: '2026-01-31', n: 1 })
  expect(await artifactKeeper(undefined)('playlogs', 'a', {})).toBe(false)
  expect(await artifactKeeper({ use: async () => null })('playlogs', 'a', {})).toBe(false)
})
