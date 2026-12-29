// The window before a roll in a conversation, and the one after it went wrong.
import { readFileSync } from 'node:fs'
import { groundOf, openStory, prepare, type Throw } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { withGameSettings } from '@fukuro/story'
import { loadFolder } from '@fukuro/story/node'
import { expect, it } from 'vitest'
import { Session } from '../src/game/session.ts'
import { rollOf, talkOf } from '../src/gui/talk.ts'
import { readScene } from '../src/scene-file.ts'
import { itemsOfStories, Library } from '../src/story/library.ts'
import { Tale, type TaleScreen } from '../src/story/tale.ts'

const definitions = loadDefinitions()
const REROLLS = { name: 'Hero points', most: 3, begin: 1, 'each-level': 1, shared: true }
/** In front of the cellar door of the demo, with a party of level 3. */
async function atDoor(settings: Record<string, unknown> = { 'help-with-rolls': true, rerolls: REROLLS }) {
  const folders = { tavern: { definitions: withGameSettings(loadFolder(new URL('../../../stories/tavern', import.meta.url).pathname), settings) } }
  const content = rulesContent(definitions, itemsOfStories(folders, definitions))
  const read = readScene(readFileSync(new URL('../../../scenes/dry-cellar-tavern.yaml', import.meta.url), 'utf8'), content)
  if (!read.ok) throw new Error(read.problem)
  const { scene } = read
  const { ids, state } = prepare(scene, content, { seed: 5 })
  const throws: Throw[] = []
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async (it) => { throws.push(...it) }, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, { ...screen, roll: undefined } as never, { scene: { ...scene, creatures: [] }, ids, state } as never)
  const { footprint, land } = new Catalog(BASE_ASSETS)
  const tale = new Tale({ story: new Library(folders, content).find(scene.story!) ?? openStory(content, { definitions: [] }), scene, ids, ground: groundOf(scene, footprint, land), content, session, screen, leader: () => 'pell', changed: () => {}, random: () => 0.5 })
  session.subscribe(() => tale.follow())
  await tale.start()
  let done = false
  void tale.click(tale.hitAt(tale.spotMiddle(scene.spots.find((s) => s.key === 'cellar-door')!))).then(() => { done = true })
  for (let i = 0; i < 2000 && !done; i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() }
  const option = (name: string) => tale.talk!.view.options.find((o) => o.id.startsWith(name))!
  const page = () => talkOf({ tale } as never)
  const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve() }
  return { tale, throws, option, page, settle, row: (name: string) => rollOf(tale)!.helps.find((h) => h.name === name)! }
}
type Door = Awaited<ReturnType<typeof atDoor>>
const slots = ({ tale }: Door) => tale.now.world.game.creatures['dagna']!.spellbooks['class.cleric']!.prepared.filter((p) => p.spell === 'action.bulls-strength' && !p.used).length

it('without the switch of the game the die falls at once', async () => {
  const door = await atDoor({})
  expect(door.page().data.answers.map((a) => a.best).every((b) => b === null)).toBe(true)
  await door.tale.choose(door.option('kick-door'))
  expect([door.tale.trial, door.throws.length]).toEqual([null, 1])
})
it('shows what helps, switches it, and goes back as if nothing had been', async () => {
  const door = await atDoor()
  const { tale, page } = door
  const [before, said] = [JSON.stringify(tale.now), tale.lines.length]
  const answer = page().data.answers.find((a) => a.id.startsWith('kick-door'))!
  await tale.choose(door.option('kick-door'))
  const roll = page().data.roll!
  expect(roll).toMatchObject({ goal: 18, failed: null, chance: answer.chance, points: { name: 'Hero points', left: 3, most: 3 }, quick: 'best' })
  // Bull's Strength is +4, which is +2 on the roll: two sides of the die.
  expect(door.row("Bull's Strength")).toMatchObject({ by: 'Dagna', gain: '+2', price: 'Level 2 spell', cost: 'rest', left: 1, on: false, worth: '+10%' })
  page().orders.help(door.row("Bull's Strength").id)
  const helped = page().data.roll!
  expect(parseInt(helped.chance!)).toBe(parseInt(roll.chance!) + 10)
  expect([helped.quick, helped.chance, door.row("Bull's Strength").on]).toEqual(['none', answer.best, true])
  page().orders.helpBest()
  expect(page().data.roll!.quick).toBe('best')
  page().orders.back()
  expect([tale.trial, tale.talk !== null, JSON.stringify(tale.now), tale.lines.length, door.throws]).toEqual([null, true, before, said, []])
})
it('what is free counts by itself, and only for what it is meant for', async () => {
  const door = await atDoor()
  const parts = (name: string) => door.tale.coatsOf(door.option(name), 'pell')!.map((c) => c.label)
  // Guidance is for skills. Kicking down a door is no skill, only strength.
  expect([parts('pick').includes('Guidance'), parts('kick-door').includes('Guidance')]).toEqual([true, false])
})
it('the die falls with the help, which is paid then', async () => {
  const door = await atDoor()
  const { tale, page, settle } = door
  tale.arrange(20)
  await tale.choose(door.option('kick-door'))
  page().orders.helpBest()
  const bonus = Number(page().data.roll!.bonus!.replace('−', '-'))
  expect(slots(door)).toBe(1)
  page().orders.throw()
  await settle()
  expect(door.throws).toMatchObject([{ natural: 20, bonus, good: true }])
  expect(slots(door)).toBe(0)
  expect(tale.lines.find((l) => l.kind === 'roll')!.text).toContain("With Bull's Strength.")
})
it('somebody else can roll, and the window asks for them', async () => {
  const door = await atDoor()
  const { tale, page } = door
  await tale.choose(door.option('kick-door'))
  const other = page().data.roll!.rollers.find((r) => !r.chosen)!
  page().orders.hand(page().data.roll!.answer, other.id)
  expect(page().data.roll!).toMatchObject({ chance: other.chance, roller: { name: other.name } })
})
it('after a failure it asks once more, and what helped still helps', async () => {
  const door = await atDoor()
  const { tale, page, settle } = door
  tale.arrange(1)
  await tale.choose(door.option('kick-door'))
  page().orders.helpBest()
  page().orders.throw()
  await settle()
  expect(page().data.roll).toMatchObject({ failed: { word: 'Failure', sum: expect.stringMatching(/^1 \+ \d+ = \d+ against 18$/) }, rollers: [], points: { left: 3 } })
  expect(door.row("Bull's Strength")).toMatchObject({ on: true, spent: true })
  page().orders.help(door.row("Bull's Strength").id)
  expect(door.row("Bull's Strength").on).toBe(true)
  // The next die can be chosen as well.
  expect([tale.arrangedIn.arranged, tale.arrange(20)]).toEqual([undefined, null])
  page().orders.throw()
  await settle()
  expect(door.throws.map((t) => t.natural)).toEqual([1, 20])
  expect([tale.trial, tale.now.world.points, slots(door)]).toEqual([null, expect.objectContaining({}), 0])
  expect(tale.now.story.log.filter((e) => e.type === 'check')).toMatchObject([{ success: true, rolls: [1, 20] }])
})
it('a failure can stand, and the die does not fall again for it', async () => {
  const door = await atDoor()
  const { tale, page, settle } = door
  tale.arrange(1)
  await tale.choose(door.option('kick-door'))
  page().orders.throw()
  await settle()
  await tale.leave()
  expect([door.throws.length, tale.trial, tale.lines.filter((l) => l.kind === 'roll').length]).toEqual([1, null, 1])
  expect(tale.now.story.log.filter((e) => e.type === 'check')).toMatchObject([{ success: false }])
  expect([tale.mayUnroll, tale.unroll(), door.option('kick-door')?.state]).toEqual([true, null, 'open'])
})
