// A party that leaves a scene, as a player does it.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, SceneSchema, travel, type Journey, type Scene } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Session } from '../src/game/session.ts'
import { Tale, type SavedTale, type TaleOptions } from '../src/story/tale.ts'

const content = loadRules()
const { footprint, land } = new Catalog(BASE_ASSETS)
const yard = SceneSchema.parse({
  name: 'Yard', size: [14, 10], creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 5] }, { key: 'pell', hero: hero('rogue', 3), at: [2, 7] }],
  objects: [{ kind: 'door', key: 'gate', from: [13, 5], to: [13, 6], state: 'locked' }],
  passages: [{ key: 'out', name: 'Out', at: [12, 5], to: 'field' }, { key: 'shut', name: 'The gate', at: [12, 8], to: 'field', through: 'gate' }],
})
const field = SceneSchema.parse({ name: 'Field', size: [14, 10], creatures: [{ key: 'goblin', monster: 'creature.goblin', at: [12, 2] }], passages: [{ key: 'in', name: 'In', at: [2, 5], to: 'yard' }] })
const scenes: Record<string, Scene> = { yard, field }

/** A game that can go from scene to scene, like the Studio. */
function open({ told = [], lost = false }: { told?: object[]; lost?: boolean } = {}) {
  const story = openStory(content, { definitions: told.map((data) => ({ data })) })
  const all: { tale: Tale | null } = { tale: null }
  const start = (place: string, { ids, state }: { ids: Record<string, string>; state: unknown }, more: Partial<TaleOptions>) => {
    const scene = scenes[place]!
    let tale: Tale | null = null
    const screen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
    const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids, state } as never)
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
