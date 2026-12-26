// The scene that shows walking on floors: over the bridge and below it, up to the roof, through the hatch, the gate and the lever.
import { readFileSync } from 'node:fs'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { act, beginFight, groundOf, inTouch, prepare, sceneWorld, type Order, type StoryWorld } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { readScene } from '../src/scene-file.ts'

const content = loadRules()
const { footprint, land } = new Catalog(BASE_ASSETS)
const read = readScene(readFileSync(new URL('../../../scenes/old-watchtower.yaml', import.meta.url), 'utf8'), content)
if (!read.ok) throw new Error(read.problem)
const { scene } = read
const ground = groundOf(scene, footprint, land)
const deps = { scene, ground, content }
function play() {
  const { state, ids } = prepare(scene, content, { seed: 2 })
  let world: StoryWorld = sceneWorld(deps, { state, ids })
  const id = ids['brana']!
  const order = (it: Order): string | null => { const done = act(world, it, deps); if (!done.ok) return done.because; world = done.world; return null }
  return {
    id, order, get world() { return world },
    /** Walks there and says how high the way led. */
    go(x: number, y: number, height = 0): number {
      expect(order({ do: 'go', who: id, to: ground.locate(x, y, height)! }), `${x} ${y} ${height}`).toBeNull()
      let top = -Infinity
      for (let i = 0; i < 1500 && world.walks[id]; i++) { order({ do: 'pass', beats: 1 }); top = Math.max(top, world.places[id]!.height) }
      expect(world.places[id]!.height).toBeCloseTo(height)
      expect(Math.hypot(world.places[id]!.x - x, world.places[id]!.y - y)).toBeLessThan(1.6)
      return top
    },
  }
}
test('below the bridge, and over it', () => {
  const t = play()
  expect(t.go(12, 12)).toBe(0)
  expect(t.go(12, 8, 10)).toBe(10)
})
test('whoever is shut in takes no part in a fight', () => {
  const t = play()
  const [goblin, skeleton] = ['g1', 'sk'].map((key) => t.world.ids[key]!)
  expect(inTouch(t.world, deps, skeleton!)).toBe(false)
  t.go(9, 15)
  expect(inTouch(t.world, deps, goblin!)).toBe(true)
  const begun = beginFight(t.world, [goblin!], deps)
  if (!begun.ok) throw new Error(begun.reason)
  expect(begun.state.encounter!.order.length).toBe(4 + 3)
})
test('up to the roof by the stairs, and the lever there opens the strongroom', () => {
  const t = play()
  expect(t.order({ do: 'go', who: t.id, to: ground.locate(14, 18, 0)! })).toBe('there is no way')
  t.go(20, 7, 20)
  t.go(18, 6.3, 20)
  expect(t.order({ do: 'use', who: t.id, object: 'lever', how: 'pull' })).toBeNull()
  expect(t.world.objects['strongroom']).toBe('open')
  t.go(14, 18)
  expect(t.world.objects['gate']).toBe('open')
})
test('through the hatch and up the ladder', () => {
  const t = play()
  t.go(17.5, 8.25, 10)
  expect(t.order({ do: 'use', who: t.id, object: 'hatch', how: 'open' })).toBeNull()
  expect(t.order({ do: 'use', who: t.id, object: 'hatch', how: 'jump' })).toBeNull()
  expect(t.world.places[t.id]!.height).toBe(0)
  t.go(20.6, 8.25, 10)
})
