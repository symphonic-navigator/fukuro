// The page of the levels: looking at one, making one's own, coming back to it, and what the example says.
import { duelUnder, LEVEL_RULES, levelRows, prepare, rivalFor, runSettingsOf, SceneSchema, settingsOfChoice, openStory, type LevelChoice, type LevelRules } from '@fukuro/crpg'
import { settingsUnder } from '@fukuro/story'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Leveling, OWN } from '../src/game/leveling.ts'

const content = loadRules()
const USUAL = openStory(content, { definitions: [] }).content.ownSettings
const TALE = 'difficulty.tale'
const WRITTEN = 'difficulty.as-written'
function open(start: LevelChoice = { level: WRITTEN }, { taken = null, ...said }: Partial<LevelRules> & { taken?: LevelChoice | null } = {}) {
  const rules = { ...LEVEL_RULES, ...said }
  const seen: { said: string[]; done: (LevelChoice | null)[]; changed: number } = { said: [], done: [], changed: 0 }
  const page = new Leveling({ start, choosing: () => ({ content, rules, rows: levelRows(content, USUAL, rules), taken }), changed: () => { seen.changed++ }, say: (text) => { seen.said.push(text) }, done: (choice) => { seen.done.push(choice) } })
  return { page, seen }
}

test('turning anything makes it the player’s own, and putting it back makes it the level again', () => {
  const { page } = open({ level: TALE })
  page.turn('critical-hits', 1)
  expect(page.at).toBe(OWN)
  expect(page.choice.level).toBe(TALE)
  page.undo('critical-hits')
  expect(page.at).toBe(TALE)
  expect(page.own).toBeNull()
})
test('the player’s own stays while they look at others, and is there when they come back', () => {
  const { page } = open()
  page.turn('critical-hits', -1)
  const own = page.choice
  page.look(TALE)
  expect(page.at).toBe(TALE)
  page.look(OWN)
  expect(page.choice).toEqual(own)
  page.undoAll()
  expect(page.at).toBe(WRITTEN)
})
test('without an own level the light changes nothing, and a press says how to get one', () => {
  const { page, seen } = open()
  page.lightOn(OWN)
  expect(seen.said).toEqual([])
  page.look(OWN)
  expect(seen.said).toHaveLength(1)
  expect(page.at).toBe(WRITTEN)
})
test('taking gives the choice back, going back gives nothing', () => {
  const first = open()
  first.page.lightOn(TALE)
  first.page.take()
  expect(first.seen.done).toEqual([{ level: TALE }])
  const second = open()
  second.page.lightOn(TALE)
  second.page.leave()
  expect(second.seen.done).toEqual([null])
})
test('in a running game a level that may not be taken says why', () => {
  const { page, seen } = open({ level: TALE }, { 'change-while-playing': 'easier', taken: { level: TALE } })
  expect(page.current).toBe(true)
  page.look(WRITTEN)
  page.take()
  expect(seen.done).toEqual([])
  expect(seen.said).toHaveLength(1)
})
test('the example is worked out by the rules: four lower for the enemy is 20 % less, and for the hero 20 % more', () => {
  const { state, ids } = prepare(SceneSchema.parse({ name: 'Yard', size: [6, 6], creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 2] }] }), content, { seed: 2 })
  const under = (level: string) => duelUnder(state, content, ids['brana']!, 'creature.ogre', runSettingsOf(settingsUnder(USUAL, settingsOfChoice(content, { level }) ?? {})))
  const [usual, tale] = [under(WRITTEN), under(TALE)]
  expect(usual.hits - tale.hits).toBe(20)
  expect(tale.hit - usual.hit).toBe(20)
  expect(tale.critical).toBeNull()
  expect(usual.hp).toBe(30)
  expect(tale.hp).toBeLessThan(usual.hp)
})
test('the example takes the strongest that suits the party', () => {
  expect(content.has(rivalFor(content, 3)!)).toBe(true)
})
