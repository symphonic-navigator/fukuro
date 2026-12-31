// Hidden things and houses: nobody looks through walls, and a game can say that a house is a place of its own.
import { hero, loadRules } from '@fukuro/rules-data/node'
import { scriptedDice, type GameEvent } from '@fukuro/rules'
import { expect, test } from 'vitest'
import { act, beginFight, groundOf, houseAt, housesIn, prepare, SceneSchema, sceneWorld, type Land, type RunDeps, type RunSettings, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const APART = { noticing: 'once-a-level', throughDoors: false } as const
const turn = (-12 * Math.PI) / 180
/** A house of 8 by 6 squares that stands askew, with thin walls and a door in the middle of its south side. */
const local = (x: number, y: number) => { const [dx, dy] = [x - 12, y - 10]; return [dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn)] as const }
const off = (x: number, y: number) => { const [lx, ly] = local(x, y); return Math.max(Math.abs(lx) - 4, Math.abs(ly) - 3) }
const house: Land = {
  blocks: (x, y) => { const [lx, ly] = local(x, y); return off(x, y) < 0 && off(x, y) > -0.3 && !(ly > 0 && Math.abs(lx) < 0.7) ? 'sight' : 'none' },
  rough: () => false, shelter: (x, y) => off(x, y) < 0,
}
type Secret = { at: [number, number]; range?: number; dc?: number }
function begin(settings: Partial<RunSettings>, secret: Secret, at: Record<string, [number, number]>, dice = [15, 15, 15]) {
  const scene = SceneSchema.parse({
    name: 'A house', size: [24, 24], land: 'land.house', creatures: Object.entries(at).map(([key, where]) => ({ key, hero: hero('fighter', 1), at: where })),
    secrets: [{ key: 'box', name: 'A box', dc: 5, range: 60, ...secret }],
  })
  const deps: RunDeps = { scene, content, settings, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 }), () => house) }
  const prepared = prepare(scene, content, { seed: 1, settings })
  const t = {
    deps, ids: prepared.ids, world: sceneWorld(deps, { ...prepared, state: { ...prepared.state, dice: scriptedDice(dice) } }) as StoryWorld, rolled: [] as string[],
    go(key: string, x: number, y: number) {
      const id = t.ids[key]!
      for (const order of [{ do: 'stay', who: id, on: true }, { do: 'go', who: id, to: { x, y, layer: 0 } }, { do: 'pass', beats: 100 }] as const) {
        const done = act(t.world, order, deps)
        if (!done.ok) throw new Error(done.because)
        t.world = done.world
        for (const e of done.events) if (e.type === 'rules') t.rolled.push(...who(e.event))
      }
    },
    get found() { return t.world.game.secrets['box']!.found },
  }
  return t
}
const who = (e: GameEvent): string[] => (e.type === 'found' ? [e.who, ...(e.others ?? []).map((o) => o.who)] : e.type === 'noticed-nothing' ? [e.who] : [])

test('nobody looks through a wall that stands askew, in any game', () => {
  for (const settings of [{}, APART]) {
    const t = begin(settings, { at: [12, 3] }, { mira: [10, 10] })
    for (const [x, y] of [[14, 10], [13, 9], [11, 9], [10, 11]] as const) t.go('mira', x, y)
    expect(t.rolled, JSON.stringify(settings)).toEqual([])
  }
})
test('through the open door one sees outside, unless the game says that a house is a place of its own', () => {
  const at = { mira: [12, 9] as [number, number] }
  const open = begin({ noticing: 'once-a-level' }, { at: [10, 17] }, at)
  open.go('mira', 12.5, 10.5)
  expect(open.found).toBe(open.ids['mira'])
  const apart = begin(APART, { at: [10, 17] }, at)
  apart.go('mira', 12.5, 10.5)
  expect(apart.rolled).toEqual([])
  apart.go('mira', 10.5, 15.5)
  expect(apart.found).toBe(apart.ids['mira'])
})
test('whoever is outside notices nothing in the house, and finds it once they are inside', () => {
  const t = begin(APART, { at: [12, 9] }, { mira: [10, 17] })
  t.go('mira', 10.5, 15.5)
  expect(t.rolled).toEqual([])
  t.go('mira', 12.5, 11)
  expect(t.found).toBe(t.ids['mira'])
})
test('a friend in the house keeps their try while somebody outside finds nothing', () => {
  const t = begin(APART, { at: [10, 20], dc: 30 }, { mira: [10, 15], pell: [12, 11] })
  t.go('mira', 10.5, 16.5)
  expect(t.rolled).toEqual([t.ids['mira']])
})
test('nobody rolls in passing for what is only shown by a story, not even right on top of it', () => {
  const t = begin(APART, { at: [12, 10], range: 0, dc: 40 }, { mira: [10, 10] })
  t.go('mira', 12.5, 10.5)
  t.go('mira', 13.5, 10.5)
  expect(t.rolled).toEqual([])
})
test('the houses are those the rain knows: of the landscape, and of the scene', () => {
  const t = begin({}, { at: [1, 1] }, { mira: [10, 10] })
  expect([houseAt(t.deps.ground, { x: 12, y: 10 }), houseAt(t.deps.ground, { x: 12, y: 3 })]).toEqual([1, null])
  const two = housesIn({ size: [10, 4], roofs: [{ at: [2, 2], size: [2, 2] }, { at: [7, 2], size: [2, 2] }] })
  expect([two['1,1'], two['2,2'], two['4,1'], two['7,2']]).toEqual([1, 1, undefined, 2])
})
test('a fight keeps to it: its map knows the houses, only if the game wants it', () => {
  for (const [settings, there] of [[APART, true], [{}, false]] as const) {
    const t = begin(settings, { at: [12, 3] }, { mira: [10, 10] })
    const scene = SceneSchema.parse({ ...t.deps.scene, creatures: [...t.deps.scene.creatures, { key: 'rat', monster: 'creature.dire-rat', at: [13, 10] }] })
    const deps = { ...t.deps, scene, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 }), () => house) }
    const prepared = prepare(scene, content, { seed: 1, settings })
    const begun = beginFight(sceneWorld(deps, prepared) as StoryWorld, [prepared.ids['rat']!], deps)
    if (!begun.ok) throw new Error(begun.reason)
    const { encounter, secrets } = begun.state
    expect(encounter?.map.houses?.['12,10'] !== undefined).toBe(there)
    if (there) expect(secrets['box']!.rolled ?? {}).toEqual({})
  }
})
