// Heroes who are far from the fight run there round by round. Whoever stands beside those who fight waits for the player.
import { change } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { beginFight, groundOf, onTheWay, prepare, SceneSchema, sceneWorld, type Footprint, type RunDeps } from '../src/index.ts'

const content = loadRules()
const footprint = (asset: string): Footprint => ({ blocks: asset.startsWith('wall') ? 'sight' : 'none', x: 0.5, y: 0.5 })
/** A wall from top to bottom with a gap at its lower end. Mira is on the left of it, far from an orc on the right. */
function fight(pell: [number, number], more: object[] = [], mira: [number, number] = [16, 2], friends: object[] = []) {
  const scene = SceneSchema.parse({
    name: 'test', size: [60, 20], walls: [{ asset: 'wall.stone', from: [30.5, 0], to: [30.5, 18], thickness: 1 }],
    creatures: [{ key: 'mira', hero: hero('fighter', 3), at: mira }, { key: 'pell', hero: hero('rogue', 3), at: pell }, { key: 'orc', monster: 'creature.orc', at: [42, 2] }, ...more, ...friends],
  })
  const deps: RunDeps = { scene, ground: groundOf(scene, footprint), content }
  const prepared = prepare(scene, content, { seed: 4 })
  const id = (key: string) => prepared.ids[key]!
  const begun = beginFight(sceneWorld(deps, prepared), ['orc', ...more.map((it) => (it as { key: string }).key)].map(id), deps)
  if (!begun.ok) throw new Error(begun.reason)
  return { state: begun.state, id }
}

describe('a hero runs to the fight without being told', () => {
  it('if a friend fights further away than one comes in a turn', () => {
    const { state, id } = fight([38, 2])
    expect(onTheWay(state, id('mira'), content)).toBe(true)
    expect(onTheWay(state, id('pell'), content)).toBe(false)
  })
  it('but not beside a friend who sees no enemy either', () => {
    const { state, id } = fight([15, 3])
    expect([onTheWay(state, id('mira'), content), onTheWay(state, id('pell'), content)]).toEqual([false, false])
  })
  it('and not after the enemy beside them has fallen and the next one is out of sight', () => {
    const { state, id } = fight([15, 3], [{ key: 'near', monster: 'creature.orc', at: [20, 2] }])
    const { state: after } = change(state, content, (w) => { w.kill(id('near'), id('pell')) })
    expect(onTheWay(after, id('mira'), content)).toBe(false)
  })
  it('and not if the friend who fights can be reached in this turn', () => {
    // Around the end of the wall it is a few squares to Pell. The orc is far up on the other side.
    const { state, id } = fight([32, 17], [], [28, 16])
    expect(onTheWay(state, id('mira'), content)).toBe(false)
  })
  it('it is the way that counts, not the distance through a wall', () => {
    const { state, id } = fight([32, 2], [], [28, 2])
    expect(onTheWay(state, id('mira'), content)).toBe(true)
  })
  it('and not beside an archer who has just shot, though the next enemy is out of sight', () => {
    // Pell and the orc are far away behind the wall. Ash has shot somebody on this side of it.
    const { state, id } = fight([38, 2], [], [16, 2], [{ key: 'ash', hero: hero('rogue', 3), at: [15, 3] }])
    expect(onTheWay(state, id('mira'), content)).toBe(true)
    expect(onTheWay(state, id('mira'), content, [id('ash')])).toBe(false)
  })
  it('only whoever is cut off: not if they see the friend who fights, however far away', () => {
    // The gap is at the lower end of the wall. Pell stands in it, and the orc around the corner.
    const { state, id } = fight([32, 19], [{ key: 'near', monster: 'creature.orc', at: [34, 10] }], [2, 19])
    expect(onTheWay(state, id('mira'), content)).toBe(false)
  })
})
