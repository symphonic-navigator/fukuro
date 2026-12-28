// Whether a worker helps or not, everybody thinks the same and walks the same way.
import { begin, groundOf, prepare, SceneSchema, statesOf, storyWorld, tableOf } from '@fukuro/crpg'
import { defineScript } from '@fukuro/game/scripts'
import { makingUp, ponder } from '@fukuro/mind'
import { rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { hero } from '@fukuro/rules-data'
import { findWay, rememberWay, WALKER, type Location, type Way } from '@fukuro/world'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog } from '@fukuro/render'
import { readFileSync } from 'node:fs'
import { MessageChannel } from 'node:worker_threads'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { helper, serve, type Helper, type Line } from '../src/game/helper.ts'
import { brainOf, tasks, waysOf } from '../src/game/minds.ts'
import { contentOf, scriptsOf, type GameRules } from '../src/game/rules.ts'
import { itemsOfStories, Library } from '../src/story/library.ts'
import { readScene } from '../src/scene-file.ts'
import { Session } from '../src/game/session.ts'

const rules = { definitions: loadDefinitions(), items: { name: 'none', definitions: [] } }
const content = rulesContent(rules.definitions)
const open: (() => void)[] = []
afterEach(() => { for (const close of open.splice(0)) close() })
/** Two ends of a real line: everything that goes over it is copied, as between threads. */
function worker(asked: string[] = []): Line {
  const { port1, port2 } = new MessageChannel()
  open.push(() => port1.close())
  serve(port2 as unknown as Line, Object.fromEntries(Object.entries(tasks()).map(([name, task]) => [name, (data: any) => { asked.push(name); return (task as (data: any) => unknown)(data) }])))
  return port1 as unknown as Line
}
const there = async (it: Helper) => { while (it.state === 'starting') await new Promise((go) => setTimeout(go, 5)); return it }
const quiet = { setActors() {}, async play() {}, skip() {} }
const scene = SceneSchema.parse({
  name: 'Brawl', size: [24, 16], creatures: [
    ...['fighter', 'rogue', 'cleric', 'wizard'].map((kind, i) => ({ key: kind, hero: hero(kind, 3), at: [4, 3 + i * 3], controller: 'ai' })),
    ...['orc', 'orc', 'goblin', 'imp', 'wolf'].map((kind, i) => ({ key: `m${i}`, monster: `creature.${kind}`, at: [16, 2 + i * 3] })),
  ],
})
/** The whole fight, as the Studio plays it. */
async function fight(help: Helper) {
  const prepared = prepare(scene, content, { seed: 5 })
  const { ids } = prepared
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none' as const, x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const session = new Session(content, quiet, { scene, ids, state: begun.state, brain: brainOf(help, content) })
  await session.start()
  const { state: end, log } = session.real
  return { end, log: log.map((l) => l.text), minds: session.minds }
}
const nobody = () => helper(() => { throw new Error('no workers here') }, null)

test('a fight goes the same way with a worker and without, to the last die', { timeout: 60_000 }, async () => {
  const asked: string[] = []
  const with_ = await fight(await there(helper(() => worker(asked), rules)))
  expect(asked.filter((task) => task === 'muse').length).toBeGreaterThan(20)
  const without = await fight(nobody())
  expect(with_.end.encounter!.winner).not.toBeNull()
  expect(with_).toEqual(without)
})
test('a script of the game asks the story in the worker too, and of its log only what is new goes over', async () => {
  const stories = { tale: { definitions: [{ data: { id: 'state.alarm', summary: 'The alarm.', owner: 'world' } }, { data: { id: 'item.whistle', name: 'Whistle', summary: 'A whistle.' } }] } }
  const definitions = [...rules.definitions, { data: { id: 'feature.alert', name: 'Alert', kind: 'feat', on: { 'attacks.assembling': { handler: 'by-the-story' } } }, source: 'alert.yaml' }]
  const seen: [string, number][] = []
  const scriptsFor = (where: string) => scriptsOf([{ layer: 'Mine', scripts: [defineScript({ name: 'by-the-story', at: 'attacks.assembling', doc: '', run({ game }) { if (game.test({ state: 'state.alarm' })) seen.push([where, game.happened('gained').length]) } })] }])
  const mine: GameRules = { definitions, items: itemsOfStories(stories, definitions) }
  const own = contentOf(mine, scriptsFor('here'))
  const story = new Library(stories, own).find('tale')!

  const prepared = prepare({ ...scene, creatures: scene.creatures.map((c) => (c.key === 'fighter' && c.hero ? { ...c, at: [15, 2], hero: { ...c.hero, feats: [...(c.hero.feats ?? []), 'feature.alert'] } } : c)) }, own, { seed: 5 })
  const begun = begin(scene, prepared, own, () => ({ blocks: 'none' as const, x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const sent: number[] = []
  const line = (): Line => {
    const { port1, port2 } = new MessageChannel()
    open.push(() => port1.close())
    const { muse, ...rest } = tasks(scriptsFor('worker'), stories)
    serve(port2 as unknown as Line, { ...rest, muse: (data) => { sent.push(data.around.story.log.length); return muse(data) } })
    return port1 as unknown as Line
  }
  const brain = brainOf(await there(helper(line, mine)), own)
  let game = story.start(storyWorld(begun.state, { ids: prepared.ids }), { seed: 1 }).game
  const table = tableOf(scene, prepared.ids, own)
  const think = () => ponder(makingUp(game.world.game, table, (id) => id === prepared.ids['fighter']), brain)
  for (const _ of [1, 2, 3]) { game = story.report(game, { world: game.world, events: [], effects: [{ set: 'state.alarm', to: true }, { give: 'item.whistle', count: 1 }] }).game; await think() }
  expect(sent).toEqual([1, 1, 1])
  expect(new Set(seen.filter(([where]) => where === 'worker').map(([, n]) => n))).toEqual(new Set([1, 2, 3]))
})
test('a long way comes back from the worker as it would be found here, and the ground goes over once', async () => {
  const asked: string[] = []
  const it = await there(helper(() => worker(asked), rules))
  const read = readScene(readFileSync(new URL('../../../scenes/old-watchtower.yaml', import.meta.url), 'utf8'), content)
  if (!read.ok) throw new Error(read.problem)
  const catalog = new Catalog(BASE_ASSETS)
  const ground = groundOf(read.scene, catalog.footprint, catalog.land)
  const now = { objects: statesOf(read.scene) }
  const at = (x: number, y: number) => ({ x, y, layer: 0 })
  const WAYS: [Location, Location][] = [[at(2.5, 2.5), at(20.5, 14.5)], [at(3.5, 14.5), at(19.5, 3.5)]]
  const ways = waysOf(it)
  for (const [from, to] of WAYS) {
    const query = { from, to, now, walker: WALKER }
    expect(findWay(ground, from, to, now, WALKER)).not.toBeNull()
    expect(await ways(ground, query)).toEqual(findWay(ground, from, to, now, WALKER))
  }
  expect(asked).toEqual(['open', 'ground', 'way', 'way'])
  // What is remembered counts for exactly this question.
  const other: Way = { points: [], cost: 77 }
  rememberWay(ground, { from: WAYS[0]![0], to: WAYS[0]![1], now, walker: WALKER }, other)
  expect(findWay(ground, ...WAYS[0]!, now)).toBe(other)
  expect(findWay(ground, ...WAYS[1]!, now)!.cost).toBeLessThan(77)
})
describe('a worker that lets one down', () => {
  const line = (reply: (it: Line, message: { ask: number; task: string }) => void): Line => {
    const it: Line = { onmessage: null, onerror: null, terminate: vi.fn(), postMessage: (message) => queueMicrotask(() => reply(it, message as never)) }
    return it
  }
  const opens = (then: (it: Line, message: { ask: number }) => void) => line((it, m) => (m.task === 'open' ? it.onmessage!({ data: { ask: m.ask, answer: null } }) : then(it, m)))
  test.each([
    ['stays silent', () => opens(() => {}), 'no answer for 20 ms'],
    ['breaks', () => opens((it) => it.onerror!({ message: 'out of memory' })), 'out of memory'],
    ['stumbles', () => opens((it, { ask }) => it.onmessage!({ data: { ask, problem: 'TypeError: x' } })), 'TypeError: x'],
    ['cannot be sent anything', () => { const it = opens(() => {}); const post = it.postMessage; it.postMessage = (m) => { if ((m as { task: string }).task !== 'open') throw new Error('DataCloneError'); post(m) }; return it }, 'Error: DataCloneError'],
  ])('%s', async (_, call, why) => {
    const gone: string[] = []
    const it = await there(helper(call, null, { patience: 20, gone: (reason) => gone.push(reason) }))
    expect(it.state).toBe('there')
    expect(await Promise.all([it.ask('muse', 1, () => 'here 1'), it.ask('muse', 2, () => 'here 2')])).toEqual(['here 1', 'here 2'])
    expect([it.state, gone]).toEqual(['gone', [why]])
    // From then on nobody asks it again.
    expect(await it.ask('muse', 3, () => 'here 3')).toBe('here 3')
    await expect(it.ask('muse', 4, () => { throw new Error('mine') })).rejects.toThrow('mine')
  })
  test('is not waited for while it still starts', async () => {
    const it = helper(() => line(() => {}), null)
    expect(await it.ask('muse', 1, () => 'here')).toBe('here')
    expect(it.state).toBe('starting')
  })
})
