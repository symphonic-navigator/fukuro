// Looking back at a fight: what is written down, which deeds are worth it, who holds the records, and how film, page and sign follow each other.
import { begin, prepare, SceneSchema } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog, type Cue } from '@fukuro/render'
import type { GameEvent } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { SettingsSchema } from '@fukuro/story'
import { expect, test, vi } from 'vitest'
import { readsNow } from '../src/game/book.ts'
import { hadBoss, momentsOf, pick, wholeOf } from '../src/game/moments.ts'
import { deedsOf, recordsOf } from '../src/game/records.ts'
import { shownAgain, type Beat, type Fight } from '../src/game/reel.ts'
import { BLOW, GREAT_BLOW, Replay, stagedFor, whenOf, type ReplayStage } from '../src/game/replay.ts'
import { Session } from '../src/game/session.ts'

const attack = (attacker: string, target: string, outcome = 'hit', more = {}) => ({ type: 'attack', attacker, target, outcome, opportunity: false, ...more }) as unknown as GameEvent
const damage = (source: string, target: string, amount: number, critical = false) => ({ type: 'damage', source, target, amount, critical }) as unknown as GameEvent
const fell = (who: string, by: string, type = 'died') => ({ type, who, by }) as unknown as GameEvent
const moved = (who: string, from: [number, number], to: [number, number], kind = 'move') => ({ type: 'moved', who, kind, from: { x: from[0], y: from[1] }, to: { x: to[0], y: to[1] } }) as unknown as GameEvent
const strike = (who: string, target: string, staged?: object): Cue => ({ type: 'strike', who, target, style: 'slash', ...(staged ? { staged } : {}) }) as unknown as Cue
const hurt = (who: string): Cue => ({ type: 'hurt', who }) as unknown as Cue
const beat = (who: string | null, events: GameEvent[], steps: Cue[][] = [], round = 1): Beat => ({ round, who, actors: [], steps, events })
const fight = (beats: readonly Beat[], bosses: string[] = []): Fight => ({ beats, last: ['mira', 'orc', 'rat'].map((id) => ({ id, at: { x: 1, y: 1, height: 0 }, space: 1 })) as unknown as Fight['last'], names: { mira: 'Mira', tom: 'Tom', orc: 'Orc', rat: 'Rat' }, party: ['mira', 'tom'], bosses: new Set(bosses), rounds: 2, whole: true })

const long = () => fight([
  beat('mira', [attack('mira', 'rat'), damage('mira', 'rat', 3)], [[strike('mira', 'rat')], [hurt('rat')]]),
  beat('orc', [attack('orc', 'mira'), damage('orc', 'mira', 7)], [[strike('orc', 'mira')], [hurt('mira')]]),
  beat('tom', [attack('tom', 'orc', 'miss')], [[strike('tom', 'orc')]]),
  beat('mira', [attack('mira', 'orc', 'critical'), damage('mira', 'orc', 20, true)], [[strike('mira', 'orc', { seconds: 9 })], [hurt('orc')]]),
  beat('tom', [attack('tom', 'rat'), damage('tom', 'rat', 2), fell('rat', 'tom', 'dropped'), fell('rat', 'tom')], [[strike('tom', 'rat')], [hurt('rat')]], 2),
  beat('mira', [attack('mira', 'orc'), damage('mira', 'orc', 5), fell('orc', 'mira')], [[strike('mira', 'orc')], [hurt('orc')]], 2),
])

test('a real fight is written down deed by deed, with how everybody stood before it', async () => {
  const content = rulesContent(loadDefinitions())
  const scene = SceneSchema.parse({ name: 'Test', size: [14, 12], creatures: [{ key: 'a', hero: hero('fighter', 5), at: [2, 4], controller: 'ai' }, { key: 'c', monster: 'creature.orc', at: [6, 4] }] })
  const prepared = prepare(scene, content, { seed: 4 })
  const { ids } = prepared
  const begun = begin(scene, prepared, content, new Catalog(BASE_ASSETS).footprint)
  if (!begun.ok) throw new Error(begun.reason)
  const session = new Session(content, { setActors() {}, play: async () => {}, skip() {}, roll: async () => {} } as never, { scene, ids, state: begun.state, events: begun.events } as never)
  const all: GameEvent[] = []
  session.watch = (_command, work) => { const result = work(); if ('events' in (result as object)) all.push(...(result as { events: GameEvent[] }).events); return result }
  await session.start()
  const { winner } = session.real.state.encounter!
  const it = session.reel.fight!
  expect(it).toMatchObject({ whole: true, party: [ids.a], names: { [ids.c!]: 'Orc' } })
  expect(it.beats[0]!.actors.map((a) => a.id).sort()).toEqual([ids.a, ids.c].sort())
  // What the page counts is what has happened.
  const lost = (id: string) => it.beats.flatMap((b) => b.events).reduce((sum, e) => sum + (e.type === 'damage' && e.target === id ? e.amount : 0), 0)
  const deeds = deedsOf(it)
  expect(deeds[ids.a!]!.dealt).toBe(lost(ids.c!))
  expect(deeds[ids.c!]!.dealt).toBe(lost(ids.a!))
  expect(deeds[winner === 'heroes' ? ids.a! : ids.c!]!.felled).toBe(1)
  expect(it.beats.flatMap((b) => b.steps.flat()).some((c) => ['focus', 'moment', 'fate'].includes(c.type))).toBe(false)
  // The next fight begins with an empty reel.
  session.reel.begin()
  expect(session.reel.fight).toBeNull()
})
test('what only the fight itself needs is not shown again', () => {
  expect(shownAgain([[{ type: 'focus' } as Cue], [{ type: 'moment' } as Cue, hurt('orc')]])).toEqual([[hurt('orc')]])
})
test('great blows, the first and the last one make the film, in their order, and everybody is in it', () => {
  const moments = momentsOf(long())
  expect(moments.map((m) => m.title)).toEqual(['Mira strikes first', 'Orc hits Mira', 'Mira: critical hit', 'Tom fells Rat', 'Mira ends it'])
  const best = pick(moments, ['mira', 'tom'], 3)
  expect(best.map((m) => m.beat)).toEqual([...best.map((m) => m.beat)].sort((a, b) => a - b))
  expect(best.map((m) => m.title)).toEqual(expect.arrayContaining(['Mira: critical hit', 'Tom fells Rat']))
  expect(moments[2]).toMatchObject({ great: true, sub: '20 damage', whom: 'orc' })
  // The whole fight has the blow that missed as well.
  expect(wholeOf(long(), moments).map((m) => m.title)[2]).toBe('Tom')
})
test('only the end of a boss is one that comes back by itself', () => {
  const { beats } = long()
  expect([hadBoss(fight(beats)), hadBoss(fight(beats, ['orc']))]).toEqual([false, true])
  expect(hadBoss(fight([beat('orc', [fell('mira', 'orc', 'dropped')])], ['orc']))).toBe(false)
  expect(momentsOf(fight(beats, ['orc'])).at(-1)).toMatchObject({ title: 'Mira brings down Orc', great: true })
})
test('records: who has done most, counted once, and nobody goes away empty-handed', () => {
  const it = long()
  const all = deedsOf(it)
  expect(all.mira).toMatchObject({ dealt: 28, taken: 7, attacks: 3, hits: 3, crits: 1, felled: 1 })
  expect(all.tom).toMatchObject({ dealt: 2, attacks: 2, hits: 1, felled: 1 })
  const records = recordsOf(it)
  expect(records.find((r) => r.kind === 'dealt')).toMatchObject({ who: 'mira', value: '28', beat: 3, note: '3 of 3 attacks hit' })
  expect(records.find((r) => r.kind === 'taken')).toMatchObject({ who: 'mira', value: '7', beat: 1 })
  expect(records.find((r) => r.kind === 'crits')).toMatchObject({ value: '1', note: '20 damage to Orc' })
  expect(records.at(-1)).toMatchObject({ kind: 'unhurt', who: 'tom' })
  // Friends who are hit by mistake are no record.
  expect(deedsOf(fight([beat('tom', [damage('tom', 'mira', 9)])])).tom!.dealt).toBe(0)
})
test('a way counts as the rulebook says: every second diagonal is ten feet', () => {
  expect(deedsOf(fight([beat('mira', [moved('mira', [0, 0], [1, 1]), moved('mira', [1, 1], [2, 2]), moved('mira', [2, 2], [3, 2])])])).mira!.feet).toBe(20)
  expect(deedsOf(fight([beat('orc', [moved('mira', [0, 0], [3, 0], 'pushed')])])).mira!.feet).toBe(0)
})
test('the blow that counts is staged, and nothing for whoever wants it calm', () => {
  const it = long()
  const moments = momentsOf(it)
  const staged = (i: number, calm: boolean) => stagedFor(it.beats[moments[i]!.beat]!, moments[i]!, calm)[0]![0]
  expect(staged(0, false)).toMatchObject({ staged: BLOW })
  expect(staged(2, false)).toMatchObject({ staged: GREAT_BLOW })
  expect([staged(0, true), staged(2, true)].some((c) => 'staged' in c!)).toBe(false)
})
test('the game decides whether, the player how often', () => {
  expect([whenOf('off', 'always'), whenOf('bosses', 'game'), whenOf('bosses', 'never'), whenOf('always', 'asked')]).toEqual(['off', 'bosses', 'off', 'asked'])
  expect(SettingsSchema.parse({ id: 'settings' }).combat.replay).toBe('off')
})

const rest = () => new Promise((done) => setTimeout(done))
function table() {
  const back = vi.fn()
  const played: Cue[][][] = []
  const closed: boolean[] = []
  const stage = {
    speed: 1, follow: 'always', criticals: true, setActors: vi.fn(), halt: vi.fn(), where: () => ({ x: 1, y: 1, height: 0 }), sideFor: () => 0, focus: vi.fn(),
    play: vi.fn(async (steps: Cue[][]) => { played.push(steps) }),
    camera: { push: () => back, put: vi.fn(), setLimits: vi.fn(), loose: false, report: () => ({ at: [0, 0], rotation: 0, tilt: 50, zoom: 20 }) },
  }
  const replay = new Replay({ stage: () => stage as unknown as ReplayStage, calm: () => false, changed() {}, closed: (take) => { closed.push(take) } })
  const run = async (seconds: number) => { for (let t = 0; t < seconds; t += 0.1) { replay.tick(0.1); await rest() } }
  return { replay, stage, back, played, closed, run }
}
test('after a boss: the words, the film, the page, and everything goes back to the game', async () => {
  const { replay, stage, back, played, closed, run } = table()
  expect(replay.keep(fight(long().beats, ['orc']), 'bosses')).toBe(true)
  replay.tick(1, true)
  expect([replay.holds, replay.open]).toEqual([true, false])
  await run(8)
  expect(played).toHaveLength(4)
  expect(replay.now).toEqual({ at: 'page' })
  expect(readsNow({ tale: null, desk: {}, session: {}, making: null, choosingNow: null, recap: replay } as never)).toBe('looking back at a fight')
  replay.close(true)
  expect([closed, replay.holds, back.mock.calls.length, stage.follow]).toEqual([[true], false, 1, 'always'])
})
test('one press skips the film, and no moment of it comes after that', async () => {
  const { replay, played, run } = table()
  replay.keep(long(), 'always')
  await run(0.5)
  expect(replay.now?.at).toBe('film')
  replay.page()
  const before = played.length
  await run(5)
  expect([replay.now?.at, played.length]).toEqual(['page', before])
  // Every record plays its deed, and leads back to whom it is about.
  replay.watch('dealt')
  await run(3)
  expect([played.length, replay.now?.at, replay.hero]).toEqual([before + 1, 'page', 'mira'])
})
test('after a small fight only a sign on the road, which goes by itself, can be put away, and is not needed twice', async () => {
  const { replay, run } = table()
  const offer = () => { expect(replay.keep(long(), 'bosses')).toBe(false); expect(replay.offered).toBe(false); replay.walksOn(0.1); expect([replay.offered, replay.open]).toEqual([true, false]) }
  offer()
  for (let i = 0; i < 13; i++) replay.walksOn(1)
  expect([replay.offered, replay.fight]).toEqual([false, null])
  offer()
  // Nobody takes it away from under the mouse.
  replay.rest(true)
  for (let i = 0; i < 30; i++) replay.walksOn(1)
  expect(replay.offered).toBe(true)
  replay.decline()
  expect(replay.fight).toBeNull()
  offer()
  replay.page()
  await run(0.5)
  replay.close()
  expect(replay.offered).toBe(false)
  replay.walksOn(0.1)
  expect(replay.fight).toBeNull()
})
test('a fight in which nobody was hurt is nothing to look back at', () => {
  const { replay } = table()
  expect([replay.keep(fight([beat('tom', [attack('tom', 'orc', 'miss')])]), 'always'), replay.fight]).toEqual([false, null])
})
