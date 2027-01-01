// A party that leaves a scene, as a player does it.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { chooseCommand, groundOf, openStory, prepare, SceneSchema, travel, type Journey, type Scene } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { currentActor } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Session } from '../src/game/session.ts'
import type { Line } from '../src/game/teller.ts'
import type { Hit } from '@fukuro/render'
import { Tale, type SavedTale, type TaleOptions } from '../src/story/tale.ts'

const content = loadRules()
const { footprint, land } = new Catalog(BASE_ASSETS)
const yard = SceneSchema.parse({
  name: 'Yard', size: [14, 10], creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 5] }, { key: 'pell', hero: hero('rogue', 3), at: [2, 7] }],
  objects: [{ kind: 'door', key: 'gate', from: [13, 5], to: [13, 6], state: 'locked' }],
  passages: [{ key: 'out', name: 'Out', at: [12, 5], to: 'field' }, { key: 'shut', name: 'The gate', at: [12, 8], to: 'field', through: 'gate' }],
})
const field = SceneSchema.parse({ name: 'Field', size: [14, 10], creatures: [{ key: 'goblin', monster: 'creature.goblin', at: [12, 2] }], passages: [{ key: 'in', name: 'In', at: [2, 5], to: 'yard' }] })
const first = yard

/** A game that can go from scene to scene, like the Studio. */
function open({ told = [], lost = false, place: yard = first }: { told?: object[]; lost?: boolean; place?: Scene } = {}) {
  const scenes: Record<string, Scene> = { yard, field }
  const story = openStory(content, { definitions: told.map((data) => ({ data })) })
  const all: { tale: Tale | null; session: Session | null } = { tale: null, session: null }
  const start = (place: string, { ids, state }: { ids: Record<string, string>; state: unknown }, more: Partial<TaleOptions>) => {
    const scene = scenes[place]!
    let tale: Tale | null = null
    const screen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
    const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids, state } as never)
    all.session = session
    const go = async (journey: Journey) => {
      if (lost) return 'The bridge is gone'
      const there = scenes[journey.to]!
      const { game, deps } = tale!
      const world = travel(game.world, deps, { ...deps, scene: there, ground: groundOf(there, footprint, land) }, journey, game.story.fates)
      tale!.close()
      start(journey.to, { ids: world.ids, state: world.game }, { arrived: { game: { ...game, world }, from: place } })
      return null
    }
    tale = all.tale = new Tale({ story, scene, ids, ground: groundOf(scene, footprint, land), content, session, screen: screen as never, leader: () => ids['brana'] ?? null, changed() {}, random: () => 0.5, place, travel: go, ...more } as TaleOptions)
    session.subscribe(() => tale!.follow())
    void tale.start()
    return tale
  }
  const begin = prepare(yard, content, { seed: 2 })
  start('yard', begin, {})
  return { all, start, ids: begin.ids }
}
async function until(all: { tale: Tale | null }, done: () => boolean): Promise<void> {
  for (let i = 0; i < 600 && !done(); i++) {
    all.tale!.tick(0.1)
    for (let j = 0; j < 8; j++) await Promise.resolve()
  }
}
const leave = async ({ all }: ReturnType<typeof open>, key: string) => {
  const tale = all.tale!
  const { at } = tale.passages.find((p) => p.key === key)!
  let over = false
  void tale.click(tale.hitAt(at)).then(() => { over = true })
  await until(all, () => over)
}

test('a click on the way out: they walk there, and stand in the other scene', async () => {
  const game = open()
  await leave(game, 'out')
  const tale = game.all.tale!
  expect(tale.scene.name).toBe('Field')
  expect(tale.game.world.scene).toBe('field')
  expect(Object.keys(tale.places)).toEqual(expect.arrayContaining([game.ids['brana'], game.ids['pell']]))
  expect(tale.roaming).toBe(true)
  await leave(game, 'in')
  expect(game.all.tale!.scene.name).toBe('Yard')
  expect(game.all.tale!.game.world.journey).toBeNull()
})
test('a locked gate keeps them here', async () => {
  const game = open()
  await leave(game, 'shut')
  expect(game.all.tale!.scene.name).toBe('Yard')
  expect(game.all.tale!.roaming).toBe(true)
})
/** A press on something, until it is done. */
const press = async ({ all }: ReturnType<typeof open>, run: (tale: Tale) => Promise<void>) => {
  let over = false
  void run(all.tale!).then(() => { over = true })
  await until(all, () => over)
}
const HATCH = { kind: 'trapdoor', key: 'hatch', name: 'Trapdoor', at: [8, 5], size: [1.5, 1.5] }
const cellarWay = (hatch: object) => ({ objects: [{ ...HATCH, ...hatch }], passages: [{ key: 'down', name: 'Down', at: [9.4, 5.7], to: 'field', through: 'hatch' }] })
const onThing = (tale: Tale): Hit => ({ actor: null, point: tale.objectMiddle(tale.scene.objects[0]!), square: null, thing: { kind: 'object', index: 0 } })
const onSign = (tale: Tale) => tale.turnTo(tale.aimAtWay(tale.passages[0]!.passage))
const ways: [string, (tale: Tale) => Promise<void>][] = [
  ['the thing', (tale) => tale.click(onThing(tale))],
  ['the sign', onSign],
  ['the ground under the sign', (tale) => tale.click(tale.hitAt(tale.passages[0]!.at))],
]
test.each(ways)('a trapdoor that leads away: %s opens it first, and then goes down', async (_, run) => {
  const game = open({ place: SceneSchema.parse({ ...yard, ...cellarWay({ state: 'closed' }) }) })
  await press(game, run)
  expect(game.all.tale!.scene.name).toBe('Yard')
  expect(game.all.tale!.game.world.objects['hatch']).toBe('open')
  await press(game, run)
  expect(game.all.tale!.scene.name).toBe('Field')
})
test.each(ways)('with the key: %s unlocks it', async (_, run) => {
  const [brana, pell] = yard.creatures
  const keeper = { ...brana, hero: { ...hero('fighter', 3), equipment: [...(hero('fighter', 3).equipment ?? []), { item: 'item.brass-key' }] } }
  const game = open({ place: SceneSchema.parse({ ...yard, creatures: [keeper, pell], ...cellarWay({ state: 'locked', 'key-item': 'item.brass-key' }) }) })
  await press(game, run)
  expect(game.all.tale!.game.world.objects['hatch']).not.toBe('locked')
})
test('without the key the sign says the same as the thing', () => {
  const tale = open({ place: SceneSchema.parse({ ...yard, ...cellarWay({ state: 'locked' }) }) }).all.tale!
  expect(tale.aimAtWay(tale.passages[0]!.passage)).toEqual(tale.aim(onThing(tale)))
  expect(tale.aimAtWay(tale.passages[0]!.passage)).toMatchObject({ do: 'use', uses: [] })
})
test('a shut way is there once for the controller, as its door, and an open one once, as the way', () => {
  const does = (state: string) => { const tale = open({ place: SceneSchema.parse({ ...yard, ...cellarWay({ state }) }) }).all.tale!; return tale.marks().map((m) => tale.aim(m)!.do) }
  expect(does('closed')).toEqual(['use'])
  expect(does('open')).toEqual(['leave'])
})
test('a door that leads nowhere else can still be shut', () => {
  const tale = open({ place: SceneSchema.parse({ ...yard, objects: [{ ...HATCH, state: 'open' }], passages: [] }) }).all.tale!
  expect(tale.aim(onThing(tale))).toMatchObject({ do: 'use', uses: ['jump', 'close'] })
})
test('a way that cannot be taken leaves everything as it was', async () => {
  const game = open({ lost: true })
  await leave(game, 'out')
  expect(game.all.tale!.scene.name).toBe('Yard')
  expect(game.all.tale!.game.world.journey).toBeNull()
  expect(game.all.tale!.roaming).toBe(true)
})
test('a story can forbid it', async () => {
  const game = open({ told: [{ id: 'contribution.stay', summary: 'Nobody leaves yet.', preflight: { on: 'travel', with: 'out', forbid: 'Not before supper.' } }] })
  await leave(game, 'out')
  expect(game.all.tale!.scene.name).toBe('Yard')
})
test('what was saved over there goes on over there, and knows the way back', async () => {
  const game = open()
  await leave(game, 'out')
  const tale = game.all.tale!
  const saved = JSON.parse(JSON.stringify(tale.save())) as SavedTale
  const { world } = tale.game
  tale.close()
  game.start('field', { ids: world.ids, state: world.game }, { saved, renewed: true })
  await leave(game, 'in')
  expect(game.all.tale!.scene.name).toBe('Yard')
})
test('after a won fight they leave, and the dead lie there when they return', async () => {
  const game = open()
  await leave(game, 'out')
  const tale = game.all.tale!
  const goblin = tale.game.world.ids['goblin']!
  void tale.click(tale.hitAt(tale.middleOf(goblin)!))
  await until(game.all, () => tale.fighting)
  expect(tale.fighting).toBe(true)
  for (let i = 0; i < 200 && !tale.outcome; i++) {
    const { session } = game.all
    const { state, question } = session!.snapshot
    if (question) await session!.reply(question.options[0]!.id)
    else await session!.order(chooseCommand(state, currentActor(state.encounter!)!, content))
  }
  expect(tale.outcome).toBe('won')
  await tale.goOn()
  await until(game.all, () => tale.roaming)
  await leave(game, 'in')
  expect(game.all.tale!.scene.name).toBe('Yard')
  expect(game.all.tale!.game.world.game.creatures[goblin]).toBeUndefined()
  await leave(game, 'out')
  const back = game.all.tale!
  expect(back.scene.name).toBe('Field')
  await until(game.all, () => back.fighting)
  expect(back.fighting).toBe(false)
  expect(back.game.world.ids['goblin']).toBe(goblin)
})

const FRIENDS = {
  id: 'quest.friends', summary: 'Do not go before you have found somebody.', name: 'Find a Friend', start: { all: [] },
  stages: [{ id: 'look~ccccc1', objectives: [{ id: 'friend~ccccc2', text: 'Find somebody', done: { happened: 'rested' } }] }], outcomes: [{ id: 'together~ccccc3' }],
  'lock-outs': [{ id: 'alone~ccccc4', when: { happened: 'travelled', with: { to: 'field' } }, because: 'You went alone.' }],
}
test('a quest would fail over there: the player is asked, and can turn back', async () => {
  const game = open({ told: [FRIENDS] })
  await leave(game, 'out')
  const tale = game.all.tale!
  expect(tale.asking?.question).toMatchObject({ text: '“Find a Friend” will fail.', options: [{ id: 'yes', text: 'Go on' }, { id: 'no', text: 'Turn back' }] })
  await tale.answer('no')
  expect(game.all.tale!.scene.name).toBe('Yard')
  expect(tale.roaming).toBe(true)
  expect(tale.game.world.journey).toBeNull()
  expect(tale.game.story.quests['quest.friends']!.status).toBe('active')
  // Next time they are asked again.
  await leave(game, 'out')
  await tale.answer('yes')
  await until(game.all, () => game.all.tale!.scene.name === 'Field')
  expect(game.all.tale!.scene.name).toBe('Field')
  expect(game.all.tale!.game.story.quests['quest.friends']!.status).toBe('failed')
})
test('what the story asks and what would fail is one question', async () => {
  const quiet = { ...FRIENDS, 'lock-outs': [{ ...FRIENDS['lock-outs'][0], warning: 'You will be alone.' }] }
  const game = open({ told: [quiet, { id: 'contribution.sure', summary: 'Asks first.', preflight: { on: 'travel', with: 'field', ask: { text: 'It is dark out there.', yes: 'Go on alone', no: 'Stay' } } }] })
  await leave(game, 'out')
  expect(game.all.tale!.asking!.question).toMatchObject({ text: 'It is dark out there.\n\nYou will be alone.', options: [{ text: 'Go on alone' }, { text: 'Stay' }] })
})
test('a story that sends them asks too, unless they have no choice', async () => {
  const send = (anyway: boolean) => ({ id: 'reaction.go', summary: 'Off they go.', when: { quest: 'quest.friends', is: 'active' }, effects: [{ do: 'travel', with: { to: 'field', ...(anyway ? { anyway } : {}) } }] })
  const asked = open({ told: [FRIENDS, send(false)] })
  await until(asked.all, () => asked.all.tale!.asking !== null)
  expect(asked.all.tale!.scene.name).toBe('Yard')
  const carried = open({ told: [FRIENDS, send(true)] })
  await until(carried.all, () => carried.all.tale!.scene.name === 'Field')
  expect(carried.all.tale!.game.story.quests['quest.friends']!.status).toBe('failed')
})
test('a game can do without warnings', async () => {
  const game = open({ told: [FRIENDS, { id: 'settings', 'warn-of-failing': false }] })
  await leave(game, 'out')
  expect(game.all.tale!.scene.name).toBe('Field')
})

test('whoever makes a remark finishes it on the way, and what still waited is said in the other scene', async () => {
  const game = open()
  const calls: string[][] = []
  const bark = (lines: Line[]) => { calls.push(lines.map((l) => l.text)) }
  const line = (who: string | null, text: string): Line => ({ id: text, who, text })
  const at = { game: game.all.tale!.game, from: 'field' }
  const world = () => ({ ids: game.ids, state: at.game.world.game })
  const tale = game.start('yard', world(), { bark, arrived: { ...at, unsaid: [line(game.ids['brana']!, 'It is dark down here.'), line('left-behind', 'Wait for me!'), line(null, 'Water drips.')] } })
  expect(tale.unsaid).toHaveLength(3)
  await until(game.all, () => calls.length > 0)
  expect(calls).toEqual([['It is dark down here.', 'Water drips.']])
  expect(tale.unsaid).toEqual([])
  tale.close(true)
  expect(calls).toHaveLength(1)
  // Whoever loads another game hears nothing more.
  game.start('yard', world(), { bark }).close()
  expect(calls.at(-1)).toEqual([])
})
