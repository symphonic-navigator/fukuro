// What a night in a dangerous country is like: who comes is made of the danger and the tags of the place, and lives on like everybody else.
import { scriptedDice } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, it } from 'vitest'
import { arriveAt, depart, groundOf, inspectScene, isFoe, Atlas, nightHere, nightLevels, nightRules, openStory, prepare, raidTonight, SceneSchema, sceneWorld, type RunDeps, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const { host } = openStory(content, { definitions: [] })
const WEST = { shapes: [{ at: [15, 10], size: [30, 20] }] }
const EAST = { shapes: [{ at: [45, 10], size: [30, 20] }] }
const make = (more: object, given: Partial<RunDeps> = {}) => {
  const scene = SceneSchema.parse({ name: 'wild', size: [60, 20], light: 'normal', camps: [{ key: 'fire', at: [6, 6] }], creatures: [
    { key: 'brana', hero: hero('fighter', 3), at: [30.5, 10] }, { key: 'orc', monster: 'creature.orc', at: [57, 6], away: true },
  ], ...more })
  const prepared = prepare(scene, content, { seed: 4 })
  const deps: RunDeps = { scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })), settings: { nights: { risk: 1 } }, ...given }
  const world = { ...sceneWorld(deps, prepared), scene: 'wild' }
  const brana = prepared.ids['brana']!
  return { deps, world, brana, at: (x: number, y = 10): StoryWorld => ({ ...world, places: { ...world.places, [brana]: { ...world.places[brana]!, x, y } } }) }
}
const dice = (world: StoryWorld, ...next: number[]): StoryWorld => ({ ...world, game: { ...world.game, dice: scriptedDice(next) } })
const kindsOf = (world: StoryWorld, ids: readonly string[] = []) => ids.map((id) => world.game.creatures[id]!.definition)

it('the country decides who comes: as strong as its danger, and at home there', () => {
  const { deps, at, brana } = make({ territories: [{ key: 'fields', ...WEST, danger: 0 }, { key: 'wood', ...EAST, danger: 3, tags: ['forest'] }] })
  // Where it is safe nobody comes, whatever the game says.
  expect([nightHere(at(10), deps).risk, nightHere(at(45), deps).risk]).toEqual([0, 1])
  // The night, which band (goblins, wolves), the direction, the hour.
  const { world, raid, problems } = raidTonight(dice(at(45), 1, 2, 3, 4), deps)
  expect([kindsOf(world, raid!.by), raid!.hours, problems]).toEqual([['creature.wolf', 'creature.wolf'], 4, []])
  expect(raid!.by.map((id) => world.game.creatures[id]!.name)).toEqual(['Wolf 1', 'Wolf 2'])
  for (const id of raid!.by) {
    const feet = Math.hypot(world.places[id]!.x - world.places[brana]!.x, world.places[id]!.y - world.places[brana]!.y) * 5
    expect(feet).toBeGreaterThan(20)
    expect(feet).toBeLessThan(50)
    expect(isFoe(world, deps, id)).toBe(true)
  }
  // A save keeps them, though no file of a scene knows them.
  expect(kindsOf(host.load(host.save(world)), raid!.by)).toEqual(['creature.wolf', 'creature.wolf'])
  // Whoever comes the next night is somebody else.
  expect(raidTonight(dice(world, 1, 2, 3, 4), deps).raid!.by.some((id) => raid!.by.includes(id))).toBe(false)
})
it('they stay behind with their scene, and are there when the party comes back', () => {
  const { deps, at } = make({ danger: 1, tags: ['forest'] })
  const { world, raid } = raidTonight(dice(at(45), 1, 1, 1, 1), deps)
  const [wolf] = raid!.by as [string]
  const away = depart(world, deps)
  expect([away.game.creatures[wolf], away.left['wild']!.packed.creatures[wolf]?.definition]).toEqual([undefined, 'creature.wolf'])
  const back = arriveAt(away, deps, { to: 'wild', arrive: null }, null)
  expect([back.game.creatures[wolf]?.name, back.places[wolf]]).toEqual(['Wolf', world.places[wolf]])
})
it('where nobody has said it the lowest danger beside it counts, and somebody hears of it', () => {
  const { deps, at } = make({ tags: ['forest'], territories: [{ key: 'den', shapes: [{ at: [10, 10], size: [20, 20] }], danger: 6 }, { key: 'wood', shapes: [{ at: [50, 10], size: [20, 20] }], danger: 1 }] })
  const { world, raid, problems } = raidTonight(dice(at(30), 1, 1, 1, 1), deps)
  expect(kindsOf(world, raid!.by)).toEqual(['creature.wolf'])
  expect(problems).toEqual(['Nobody has said how dangerous it is here. The lowest danger beside it counts: 1.'])
})
it('those the scene names come first, and the country when they are gone', () => {
  const { deps, at } = make({ danger: 1, tags: ['forest'], nights: [{ raiders: ['orc'] }] })
  const first = raidTonight(dice(at(45), 1, 1, 1), deps)
  expect(kindsOf(first.world, first.raid!.by)).toEqual(['creature.orc'])
  const orc = first.raid!.by[0]!
  const without = { ...first.world, game: { ...first.world.game, creatures: { ...first.world.game.creatures, [orc]: { ...first.world.game.creatures[orc]!, dead: true } } } }
  const second = raidTonight(dice(without, 1, 1, 1, 1), deps)
  expect(kindsOf(second.world, second.raid!.by)).toEqual(['creature.wolf'])
})
it('a script has the first word, and may say that nobody comes', () => {
  const script = (comers: () => string[] | null) => ({ nights: [{ name: 'pack', doc: '', params: {}, comers }] })
  const scene = { danger: 1, tags: ['forest'], comers: { script: 'pack', params: {} } }
  const two = make(scene, script(() => ['creature.goblin', 'creature.wolf']))
  const came = raidTonight(dice(two.at(45), 1, 1, 1), two.deps)
  expect(kindsOf(came.world, came.raid!.by)).toEqual(['creature.goblin', 'creature.wolf'])
  const none = make(scene, script(() => []))
  expect(raidTonight(dice(none.at(45), 1), none.deps).raid).toBeNull()
  const gone = make(scene)
  expect(raidTonight(dice(gone.at(45), 1, 1, 1, 1), gone.deps).problems).toEqual(['There is no script "pack" that says who comes at night.'])
})
it('a territory is a level of the rules of a night, over the scene and under the camp', () => {
  const inner = { key: 'hut', shapes: [{ at: [45, 10], size: [6, 6] }], nights: { risk: 0.1 } }
  const { deps, at } = make({ danger: 1, tags: ['forest'], nights: [{ risk: 0.5 }, { ...EAST, risk: 0.6 }], territories: [inner, { key: 'wood', ...EAST, nights: { risk: 0.8, supplies: true, camps: { risk: 0.3 } } }], camps: [{ key: 'fire', at: [45, 10] }, { key: 'inn', at: [55, 10], risk: 0 }] })
  expect([at(10), at(35)].map((w) => nightHere(w, deps).risk)).toEqual([0.5, 0.8])
  const levels = (x: number, camp: number | null) => nightRules(nightLevels(deps, [x, 10], camp === null ? null : deps.scene.camps[camp]!))
  // The small one says only the risk. What it does not say comes from the one around it.
  expect(levels(45, null)).toEqual({ rules: { risk: 0.1, supplies: true }, from: { risk: 'territory', supplies: 'territory' } })
  expect([levels(45, 0).rules.risk, levels(55, 1).rules.risk]).toEqual([0.3, 0])
})
it('a risk needs somebody who could come, by name or by the country', () => {
  const codes = (more: object) => { const { deps } = make({ nights: [{ risk: 0.5 }], ...more }); return inspectScene(new Atlas(deps.scene, deps.ground, content, () => ({ blocks: 'none', x: 0, y: 0 }))).map((it) => it.code) }
  expect(codes({})).toContain('nobody-comes')
  expect(codes({ danger: 1, tags: ['forest'] })).not.toContain('nobody-comes')
})
