// The party splits up on the road, as a player does it: everybody gets orders of their own.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, SceneSchema, travellers } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Session } from '../src/game/session.ts'
import { Tale, type TaleOptions } from '../src/story/tale.ts'

const content = loadRules()
const { footprint, land } = new Catalog(BASE_ASSETS)
const scene = SceneSchema.parse({
  name: 'Yard', size: [30, 20], creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 5] }, { key: 'pell', hero: hero('rogue', 3), at: [2, 7] }, { key: 'ada', hero: hero('wizard', 3), at: [2, 9] }],
  objects: [{ kind: 'door', key: 'gate', from: [20, 5], to: [20, 6], state: 'locked' }], passages: [{ key: 'out', name: 'Out', at: [26, 5], to: 'field' }],
})
function open() {
  const story = openStory(content, { definitions: [] })
  const { ids, state } = prepare(scene, content, { seed: 2 })
  const screen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids, state } as never)
  const gone: string[][] = []
  let led = ids['brana']!
  const tale: Tale = new Tale({ story, scene, ids, ground: groundOf(scene, footprint, land), content, session, screen: screen as never, leader: () => led, changed() {}, random: () => 0.5, place: 'yard', travel: async () => { gone.push(travellers(tale.game.world, content)); return 'So far and no further' } } as TaleOptions)
  session.subscribe(() => tale.follow())
  void tale.start()
  const pass = async (seconds: number) => { for (let i = 0; i < seconds * 10; i++) { tale.tick(0.1); for (let j = 0; j < 8; j++) await Promise.resolve() } }
  return { tale, ids, gone, pass, pick: (who: string) => { led = ids[who]!; tale.lead(led) }, at: (who: string) => tale.places[ids[who]!]!, go: (x: number, y: number) => void tale.click(tale.hitAt({ x, y, height: 0 } as never)) }
}
test('two heroes are on their way at the same time', async () => {
  const t = open()
  t.tale.split()
  expect(t.tale.isSplit).toBe(true)
  t.go(15, 3)
  await t.pass(0.5)
  t.pick('pell')
  t.go(3, 17)
  await t.pass(20)
  expect([Math.round(t.at('brana').x), Math.round(t.at('pell').y)]).toEqual([15, 17])
  expect(t.at('ada')).toMatchObject({ x: 2.5, y: 9.5 })
})
test('the first one goes on while the stick leads another one', async () => {
  const t = open()
  t.tale.split()
  t.go(15, 3)
  await t.pass(0.5)
  t.pick('pell')
  t.tale.steer([0, 1])
  await t.pass(6)
  t.tale.steer(null)
  await t.pass(15)
  expect(Math.round(t.at('brana').x)).toBe(15)
  expect(t.at('pell').y).toBeGreaterThan(12)
})
test('one sneaks ahead, the others stand where they were, upright', async () => {
  const t = open()
  t.pick('pell')
  t.tale.stay(t.ids['pell']!, true)
  t.tale.sneak()
  expect(t.tale.game.world.sneaking).toEqual([t.ids['pell']])
  t.go(12, 12)
  await t.pass(20)
  expect(Math.round(t.at('pell').x)).toBe(12)
  expect([t.at('brana').x, t.at('ada').x]).toEqual([2.5, 2.5])
})
test('all together again: they come to whoever is selected', async () => {
  const t = open()
  t.tale.split()
  t.pick('ada')
  t.go(20, 15)
  await t.pass(20)
  t.tale.split()
  expect(t.tale.isSplit).toBe(false)
  await t.pass(25)
  for (const who of ['brana', 'pell']) expect(Math.hypot(t.at(who).x - t.at('ada').x, t.at(who).y - t.at('ada').y)).toBeLessThan(4)
})
test('nobody is left behind by accident: whoever leaves alone is asked', async () => {
  const t = open()
  t.tale.split()
  t.go(26.5, 5.5)
  await t.pass(25)
  expect(t.tale.asking?.question).toMatchObject({ text: 'Pell and Iselin would stay behind.', options: [{ text: 'Everybody comes along' }, { text: 'Only Brana goes' }, { text: 'Stay here' }] })
  await t.tale.answer('no')
  expect(t.gone).toEqual([])
  t.go(26.5, 5.5)
  await t.pass(5)
  await t.tale.answer('yes')
  await t.pass(1)
  expect(t.gone).toEqual([[t.ids['brana']]])
  t.go(26.5, 5.5)
  await t.pass(5)
  await t.tale.answer('all')
  await t.pass(1)
  expect(t.gone[1]).toHaveLength(3)
})
test('together nobody is asked, and nothing about walking has changed', async () => {
  const t = open()
  t.go(26.5, 5.5)
  await t.pass(25)
  expect(t.tale.asking).toBeNull()
  expect(t.gone[0]).toHaveLength(3)
})
