// Notes and letters: what the party picks up of them is read in the library, and never lies in the bag.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { BAG, itemsIn, NOTES, type Content } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { beforeEach, expect, it } from 'vitest'
import { parseAllDocuments } from 'yaml'
import { Session } from '../src/game/session.ts'
import { itemsOfStories } from '../src/story/library.ts'
import { Tale, type SavedTale, type TaleScreen } from '../src/story/tale.ts'

const TOWN = `
id: item.letter
summary: "Burn this after reading."
name: Letter
note: true
weight: 1
---
id: item.diary
summary: "Day one. It rains."
name: Diary
note: true
---
id: state.letter-known
summary: The party has the letter.
owner: world
kind: flag
---
id: reaction.letter-found
summary: Somebody has picked up the letter.
when: { held: item.letter }
effects: [{ set: state.letter-known, to: true }]
---
id: settings
acts: { prologue: Prologue, storm: The Storm }
---
id: character.clerk
summary: Wants the letter.
name: Clerk
dialogue: dialogue.clerk
---
id: dialogue.clerk
summary: Takes the letter, and gives a diary.
voice: character.clerk
start: [{ to: hello }]
nodes:
  - id: hello
    text: The letter?
    options:
      - { id: give, text: Here., when: { held: item.letter }, effects: [{ take: item.letter }, { do: begin-act, with: { act: storm } }, { give: item.diary }], to: thanks }
      - { id: bye, text: No., leave: true }
  - { id: thanks, text: Good., to: end }
`
const definitions = loadDefinitions()
const folder = { definitions: parseAllDocuments(TOWN).map((d) => ({ data: d.toJS() })) }
const content: Content = rulesContent(definitions, itemsOfStories({ town: folder }, definitions))
const story = openStory(content, folder)
const scene = SceneSchema.parse({
  name: 'Office', story: 'town', size: [12, 12], creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 5] }, { key: 'clerk', character: 'character.clerk', hero: hero('fighter', 1), side: 'bystanders', at: [8, 2] }],
  objects: [{ kind: 'chest', key: 'desk', name: 'Desk', at: [4, 5], items: [{ item: 'item.letter' }, { item: 'item.dagger' }] }],
})
const { footprint } = new Catalog(BASE_ASSETS)
function open(saved?: SavedTale) {
  const prepared = prepare(scene, content, { seed: 5 })
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: prepared.state } as never)
  const tale = new Tale({ story, scene, ids: prepared.ids, ground: groundOf(scene, footprint), content, session, screen, leader: () => null, changed: () => {}, random: () => 0.5, saved })
  session.subscribe(() => tale.follow())
  return { tale, session, ids: prepared.ids }
}
type Game = ReturnType<typeof open>
async function while_(tale: Tale, work: Promise<unknown>) {
  let done = false
  void work.then(() => { done = true })
  for (let i = 0; i < 2000 && !done; i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() }
  expect(done).toBe(true)
}
const inside = ({ tale, session }: Game, container: string) => [tale.game.world.game, session.snapshot.state].map((game) => itemsIn(game, container).map((it) => it.base).filter((base) => base !== 'item.dagger' || container !== BAG))
const told = ({ tale }: Game) => tale.news.filter((n) => n.kind === 'item').map((n) => [n.title, n.text])
let game: Game
/** The desk is empty, and the window over it closed. */
beforeEach(async () => {
  game = open()
  const { tale } = game
  await tale.start()
  await while_(tale, tale.click(tale.hitAt({ x: 4, y: 5, height: 0 })))
  tale.goods!.takeAll()
  if (tale.goods) tale.goods.close()
  for (let i = 0; i < 40; i++) await Promise.resolve()
})

it('a letter from a chest is in the library, and not in the bag', () => {
  expect(inside(game, NOTES)).toEqual([['item.letter'], ['item.letter']])
  expect(inside(game, BAG).flat()).not.toContain('item.letter')
  expect(told(game)).toEqual([['New in the library', 'Letter']])
  expect(game.tale.notes).toEqual([{ item: 'item.letter', name: 'Letter', text: 'Burn this after reading.', place: 'Office', day: 1, act: null, read: false, held: true }])
})
it('the story still knows that the party has it', () => {
  expect(game.tale.game.story.values['world']?.['state.letter-known']).toBe(true)
})
it('is marked until somebody has read it, also in a save', () => {
  const again = () => open(game.tale.save())
  expect([game.tale.unread, again().tale.unread]).toEqual([1, 1])
  game.tale.readNote('item.letter')
  expect([game.tale.unread, again().tale.unread]).toEqual([0, 0])
  expect(again().tale.notes).toMatchObject([{ place: 'Office', day: 1 }])
})
it('the story hears once that somebody has read it, and only when the page is closed', async () => {
  const { tale } = game
  const heard = () => tale.game.story.log.filter((e) => e.type === 'has-read').map((e) => e['item'])
  tale.readNote('item.letter')
  expect(heard()).toEqual([])
  await while_(tale, new Promise((done) => { tale.tick(0.1); done(null) }))
  tale.readNote('item.letter')
  tale.tick(0.1)
  expect(heard()).toEqual(['item.letter'])
})
it('what a conversation takes stays in the library, and what it gives is told once', async () => {
  const { tale, ids } = game
  await while_(tale, tale.click(tale.hitAt(tale.middleOf(ids['clerk']!)!)))
  await tale.choose(tale.talk!.view.options[0]!)
  while (tale.talk) await tale.choose(tale.talk.view.options[0]!)
  expect(told(game)).toEqual([['New in the library', 'Letter, Diary'], ['Given away', 'Letter']])
  // The newest one comes first.
  expect(game.tale.notes.map((it) => [it.name, it.held])).toEqual([['Diary', true], ['Letter', false]])
  // Each stands under the act it was found in, also in a save.
  for (const it of [tale, open(tale.save()).tale]) expect(it.library.map((act) => [act.name, act.notes.map((n) => n.name)])).toEqual([['The Storm', ['Diary']], ['Prologue', ['Letter']]])
})
it('in an older save a note lies in the bag, and moves over without a word', () => {
  const saved = game.tale.save()
  const text = JSON.parse(saved.story) as { world: { notes?: unknown } }
  delete text.world.notes
  const old = open({ ...saved, story: JSON.stringify(text).replaceAll(`"container":"${NOTES}"`, `"container":"${BAG}"`) })
  expect(inside(old, NOTES)[0]).toEqual(['item.letter'])
  expect(old.tale.notes).toMatchObject([{ item: 'item.letter', place: null, day: null, read: false }])
  expect(told(old)).toEqual([])
})
