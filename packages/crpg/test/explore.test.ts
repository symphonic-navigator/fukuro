// What the player's map may show: what the party has seen, and nothing else.
import { expect, test } from 'vitest'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { act, groundOf, isExplored, layGrounds, openStory, playerMap, prepare, SceneSchema, sceneWorld, storyHost, wayOnMap, type FootprintOf, type Order, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const footprint: FootprintOf = (asset) => (asset.startsWith('wall') ? { blocks: 'sight', x: 0.5, y: 0.5 } : { blocks: 'none', x: 0, y: 0 })
/** Two rooms with a door between them, a loft over the second one, and a hidden chest. */
const hall = SceneSchema.parse({
  name: 'Two rooms', size: [20, 8], mood: 'day', 'ground-name': 'Hall', map: 'explored',
  walls: [{ asset: 'wall.brick', from: [9.5, 0], to: [9.5, 3] }, { asset: 'wall.brick', from: [9.5, 5], to: [9.5, 8] }, { asset: 'wall.brick', from: [9.5, 0], to: [9.5, 8], height: 10 }],
  floors: [{ name: 'Loft', at: [16, 1.5], size: [6, 3], height: 10 }],
  stairs: [{ from: [12, 1.5], to: [13, 1.5], top: 10 }],
  objects: [{ kind: 'door', key: 'door', from: [9.5, 3], to: [9.5, 5], state: 'closed' }, { kind: 'barrel', key: 'trap', name: 'Trap', at: [3, 2], hidden: true }],
  creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [2, 4] }, { key: 'orc', monster: 'creature.orc', at: [17, 7], as: 'neutral' }],
  places: [{ key: 'near', name: 'By the wall', means: ['hold'], at: [5, 6] }, { key: 'far', name: 'By the window', means: ['shoot'], at: [18, 6] }, { key: 'secret', name: 'A nook', means: ['hide'], at: [6, 1], shown: 'never' }],
})
const begin = (scene = hall) => {
  const ground = groundOf(scene, footprint)
  const deps = { scene, ground, content }
  const prepared = prepare(scene, content, { seed: 4 })
  const t = {
    deps, id: prepared.ids['mira']!, world: sceneWorld(deps, prepared) as StoryWorld,
    order(order: Order) { const done = act(t.world, order, deps); if (!done.ok) throw new Error(done.because); t.world = done.world },
    knows: (x: number, y: number, layer = 0) => isExplored(t.world.explored, 20, x, y, layer),
  }
  return t
}
const names = (t: ReturnType<typeof begin>) => playerMap(t.world, t.deps).floors.flatMap((f) => f.spots.map((s) => s.name))

test('a room is on the map once somebody has looked into it', () => {
  const t = begin()
  expect(playerMap(t.world, t.deps).floors.every((f) => f.squares.length === 0)).toBe(true)
  t.order({ do: 'pass', beats: 1 })
  expect([t.knows(2, 4), t.knows(8, 7), t.knows(15, 4)]).toEqual([true, true, false])
  const map = playerMap(t.world, t.deps)
  expect(map.floors.map((f) => [f.name, f.squares.some((s) => s.kind === 'floor')])).toEqual([['Hall', true], ['Loft', false]])
  expect(map.floors[0]!.squares.some((s) => s.kind === 'wall' && s.x === 9)).toBe(true)
  // The door can be seen from here. Nobody hears of the room behind it, of traps, or of what is never shown.
  expect(names(t)).toEqual(expect.arrayContaining(['By the wall', 'Door']))
  expect(names(t)).not.toEqual(expect.arrayContaining(['By the window']))
  expect(names(t).join()).not.toMatch(/Trap|nook|orc/i)
})
test('an open door shows what is behind it, and the way there', () => {
  const t = begin()
  t.order({ do: 'pass', beats: 1 })
  const there = t.deps.ground.locate(15.5, 5.5, 0)!
  expect(wayOnMap(t.world, t.deps, there)).toBeNull()
  t.order({ do: 'go', who: t.id, to: t.deps.ground.locate(11.5, 4.5, 0)! })
  t.order({ do: 'pass', beats: 80 })
  expect(t.knows(15, 5)).toBe(true)
  expect(names(t)).toContain('By the window')
  expect(wayOnMap(t.world, t.deps, there)!.points.length).toBeGreaterThan(1)
  // One sees the loft from below, but not what lies on it.
  expect(playerMap(t.world, t.deps).here).toBe(0)
})
test('it does not matter in how many steps time goes by, and a saved game knows it all', () => {
  const [a, b] = [begin(), begin()]
  for (const t of [a, b]) t.order({ do: 'go', who: t.id, to: t.deps.ground.locate(11.5, 4.5, 0)! })
  a.order({ do: 'pass', beats: 60 })
  for (let i = 0; i < 60; i++) b.order({ do: 'pass', beats: 1 })
  expect(b.world.explored).toEqual(a.world.explored)
  const host = storyHost(content)
  const saved = JSON.parse(JSON.stringify(host.save(a.world)))
  expect(host.load(saved).explored).toEqual(a.world.explored)
  // Older saves know nothing of it, and the party looks around again.
  const { explored, ...older } = saved
  void explored
  expect(host.load(older).explored).toBeNull()
})

test('a map that is known shows how the land lies, but not what is behind a secret', () => {
  const t = begin(SceneSchema.parse({
    name: 'A yard', size: [20, 8], mood: 'day',
    // A door leads to the right, and nothing at all into the corner.
    walls: [{ asset: 'wall.brick', from: [9.5, 0], to: [9.5, 3] }, { asset: 'wall.brick', from: [9.5, 5], to: [9.5, 8] }, { asset: 'wall.brick', from: [15.5, 0], to: [15.5, 3.5] }, { asset: 'wall.brick', from: [15.5, 3.5], to: [20, 3.5] }],
    objects: [{ kind: 'door', key: 'door', from: [9.5, 3], to: [9.5, 5], state: 'locked' }, { kind: 'chest', key: 'chest', at: [12, 1] }],
    creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [2, 4] }],
    secrets: [{ key: 'crack', name: 'A crack', at: [2, 2], dc: 60 }],
    landmarks: [{ key: 'well', name: 'The well', at: [17, 6], sign: 'way' }],
    passages: [{ key: 'out', name: 'Out', at: [18, 6], to: 'sea' }, { key: 'hole', name: 'A hole', at: [18, 5], to: 'sea', secret: 'crack' }],
  }))
  t.order({ do: 'pass', beats: 1 })
  const [floor] = playerMap(t.world, t.deps).floors
  const at = (x: number, y: number) => floor!.squares.find((s) => s.x === x && s.y === y)
  expect(at(2, 4)).toMatchObject({ kind: 'floor', seen: true })
  expect(at(17, 5)).toMatchObject({ kind: 'floor', seen: false })
  expect(at(17, 1)).toBeUndefined()
  // Names lead there. What lies around is for those who go and look.
  expect(names(t)).toEqual(expect.arrayContaining(['The well', 'Out', 'Door']))
  expect(names(t).join()).not.toMatch(/crack|hole|Chest/i)
  expect(floor!.spots.find((s) => s.key === 'well')).toMatchObject({ kind: 'landmark', sign: 'way' })
  // The door is locked, so there is no way to walk yet.
  expect(wayOnMap(t.world, t.deps, t.deps.ground.locate(17.5, 5.5, 0)!)).toBeNull()
  expect(wayOnMap(t.world, t.deps, t.deps.ground.locate(5.5, 6.5, 0)!)).not.toBeNull()
})

test('ground is met when somebody can see it, not when it lies behind a door', () => {
  const t = begin(SceneSchema.parse({ ...hall, ground: [{ ground: 'ground.water', squares: ['6,6'] }, { ground: 'ground.ice', squares: ['12,4'] }] }))
  t.world = layGrounds(t.world, t.deps)
  expect(t.world.game.groundsMet).toEqual([])
  t.order({ do: 'pass', beats: 1 })
  expect(t.world.game.groundsMet).toEqual(['ground.water'])
  t.order({ do: 'go', who: t.id, to: t.deps.ground.locate(10.5, 4.5, 0)! })
  t.order({ do: 'pass', beats: 80 })
  expect(t.world.game.groundsMet).toEqual(['ground.water', 'ground.ice'])
})
