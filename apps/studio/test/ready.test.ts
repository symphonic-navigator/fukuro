// Getting the party ready in a story: the card, the clock, taking it back, and the morning.
import { groundOf, openStory, prepare, SceneSchema, type Scene } from '@fukuro/crpg'
import { change, rest, type GameState } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { withGameSettings } from '@fukuro/story'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog, type Cue } from '@fukuro/render'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { Session } from '../src/game/session.ts'
import { preparationsOf, readyOf } from '../src/gui/preparing.ts'
import { Tale } from '../src/story/tale.ts'

const content = loadRules()
const { footprint, land } = new Catalog(BASE_ASSETS)
const scene: Scene = SceneSchema.parse({ name: 'T', size: [12, 12], creatures: ['fighter', 'rogue', 'cleric', 'wizard'].map((kind, i) => ({ key: kind, hero: hero(kind, 5), at: [2 + i, 2] })) })
async function road(settings: Record<string, unknown> = { open: true }, at: Scene = scene) {
  const scene = at
  const { state, ids } = prepare(scene, content, { seed: 3 })
  const seen = { cues: [] as Cue[] }
  const screen = { setActors() {}, async play(steps: Cue[][]) { seen.cues.push(...steps.flat()) }, async roll() {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen, { scene, ids, state: change(state, content, (w) => rest(w, Object.values(ids))).state } as never)
  const story = openStory(content, { definitions: withGameSettings([], { preparations: { 'begins-with': 'suggestion', ...settings } } as never) })
  const tale: Tale = new Tale({ story, scene, ids, ground: groundOf(scene, footprint, land), content, session, screen, leader: () => ids['fighter']!, changed: () => {}, random: () => 0.5 })
  const desk = new Desk(new Commander(session))
  desk.road = tale
  await tale.start()
  const on = (): number => Object.values(tale.game.world.game.instances).filter((it) => it.ends.length > 0).length
  const studio = { desk, session, tale } as never
  return { tale, desk, ids, on, seen, studio, state: (): GameState => tale.game.world.game }
}

test('a game that does not have it knows nothing of it', async () => {
  const { tale, desk } = await road({})
  tale.ready.show(true)
  expect([desk.preparing.isThere, tale.ready.open, tale.roaming]).toEqual([false, false, true])
})
test('a party that has nothing to prepare is not told about it', async () => {
  const { tale, desk } = await road({ open: true }, SceneSchema.parse({ name: 'T', size: [12, 12], creatures: [{ key: 'fighter', hero: hero('fighter', 1), at: [2, 2] }] }))
  tale.ready.show(true)
  expect([tale.ready.may, desk.preparing.isThere, tale.ready.open]).toEqual([true, false, false])
})
test('the card stops the time, one press does it, and the next one finds nothing to do', async () => {
  const { tale, desk, on, seen, state } = await road()
  desk.preparing.open()
  expect([tale.ready.open, tale.roaming, desk.preparing.pick]).toEqual([true, false, 'day'])
  const clock = state().clock
  await tale.ready.prepare('fight')
  expect([tale.ready.open, tale.roaming]).toEqual([false, true])
  expect(on()).toBeGreaterThan(3)
  expect(state().clock).toBeGreaterThan(clock)
  expect(seen.cues.some((c) => c.type === 'cast')).toBe(true)
  expect(tale.said).toMatch(/^\d+ spells in \d+ (round|minute)s?\. /)
  const before = state()
  await tale.ready.prepare('fight')
  expect(state()).toBe(before)
  expect(tale.said).toMatch(/already|no spells left/)
})
test('it can be taken back while nobody has moved, also after some time, and not after a step', async () => {
  const { tale, desk, ids, state } = await road()
  const before = state()
  await tale.ready.prepare('day')
  for (let i = 0; i < 80; i++) tale.tick(0.1)
  expect(tale.ready.canTakeBack).toBe(true)
  tale.ready.takeBack()
  expect([state().creatures, state().instances, tale.ready.canTakeBack]).toEqual([before.creatures, before.instances, false])
  await tale.ready.prepare('day')
  tale.steer([1, 0])
  for (let i = 0; i < 20; i++) tale.tick(0.1)
  tale.steer(null)
  expect(tale.ready.canTakeBack).toBe(false)
  expect([ids['fighter'], desk.preparing.canUndo]).toEqual([ids['fighter'], false])
})
test('after a night the day is prepared by itself, if game and player want it', async () => {
  for (const [settings, nights, does] of [[{ open: true }, true, true], [{ open: true }, false, false], [{ open: true, 'after-a-night': false }, true, false]] as const) {
    const { tale, on } = await road(settings)
    tale.ready.keep({ nights })
    tale.showCompany(true)
    tale.rest()
    expect(tale.night).not.toBeNull()
    await tale.wake()
    expect(on() > 0).toBe(does)
    if (does) expect(tale.said).toMatch(/^Good morning\. /)
  }
})
test('every change of the plan can be undone, and it is saved with the story', async () => {
  const { tale, desk, ids } = await road()
  const { preparing } = desk
  const first = tale.ready.plan
  const [id] = Object.keys(first)
  const who = first[id!]!.on[0]!
  preparing.toggle(id!, who)
  expect(tale.ready.plan[id!]!.on).not.toContain(who)
  expect(tale.save().story).toContain(id!)
  preparing.turnPart(id!, 1)
  preparing.undo()
  preparing.undo()
  expect([tale.ready.plan, tale.ready.kept.plan, preparing.canUndo]).toEqual([first, null, false])
  preparing.suggest()
  expect(preparing.said!.text).toBe('This is the suggestion already.')
  expect(ids['cleric']).toBeDefined()
})
test('the plan begins with what the game says, and the rest is made by the player or suggested on request', async () => {
  const none = await road({ open: true, 'begins-with': [] })
  expect(none.tale.ready.plan).toEqual({})
  expect(preparationsOf(none.studio).data.suggested).toBe(false)
  const { tale, desk, ids, studio } = await road({ open: true, 'begins-with': ['action.mage-armor'] })
  const { preparing } = desk
  const first = { 'action.mage-armor': { on: [ids['wizard']], by: null, when: null } }
  expect(tale.ready.plan).toEqual(first)
  preparing.suggest()
  expect(Object.keys(tale.ready.plan).length).toBeGreaterThan(3)
  expect(preparationsOf(studio).data.suggested).toBe(true)
  preparing.suggest()
  expect(preparing.said!.text).toBe('This is the suggestion already.')
  preparing.undo()
  expect([tale.ready.plan, tale.ready.kept.plan]).toEqual([first, null])
})
test('the pages get names, numbers and sentences: what is left, whom it helps, and what comes of it', async () => {
  const { tale, desk, ids, studio } = await road()
  const wizard = ids['wizard']!
  desk.choose(`action.mage-armor ${wizard}`)
  const { data } = preparationsOf(studio)
  expect(data.parts.map((it) => it.name)).toEqual(['For the day', 'Before a fight', 'For the worst'])
  const row = data.parts[0]!.rows.find((it) => it.id === 'action.mage-armor')!
  expect(row).toMatchObject({ name: 'Mage Armor', aim: 'one', supply: { who: wizard, level: 1, kind: 'prepared' } })
  // +4 for whoever wears none, and nothing on top of plate.
  expect(data.about).toMatchObject({ who: wizard, effect: 'armor class +4', good: true })
  desk.choose(`action.mage-armor ${ids['fighter']}`)
  expect(preparationsOf(studio).data.about).toMatchObject({ good: false, effect: expect.stringMatching(/^in vain/) })
  desk.choose(null)
  const card = readyOf(studio).data
  expect(card.parts[0]).toMatchObject({ id: 'day', words: 'Not cast yet', whole: false, counted: '1 spell', takes: '1 round' })
  const mine = card.people.find((it) => it.id === wizard)!
  expect(mine.to - mine.from).toBe(4)
  await tale.ready.prepare('day')
  // One hour a level.
  expect(readyOf(studio).data.parts[0]).toMatchObject({ words: 'In place, 5 hours left', whole: true, casts: 0 })
})
