// The scene that shows sneaking, patrols, an ambush and three sides, played with the sizes and lamps of the real assets.
import { readFileSync } from 'node:fs'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { act, beginFight, fightRound, groundOf, prepare, sceneFaults, sceneWorld, type Order, type RunEvent, type StoryWorld } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { currentActor, execute, look } from '@fukuro/rules'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { readScene } from '../src/scene-file.ts'

const content = loadRules()
const { footprint, land } = new Catalog(BASE_ASSETS)
const read = readScene(readFileSync(new URL('../../../scenes/night-at-the-well.yaml', import.meta.url), 'utf8'), content)
if (!read.ok) throw new Error(read.problem)
const { scene } = read
const ground = groundOf(scene, footprint, land)
const deps = { scene, ground, content }
function play(seed = 2) {
  const { state, ids } = prepare(scene, content, { seed })
  let world: StoryWorld = sceneWorld(deps, { state, ids })
  let events: RunEvent[] = []
  const order = (it: Order): string | null => { const done = act(world, it, deps); if (!done.ok) return done.because; world = done.world; events.push(...done.events); return null }
  return {
    ids, order, events, get world() { return world }, set world(w) { world = w },
    /** Walks until somebody has noticed something, or until the end of the way. */
    go(who: string, x: number, y: number) {
      expect(order({ do: 'go', who: ids[who]!, to: ground.locate(x, y, 0)! })).toBeNull()
      for (let i = 0; i < 2500 && world.walks[ids[who]!] && !events.some((e) => e.type === 'noticed'); i++) order({ do: 'pass', beats: 1 })
    },
  }
}
test('the scene makes sense', () => expect(sceneFaults(scene, ground)).toEqual([]))
test('the straight way to the gate leads into an ambush', () => {
  const t = play()
  t.go('pell', 11, 11)
  expect(t.events.find((e) => e.type === 'noticed')).toMatchObject({ by: expect.stringMatching(/lookout/), ambush: true })
})
test('one rogue alone comes to the hole in the fence without being seen', () => {
  const t = play()
  for (const who of ['brana', 'dagna', 'iselin']) t.order({ do: 'stay', who: t.ids[who]!, on: true })
  t.order({ do: 'sneak', who: t.ids['pell']!, on: true })
  t.go('pell', 16, 24)
  t.go('pell', 24.5, 22)
  expect(t.events.filter((e) => e.type === 'noticed')).toEqual([])
  expect(t.world.places[t.ids['pell']!]!.y).toBeCloseTo(22, 0)
})
test('the alarm: the raiders come out of the hut, and the dead come through the gate', () => {
  const t = play()
  // Beside the well, in the middle of the camp.
  t.world = { ...t.world, places: { ...t.world.places, [t.ids['pell']!]: { x: 26, y: 13, layer: 0, height: 0, facing: 0 } } }
  const begun = beginFight(t.world, [t.ids['r2']!], deps, { first: t.ids['pell']! })
  if (!begun.ok) throw new Error(begun.reason)
  let [{ state }, world] = [begun, begun.world]
  expect(world.brawl!.coming).toEqual(expect.arrayContaining([t.ids['chief'], t.ids['gh1']]))
  const joined = () => t.ids['chief']! in state.encounter!.positions
  for (let round = 0; round < 6 && !joined(); round++) {
    const now = state.encounter!.round
    while (state.encounter!.round === now) { const r = execute(state, { type: 'end-turn', actor: currentActor(state.encounter!)! }, content); if (r.status !== 'done') throw new Error('stuck'); state = r.state }
    const next = fightRound(world, state, deps)
    world = next.world
    for (const c of next.commands) { const r = execute(state, c, content); if (r.status !== 'done') throw new Error(JSON.stringify(r)); state = r.state }
  }
  expect(joined()).toBe(true)
  expect(world.objects['hut']).toBe('open')
  expect(look(state, content, (w) => [w.isAlly(t.ids['pell']!, t.ids['r2']!), w.isAlly(t.ids['r2']!, t.ids['chief']!), w.isAlly(t.ids['pell']!, t.ids['chief']!)])).toEqual([false, true, false])
})
