// The scene in which four kinds of enemies show what they are like, played with the sizes of the real assets.
import { readFileSync } from 'node:fs'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { beginFight, groundOf, mannerFaults, playOut, prepare, sceneFaults, sceneWorld, tableOf, type RunDeps, type StoryWorld } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { look, type GameState } from '@fukuro/rules'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { readScene } from '../src/scene-file.ts'

const content = loadRules()
const { footprint, land } = new Catalog(BASE_ASSETS)
const read = readScene(readFileSync(new URL('../../../scenes/four-camps.yaml', import.meta.url), 'utf8'), content)
if (!read.ok) throw new Error(read.problem)
const { scene } = read
const ground = groundOf(scene, footprint, land)
const deps: RunDeps = { scene, ground, content }
const CAMPS: Record<string, [number, number]> = { gang: [13, 46], pack: [65, 45], walkers: [12, 14], grey: [64, 12] }
/** The party stands in front of a camp, and everybody thinks for themselves. */
function fight(camp: string, seed = 3, edit: (world: StoryWorld, ids: Record<string, string>) => void = () => {}) {
  const { state, ids } = prepare(scene, content, { seed })
  const world = sceneWorld(deps, { state, ids })
  const [x, y] = CAMPS[camp]!
  for (const [i, key] of ['brana', 'pell', 'dagna', 'iselin'].entries()) world.places[ids[key]!] = { x: x + (i % 2) + 0.5, y: y + Math.floor(i / 2) + 0.5, layer: 0, height: 0, facing: 0 }
  edit(world, ids)
  const begun = beginFight(world, [ids[scene.groups.find((g) => g.key === camp)!.members[0]!]!], deps)
  if (!begun.ok) throw new Error(begun.reason)
  return { ids, begun, table: tableOf(scene, ids, content) }
}
const has = (state: GameState, ids: Record<string, string>, keys: string[]) => keys.map((k) => state.encounter!.gone.includes(ids[k]!))

test('the scene makes sense', () => expect([...sceneFaults(scene, ground), ...mannerFaults(scene, content)]).toEqual([]))
test('every camp fights alone', () => {
  for (const camp of Object.keys(CAMPS)) {
    const { ids, begun } = fight(camp)
    const others = [...Object.keys(begun.state.encounter!.positions), ...begun.world.brawl!.coming].map((id) => Object.keys(ids).find((k) => ids[k] === id)!).filter((k) => !['brana', 'pell', 'dagna', 'iselin'].includes(k))
    expect(others.sort(), camp).toEqual([...scene.groups.find((g) => g.key === camp)!.members].sort())
  }
})
test('bandits run or beg when it goes badly, wolves and walkers never do', () => {
  let [left, brave] = [0, 0]
  for (const seed of [1, 2, 3]) {
    const { ids, begun, table } = fight('gang', seed)
    const end = playOut(begun.state, content, { table })
    if (end.winner === 'heroes') left += has(end.state, ids, ['scar', 'b1', 'b2', 'b3', 'b4']).filter(Boolean).length
    for (const camp of ['pack', 'walkers']) { const f = fight(camp, seed); brave += playOut(f.begun.state, content, { table: f.table }).state.encounter!.gone.filter((id) => !['brana', 'pell', 'dagna', 'iselin'].includes(id)).length }
  }
  expect(left).toBeGreaterThan(2)
  expect(brave).toBe(0)
}, 60_000)
test('the Reader throws fire until it sees that a cloak eats it', () => {
  const { ids, begun, table } = fight('grey', 6, (world, ids) => {
    // Only Brana, with the cloak around her.
    for (const key of ['pell', 'dagna', 'iselin']) delete world.places[ids[key]!]
    const cloak = Object.values(world.game.items).find((i) => i.base === 'item.salamander-cloak')!
    world.game = structuredClone(world.game)
    world.game.items[cloak.id]!.where = { at: 'worn', creature: ids['brana']!, slot: 'cloak' }
  })
  expect(look(begun.state, content, (w) => w.rule(ids['brana']!, 'immune.fire'))).toBe(true)
  const cast: string[] = []
  playOut(begun.state, content, { table, onStep: (_s, command) => { if (command.type === 'cast' && command.actor === ids['reader']) cast.push(command.spell) } })
  expect(cast.slice(0, 4).filter((s) => /fireball|scorching|burning/.test(s)).length).toBeLessThanOrEqual(1)
  expect(cast.length).toBeGreaterThan(0)
}, 30_000)
