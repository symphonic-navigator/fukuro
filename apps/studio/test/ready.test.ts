// Getting the party ready in a story: the card, the clock, taking it back, and the morning.
import { groundOf, kit, openStory, prepare, SceneSchema, type Scene } from '@fukuro/crpg'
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
import { folded } from '../src/gui/screen.ts'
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
  expect(data.parts.map((it) => it.name)).toEqual(['All the time', 'For the day', 'Before a fight', 'For the worst'])
  const row = data.parts[1]!.rows.find((it) => it.id === 'action.mage-armor')!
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

/** The hero takes a skill from the bar and means somebody, or everybody at once. */
async function use(tale: Tale, who: string, name: string, on: string | null) {
  expect(tale.begin(who, kit(tale.game.world.game, content, who).find((it) => it.name === name)!)).toBeNull()
  if (on === null) tale.confirm()
  else await tale.click(tale.hitAt(tale.middleOf(on)!))
  for (let i = 0; i < 20; i++) { tale.tick(0.1); await Promise.resolve() }
}
/** Nothing is switched on in the beginning. */
const CALM = { 'begins-with': [] }
const blessed = (tale: Tale, feature: string) => Object.values(tale.game.world.game.instances).filter((it) => it.feature === `feature.${feature}`).map((it) => it.bearer.id).sort()

test('a little blessing used on somebody stays on, and used once more it is off', async () => {
  const { tale, desk, ids } = await road(CALM)
  const [cleric, rogue, fighter] = [ids['cleric']!, ids['rogue']!, ids['fighter']!]
  // The game has no card, but there is something for the page.
  expect([desk.preparing.isThere, desk.preparing.hasPage]).toEqual([false, true])
  await use(tale, cleric, 'Guidance', rogue)
  expect(tale.ready.plan['action.guidance']!.on).toEqual([rogue])
  expect(tale.said).toMatch(/^Guidance for .+: on, all the time\.$/)
  expect(blessed(tale, 'guidance')).toEqual([rogue])
  // It is in the save.
  expect(JSON.parse(JSON.stringify(tale.save())).story).toContain('action.guidance')
  await use(tale, cleric, 'Guidance', fighter)
  expect(tale.ready.plan['action.guidance']!.on).toEqual([rogue, fighter])
  await use(tale, cleric, 'Guidance', rogue)
  expect(tale.ready.plan['action.guidance']!.on).toEqual([fighter])
  expect(tale.said).toMatch(/^Guidance for .+: off\.$/)
})
test('one press is for everybody, and the button says so', async () => {
  const { tale, ids } = await road(CALM)
  const cleric = ids['cleric']!
  tale.begin(cleric, kit(tale.game.world.game, content, cleric).find((it) => it.name === 'Resistance')!)
  expect(tale.finish).toBe('For everybody')
  tale.confirm()
  expect([tale.ready.plan['action.resistance']!.on, tale.deed, tale.said]).toEqual([['*'], null, 'Resistance: on for everybody, all the time.'])
  // At once, and nobody waits for it.
  expect(blessed(tale, 'resistance')).toEqual([ids['fighter'], ids['rogue'], cleric, ids['wizard']].sort())
  // Off for one of them leaves the others alone.
  await use(tale, cleric, 'Resistance', ids['wizard']!)
  expect([...tale.ready.plan['action.resistance']!.on].sort()).toEqual([ids['fighter'], ids['rogue'], cleric].sort())
  await use(tale, cleric, 'All little blessings', null)
  expect(tale.ready.plan['action.guidance']!.on).toEqual(['*'])
  await use(tale, cleric, 'All little blessings', null)
  expect(Object.values(tale.ready.plan).flatMap((it) => it.on)).toEqual([])
})
test('while it asks for whom, it says for whom it is on already', async () => {
  const { tale, ids } = await road(CALM)
  const cleric = ids['cleric']!
  const ask = () => { tale.begin(cleric, kit(tale.game.world.game, content, cleric).find((it) => it.name === 'Resistance')!); const said = [tale.onFor, tale.offersAll]; tale.cancel(); return said }
  expect(ask()).toEqual([null, true])
  await use(tale, cleric, 'Resistance', ids['rogue']!)
  expect(ask()).toEqual([`On for ${tale.nameOf(ids['rogue']!)}`, true])
  await use(tale, cleric, 'Resistance', null)
  expect(ask()).toEqual(['On for everybody', false])
})
test('on the road they are one sign on the portrait, and other effects keep their own', () => {
  const effect = (name: string, harms = false) => ({ name, harms, glyph: 'star', color: '#fff', brief: '10r', rounds: 10 })
  const all = [effect('Guidance'), effect('Shaken', true), effect('Resistance'), effect('Bless')]
  expect(folded(all, ['Guidance', 'Resistance']).map((it) => [it.name, it.brief])).toEqual([['Shaken', '10r'], ['Bless', '10r'], ['Little blessings', undefined]])
  expect(folded(all, ['Guidance']).at(-1)).toMatchObject({ name: 'Guidance', glyph: 'star', words: 'All the time: Guidance.' })
  expect(folded(all, [])).toBe(all)
})
test('what costs something is cast once and has no such button', async () => {
  const { tale, ids } = await road(CALM)
  const cleric = ids['cleric']!
  tale.begin(cleric, kit(tale.game.world.game, content, cleric).find((it) => it.name === 'Cure Light Wounds')!)
  expect(tale.finish).toBeNull()
  tale.confirm()
  expect(tale.deed).not.toBeNull()
})
test('a game that switches it off casts little blessings once, as before', async () => {
  const { tale, desk, ids } = await road({ ...CALM, 'all-the-time': false })
  await use(tale, ids['cleric']!, 'Guidance', ids['rogue']!)
  expect([blessed(tale, 'guidance'), tale.ready.kept.plan, desk.preparing.hasPage]).toEqual([[ids['rogue']], null, false])
})
test('without the card the page shows only what stays on, with one switch for all of it', async () => {
  const { tale, desk, studio } = await road(CALM)
  const page = () => preparationsOf(studio).data
  expect([page().parts.map((it) => it.name), page().planned, page().always]).toEqual([['All the time'], false, { on: false }])
  expect(page().about?.canTurnPart).toBe(false)
  desk.preparing.toggleKept()
  expect(page().always).toEqual({ on: true })
  expect(page().parts[0]!.rows.every((row) => row.cells.every((cell) => cell.on || !cell.can))).toBe(true)
  desk.preparing.toggleAll('action.guidance')
  expect([page().always, tale.ready.plan['action.guidance']!.on]).toEqual([{ on: false }, []])
  desk.preparing.undo()
  expect(page().always).toEqual({ on: true })
})

test('what only one can have at a time is a choice: another hero takes it over, and the page says so', async () => {
  const { tale, desk, ids, studio } = await road()
  const [fighter, rogue, cleric, wizard] = ['fighter', 'rogue', 'cleric', 'wizard'].map((it) => ids[it]!) as [string, string, string, string]
  const { preparing } = desk
  const row = () => preparationsOf(studio).data.parts.flatMap((p) => p.rows).find((r) => r.id === 'action.light')!
  const has = () => row().cells.filter((c) => c.on).map((c) => c.who)
  // The cleric and the wizard have it, each for one.
  expect(row().most).toBe(2)
  preparing.turnCaster('action.light', 1)
  expect(row().most).toBe(1)
  preparing.toggle('action.light', fighter)
  expect(has()).toEqual([fighter])
  preparing.toggle('action.light', rogue)
  expect([has(), preparing.said?.text]).toEqual([[rogue], `Light goes from ${tale.nameOf(fighter)} to ${tale.nameOf(rogue)}. It can be on one of you at a time.`])
  // "Everybody" is not offered: with one it is off, and with none one has to choose.
  preparing.toggleAll('action.light')
  expect(has()).toEqual([])
  preparing.toggleAll('action.light')
  expect([has(), preparing.said?.text]).toEqual([[], 'It can be on one of you at a time. Choose who gets it.'])
  // With both casters there are two, and the third takes it from the one who was chosen first.
  while (tale.ready.plan['action.light']?.by) preparing.turnCaster('action.light', 1)
  for (const who of [wizard, cleric, fighter]) preparing.toggle('action.light', who)
  expect(has().sort()).toEqual([cleric, fighter].sort())
  expect(preparationsOf(studio).data.parts.flatMap((p) => p.rows).find((r) => r.id === 'action.mage-armor')!.most).toBeNull()
})
