// The party splits up: everybody walks on their own, and comes together again.
import { describe, expect, it } from 'vitest'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { act, groupOf, groundOf, isBeside, prepare, SceneSchema, sceneWorld, travellers, type Footprint, type Order, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const footprint = (asset: string): Footprint => ({ blocks: asset.startsWith('wall') ? 'sight' : 'none', x: 0.5, y: 0.5 })
const four = ['a', 'b', 'c', 'd'].map((key, i) => ({ key, hero: hero('fighter', 1), at: [1.5 + (i % 2), 1.5 + Math.floor(i / 2)] }))
function play(raw: object = {}) {
  const scene = SceneSchema.parse({ name: 'test', size: [30, 30], creatures: four, ...raw })
  const ground = groundOf(scene, footprint)
  const deps = { scene, ground, content }
  const prepared = prepare(scene, content, { seed: 4 })
  let world: StoryWorld = sceneWorld(deps, prepared)
  const id = (key: string) => prepared.ids[key]!
  const order = (it: Order) => {
    const done = act(world, it, deps)
    if (!done.ok) throw new Error(done.because)
    world = done.world
  }
  return {
    id, order, deps, get world() { return world }, set world(next) { world = next },
    pass: (beats: number) => order({ do: 'pass', beats }),
    go(who: string, x: number, y: number, beats = 0) { order({ do: 'go', who: id(who), to: ground.locate(x, y, 0)! }); order({ do: 'pass', beats }) },
    at: (key: string) => world.places[id(key)]!,
    far: (a: string, b: string) => Math.hypot(world.places[id(a)]!.x - world.places[id(b)]!.x, world.places[id(a)]!.y - world.places[id(b)]!.y),
  }
}
const where = (t: ReturnType<typeof play>, ...keys: string[]) => keys.map((key) => [t.at(key).x, t.at(key).y])

describe('a party that has split up', () => {
  it('nobody goes along, by click and by hand', () => {
    const t = play()
    t.order({ do: 'split' })
    const before = where(t, 'b', 'c', 'd')
    t.go('a', 12, 12, 150)
    t.order({ do: 'steer', who: t.id('a'), direction: [1, 0], beats: 30 })
    expect(t.at('a').x).toBeGreaterThan(15)
    expect(where(t, 'b', 'c', 'd')).toEqual(before)
  })
  it('two of them walk at the same time, each to a place of their own', () => {
    const t = play()
    t.order({ do: 'split' })
    t.go('a', 20, 3)
    t.pass(10)
    t.go('b', 3, 20)
    t.pass(200)
    expect([Math.round(t.at('a').x), Math.round(t.at('b').y)]).toEqual([20, 20])
  })
  it('the first one goes on while another one is led by hand', () => {
    const t = play()
    t.order({ do: 'split' })
    t.go('a', 20, 3, 5)
    t.order({ do: 'steer', who: t.id('b'), direction: [0, 1], beats: 120 })
    expect(t.at('a').x).toBeCloseTo(20, 0)
    expect(t.at('b').y).toBeGreaterThan(20)
  })
  it('nobody stops where somebody else of them stands', () => {
    const t = play()
    t.order({ do: 'split' })
    t.go('a', 15, 15, 200)
    t.go('b', 15, 15, 200)
    expect(t.far('a', 'b')).toBeGreaterThan(0.7)
  })
  it('comes together again around whoever calls, even if nobody has taken a step', () => {
    const t = play()
    t.order({ do: 'split' })
    t.go('c', 20, 20, 300)
    t.order({ do: 'join', who: t.id('c') })
    t.pass(300)
    expect(t.at('c').x).toBeCloseTo(20, 0)
    for (const key of ['a', 'b', 'd']) expect(t.far(key, 'c')).toBeLessThan(4)
  })
})

describe('one of them on their own', () => {
  it('takes nobody along, and the others stand still', () => {
    const t = play()
    t.go('a', 6, 6, 100)
    t.order({ do: 'stay', who: t.id('a'), on: true })
    const before = where(t, 'b', 'c', 'd')
    t.order({ do: 'steer', who: t.id('a'), direction: [1, 0], beats: 60 })
    expect(t.at('a').x).toBeGreaterThan(15)
    expect(where(t, 'b', 'c', 'd')).toEqual(before)
  })
  it('the others go on walking together, while the one alone is led somewhere else', () => {
    const t = play()
    t.order({ do: 'stay', who: t.id('d'), on: true })
    t.go('a', 20, 3, 10)
    t.order({ do: 'steer', who: t.id('d'), direction: [0, 1], beats: 200 })
    expect(t.at('a').x).toBeCloseTo(20, 0)
    for (const key of ['b', 'c']) expect(t.far(key, 'a')).toBeLessThan(4)
    expect(t.at('d').y).toBeGreaterThan(20)
  })
  it('goes back to the others, who wait for them', () => {
    const t = play()
    t.order({ do: 'stay', who: t.id('d'), on: true })
    t.go('d', 20, 20, 300)
    const before = where(t, 'a')
    t.order({ do: 'stay', who: t.id('d'), on: false })
    t.pass(300)
    expect(where(t, 'a')).toEqual(before)
    expect(t.far('d', 'a')).toBeLessThan(4)
  })
  it('knows who belongs together', () => {
    const t = play()
    t.order({ do: 'stay', who: t.id('d'), on: true })
    expect(groupOf(t.world, content, t.id('d'))).toEqual([t.id('d')])
    expect([...groupOf(t.world, content, t.id('b'))].sort()).toEqual(['a', 'b', 'c'].map(t.id).sort())
  })
  it('leaves the place alone, and rests alone if the others are far away', () => {
    const t = play()
    t.order({ do: 'stay', who: t.id('d'), on: true })
    t.go('d', 20, 20, 300)
    expect(travellers(t.world, content)).toEqual([t.id('d')])
    expect(isBeside(t.world, t.deps, t.id('a'))).toBe(false)
  })
  it('their animal goes with them, and not with the others', () => {
    const t = play()
    t.world = { ...t.world, game: { ...t.world.game, party: t.world.game.party.filter((m) => m.creature !== t.id('c')), creatures: { ...t.world.game.creatures, [t.id('c')]: { ...t.world.game.creatures[t.id('c')]!, link: { to: t.id('d') } as never } } } }
    t.order({ do: 'stay', who: t.id('d'), on: true })
    t.go('a', 20, 3, 200)
    expect(t.far('c', 'a')).toBeGreaterThan(10)
    t.order({ do: 'steer', who: t.id('d'), direction: [0, 1], beats: 100 })
    t.pass(60)
    expect(t.far('c', 'd')).toBeLessThan(4)
  })
})
