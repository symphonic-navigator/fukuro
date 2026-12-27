// The scene that shows hills: up the slope, around the cliff, and a fight on it.
import { readFileSync } from 'node:fs'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { act, beginFight, groundOf, lifted, prepare, sceneWorld, type StoryWorld } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { checkScene } from '../src/scene-check.ts'
import { readScene, writeScene } from '../src/scene-file.ts'
import { Library } from '../src/story/library.ts'

const content = loadRules()
const catalog = new Catalog(BASE_ASSETS)
const { footprint, land } = catalog
const read = readScene(readFileSync(new URL('../../../scenes/raven-bluff.yaml', import.meta.url), 'utf8'), content)
if (!read.ok) throw new Error(read.problem)
const scene = lifted(read.scene)
const deps = { scene, ground: groundOf(scene, footprint, land), content }
const play = () => {
  const { state, ids } = prepare(scene, content, { seed: 2 })
  let world: StoryWorld = sceneWorld(deps, { state, ids })
  const id = ids['brana']!
  return {
    get world() { return world },
    go(x: number, y: number, height: number): number {
      const done = act(world, { do: 'go', who: id, to: deps.ground.locate(x, y, height)! }, deps)
      if (!done.ok) throw new Error(done.because)
      world = done.world
      for (let i = 0; i < 1500 && world.walks[id]; i++) { const next = act(world, { do: 'pass', beats: 1 }, deps); if (next.ok) world = next.world }
      return world.places[id]!.height
    },
  }
}
test('one walks up the slope and down again', () => {
  const t = play()
  expect(t.go(13.5, 11.5, 2)).toBeGreaterThan(1)
  expect(t.go(20.5, 7.5, 15)).toBe(15)
  expect(t.go(3.5, 11.5, 0)).toBe(0)
})
test('a fight begins with everybody at the height they stand at', () => {
  const t = play()
  t.go(20.5, 12.5, 15)
  const begun = beginFight(t.world, [t.world.ids['lookout']!], deps)
  if (!begun.ok) throw new Error(begun.reason)
  const { map, positions } = begun.state.encounter!
  const { x, y } = positions[t.world.ids['brana']!]!
  expect(map.heights![`${x},${y}`]).toBe(15)
  expect(map.solid).toContain(`${x},${y}`)
  // 15 feet over five squares go down towards the viewer.
  expect(map.steep!.length).toBeGreaterThan(0)
})
test('the example is fine, and hills do not go with a landscape', () => {
  const game = { content, catalog, library: new Library({}, content), scripts: [], code: { fights: [], shows: [], looks: [] } }
  const faults = (it: typeof scene) => checkScene(it, game, 'raven-bluff').filter((one) => one.severity === 'fault').map((one) => one.line).join('\n')
  expect(faults(read.scene)).toBe('')
  expect(faults({ ...read.scene, land: 'land.cave' })).toContain('brings its own ground')
  expect(readScene(writeScene(read.scene), content)).toEqual(read)
})
