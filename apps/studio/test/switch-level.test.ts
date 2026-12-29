// The player takes another level in the middle of a game: while walking, and in a fight.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, readChoice, runSettingsOf, SceneSchema, settingsOfChoice, type LevelChoice } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { look } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { readSave, Session } from '../src/game/session.ts'
import { Tale } from '../src/story/tale.ts'

const content = loadRules()
const { footprint, land } = new Catalog(BASE_ASSETS)
const at = (y: number, begins: 'walking' | 'fight') => SceneSchema.parse({ name: 'Yard', size: [14, 10], begins, creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 5] }, { key: 'orc', monster: 'creature.orc', at: [12, y] }] })
const level = (name: string): LevelChoice => ({ level: `difficulty.${name}` })

function open(begins: 'walking' | 'fight') {
  const scene = at(5, begins)
  const story = openStory(content, { definitions: [] })
  const { ids, state } = prepare(scene, content, { seed: 2 })
  const screen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} } as never
  const session = new Session(content, screen, { scene, ids, state })
  const tale: Tale = new Tale({ story, scene, ids, ground: groundOf(scene, footprint, land), content, session, screen, leader: () => ids['brana'] ?? null, changed() {}, random: () => 0.5 })
  session.subscribe(() => tale.follow())
  const take = (choice: LevelChoice) => {
    story.content.setLevel(settingsOfChoice(content, choice))
    tale.settle(runSettingsOf(story.content.settings))
  }
  const attack = (state = session.real.state) => look(state, content, (w) => w.stat(ids['orc']!, 'attack').total)
  return { tale, session, story, ids, take, attack }
}

test('while walking it counts at once, and can be taken back', async () => {
  const { tale, take, attack } = open('walking')
  await tale.start()
  const before = attack()
  take(level('tale'))
  expect(attack()).toBe(before - 4)
  expect(tale.game.world.game.dice.kind).toBe('karmic')
  take(level('as-written'))
  expect(attack()).toBe(before)
  expect(tale.game.world.game.odds).toBeUndefined()
})
test('in a fight it waits for the end of a blow, and says who can die', async () => {
  const { tale, session, take, attack } = open('fight')
  void tale.start()
  for (let i = 0; i < 400 && (!tale.fighting || session.real.busy); i++) await new Promise((done) => setTimeout(done, 5))
  expect(tale.fighting).toBe(true)
  const before = attack()
  expect(session.real.state.encounter!.partyCanDie).toBe(true)
  take(level('gentle'))
  expect(attack()).toBe(before - 2)
  expect(session.real.state.encounter!.partyCanDie).toBe(false)
  take(level('merciless'))
  expect([attack(), session.real.state.encounter!.partyCanDie]).toEqual([before, true])
})
test('a save knows its level, and what the player has changed about it', async () => {
  const { tale, session } = open('walking')
  await tale.start()
  const mine: LevelChoice = { level: 'difficulty.gentle', own: { night: 'rulebook' } }
  const read = readSave(session.save(undefined, { difficulty: mine, tale: tale.save() }), content)
  if (!read.ok) throw new Error(read.problems.join())
  expect(readChoice(read.difficulty, content)).toEqual(mine)
})
