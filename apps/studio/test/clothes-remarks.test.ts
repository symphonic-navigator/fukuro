// Remarks about what somebody puts on or takes off: the story hears of it once the page is closed, and only of what is different then.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import type { Content } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { expect, it } from 'vitest'
import { parseAllDocuments } from 'yaml'
import { Session } from '../src/game/session.ts'
import { Tale, type TaleScreen } from '../src/story/tale.ts'

const REMARKS = `
id: character.smith
summary: Comes along, and does not trust helmets.
name: Smith
---
id: reaction.smith-without-armor
summary: The smith has taken off their armor.
when: { happened: takes-off, with: { who: character.smith, item: item.chain-shirt } }
effects: [{ say: bark.cold }]
---
id: bark.cold
summary: Without armor.
voice: character.smith
lines: [{ id: cold, text: It is cold without it. }]
---
id: reaction.smith-in-plate
summary: The smith has put on heavy armor.
when: { happened: puts-on, with: { who: character.smith, item: item.full-plate } }
effects: [{ say: bark.plate }]
---
id: bark.plate
summary: In plate.
voice: character.smith
lines: [{ id: plate, text: I feel like an oven. }]
`
const content: Content = rulesContent(loadDefinitions())
const story = openStory(content, { definitions: parseAllDocuments(REMARKS).map((d) => ({ data: d.toJS() })) })
const scene = SceneSchema.parse({
  name: 'Yard', story: 'yard', size: [12, 12],
  creatures: [{ key: 'one', hero: hero('fighter', 3), at: [2, 5] }, { key: 'smith', character: 'character.smith', hero: { ...hero('fighter', 3), equipment: [{ item: 'item.chain-shirt' }] }, at: [4, 5] }],
})
const { footprint } = new Catalog(BASE_ASSETS)
async function open() {
  const prepared = prepare(scene, content, { seed: 5 })
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: prepared.state } as never)
  const page = { open: true }
  const said: string[] = []
  const tale = new Tale({ story, scene, ids: prepared.ids, ground: groundOf(scene, footprint), content, session, screen, leader: () => null, changed: () => {}, random: () => 0.5, reading: () => page.open, bark: (lines) => { said.push(...lines.map((l) => l.text)) } })
  session.subscribe(() => tale.follow())
  await tale.start()
  expect(tale.change([{ do: 'join', with: { character: 'character.smith' } }])).toBeNull()
  const smith = prepared.ids['smith']!
  const shirt = Object.values(session.snapshot.state.items).find((i) => i.base === 'item.chain-shirt' && i.where.at === 'worn' && i.where.creature === smith)!.id
  const wait = async () => { for (let i = 0; i < 10; i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() } }
  return { tale, page, said, wait, off: () => tale.dress({ type: 'stow', actor: smith, item: shirt }), on: () => tale.dress({ type: 'equip', actor: smith, item: shirt, slot: 'armor' }) }
}

it('nobody says anything while the page is open, and one word when it is closed', async () => {
  const { page, said, wait, off } = await open()
  expect(off()).toBeNull()
  await wait()
  expect(said).toEqual([])
  page.open = false
  await wait()
  expect(said).toEqual(['It is cold without it.'])
  await wait()
  expect(said).toHaveLength(1)
})
it('taking it off and putting it on again is nothing', async () => {
  const { page, said, wait, off, on } = await open()
  expect([off(), on()]).toEqual([null, null])
  page.open = false
  await wait()
  expect(said).toEqual([])
})
it('a change that is taken back is nothing either', async () => {
  const { tale, page, said, wait, off } = await open()
  const { game: before } = tale.game.world
  off()
  tale.restore(before)
  page.open = false
  await wait()
  expect(said).toEqual([])
})
it('the story hears who it was and what', async () => {
  const { tale, page, wait, off, on } = await open()
  off()
  page.open = false
  await wait()
  on()
  await wait()
  const heard = tale.game.story.log.filter((e) => e.type === 'puts-on' || e.type === 'takes-off').map((e) => [e.type, e['who'], e['item']])
  expect(heard).toEqual([['takes-off', 'character.smith', 'item.chain-shirt'], ['puts-on', 'character.smith', 'item.chain-shirt']])
})
