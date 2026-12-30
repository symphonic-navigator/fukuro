// The shapes the player makes: who stands where, who changes places, and what stays when the party changes.
import { expect, test } from 'vitest'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { act, copyShape, dropShape, FORMATIONS, groundOf, lineup, OWN_SHAPES, prepare, SceneSchema, sceneWorld, shapesOf, standAt, standing, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const scene = SceneSchema.parse({ name: 'Yard', size: [20, 20], creatures: ['ada', 'bo', 'cy', 'dee'].map((key, i) => ({ key, hero: hero('fighter', 1), at: [5 + i, 5] })) })
const deps = { scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })) }
const prepared = prepare(scene, content, { seed: 2 })
const world = sceneWorld(deps, prepared)
const [ada, bo, cy, dee] = ['ada', 'bo', 'cy', 'dee'].map((key) => prepared.ids[key]!) as [string, string, string, string]
const done = (it: StoryWorld | string): StoryWorld => { if (typeof it === 'string') throw new Error(it); return it }
const places = (it: StoryWorld) => { const ids = lineup(it, content); return Object.fromEntries(standing(it, ids).map((at, i) => [ids[i]!, [...at]])) }

test('a shape of the engine stays as it is: moving somebody makes a copy, in whole squares', () => {
  const own = done(standAt(world, content, bo, [3, -2]))
  expect(own.march.formation).toBe('own:1')
  expect(places(own)).toEqual({ [ada]: [0, 0], [bo]: [3, -2], [cy]: [1, 1], [dee]: [2, 0] })
  expect(shapesOf(own).map((it) => [it.name, it.own])).toEqual([['Wedge', false], ['Column', false], ['Line', false], ['Guard', false], ['Our wedge', true]])
  expect(shapesOf(own).at(-1)!.slots).toHaveLength(3)
  expect(places({ ...own, march: { ...own.march, formation: 'wedge' } })[bo]).toEqual([1.1, -0.9])
})
test('in every shape of the engine a copy gives everybody a square of their own', () => {
  for (const formation of Object.keys(FORMATIONS)) {
    const at = Object.values(places(done(copyShape({ ...world, march: { ...world.march, formation } }, content)))).map(String)
    expect(new Set(at).size, formation).toBe(4)
  }
})
test('whoever stands there already changes places, except whoever goes first', () => {
  const own = done(standAt(world, content, bo, [1, 1]))
  expect(places(own)).toMatchObject({ [bo]: [1, 1], [cy]: [1, -1] })
  expect(standAt(world, content, bo, [0, 0])).toMatch(/goes first/)
  expect(standAt(world, content, ada, [2, 2])).toMatch(/goes first/)
  expect([standAt(world, content, bo, [-1, 0]), standAt(world, content, bo, [1, 4])]).toEqual(['that is too far away', 'that is too far away'])
})
test('whoever the player leads takes the front, and whoever stood there takes theirs', () => {
  const own = done(standAt(world, content, bo, [4, 2]))
  const led = { ...own, march: { ...own.march, leader: bo } }
  expect(places(led)).toMatchObject({ [bo]: [0, 0], [ada]: [4, 2], [cy]: [1, 1] })
})
test('somebody who joins later finds a free place, and whoever is gone leaves theirs empty', () => {
  const own = done(standAt(world, content, bo, [1, 0]))
  expect(standing(own, [ada, bo, 'new'])).toHaveLength(3)
  expect(new Set(standing(own, [ada, bo, cy, dee, 'new', 'newer']).map(String)).size).toBe(6)
  expect(standing(own, [ada, dee])).toEqual([[0, 0], [2, 0]])
})
test('the player has as many as the wheel has room for, and deletes only their own', () => {
  let it = world
  for (let i = 0; i < OWN_SHAPES; i++) it = done(copyShape(it, content))
  expect(it.march.shapes!.map((s) => s.name)).toEqual(['Our wedge', 'Our wedge 2', 'Our wedge 3'])
  expect(copyShape(it, content)).toMatch(/Delete one first/)
  expect(standAt({ ...it, march: { ...it.march, formation: 'line' } }, content, bo, [2, 2])).toMatch(/Delete one first/)
  expect(typeof standAt(it, content, bo, [2, 2])).toBe('object')
  const less = done(dropShape(it, 'own:3'))
  expect([less.march.formation, less.march.shapes!.map((s) => s.id)]).toEqual(['wedge', ['own:1', 'own:2']])
  expect(dropShape(it, 'wedge')).toBe('this one stays')
})
test('the party walks in it', () => {
  let it = done(standAt(world, content, bo, [1, 3]))
  it = done(standAt(it, content, cy, [3, 0]))
  const start = { ...it, places: { ...it.places } }
  let now: StoryWorld = start
  const order = (o: Parameters<typeof act>[1]) => { const r = act(now, o, deps); if (!r.ok) throw new Error(r.because); now = r.world }
  order({ do: 'form', formation: 'own:1' })
  expect(act(now, { do: 'form', formation: 'own:9' }, deps)).toMatchObject({ ok: false })
  for (let i = 0; i < 55; i++) order({ do: 'steer', who: ada, direction: [0, 1], beats: 1 })
  order({ do: 'pass', beats: 40 })
  const [a, b, c] = [ada, bo, cy].map((id) => now.places[id]!)
  // To the south, the right hand is in the west.
  expect(a!.x - b!.x).toBeCloseTo(3, 0)
  expect(a!.y - c!.y).toBeCloseTo(3, 0)
})
