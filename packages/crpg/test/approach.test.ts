// A few steps before a charge. In a round of surprise it goes as far as the speed (Core Rulebook p. 198): 30 feet for this fighter.
import { expect, it } from 'vitest'
import { chargePath, look } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { approach, groundOf, momentOf, prepare, SceneSchema, sceneWorld, type Footprint, type RunDeps } from '../src/index.ts'

const content = loadRules()
const footprint = (asset: string): Footprint => ({ blocks: asset === 'wall' ? 'sight' : 'none', x: 0.5, y: 0.5 })
/** The goblin looks at `looks`; the fighter stands at 2,10. */
function field(at: [number, number], looks: [number, number], more: object = {}, settings: RunDeps['settings'] = {}) {
  const scene = SceneSchema.parse({ name: 'T', size: [60, 20], creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [2, 10] }, { key: 'pell', hero: hero('rogue', 5), at: [1, 12] }, { key: 'gob', monster: 'creature.goblin', at, looks }], ...more })
  const deps: RunDeps = { scene, ground: groundOf(scene, footprint), content, settings }
  const made = prepare(scene, content, { seed: 4 })
  return { world: sceneWorld(deps, made), deps, me: made.ids['mira']!, pell: made.ids['pell']!, gob: made.ids['gob']! }
}
const runs = ({ deps, me, gob }: ReturnType<typeof field>, world: Parameters<typeof momentOf>[0]) => look(momentOf(world, deps, me, { short: true })!, content, (w) => chargePath(w, me, gob))

it('goes as few steps as it takes behind their back, alone, and nothing of it is kept', () => {
  const f = field([14, 10], [30, 10])
  const before = JSON.stringify(f.world)
  expect(runs(f, f.world)).toBeTypeOf('string')
  const found = approach(f.world, f.deps, f.me, f.gob)!
  // 55 feet to run from here, and 30 are possible.
  expect(found.feet).toBe(25)
  expect(Array.isArray(runs(f, found.world))).toBe(true)
  expect([found.world.notices, found.world.places[f.pell], found.world.march.alone]).toEqual([{}, f.world.places[f.pell], []])
  expect(JSON.stringify(f.world)).toBe(before)
})
it('there is none under the eyes of somebody', () => {
  const f = field([14, 10], [2, 10])
  expect(approach(f.world, f.deps, f.me, f.gob)).toBeNull()
})
it('where enemies need a moment to be sure, a step or two is too quick for them, and a long way is not', () => {
  const slow = { sure: 2.2 }
  const near = field([10, 10], [2, 10], {}, slow)
  expect(approach(near.world, near.deps, near.me, near.gob)?.feet).toBe(5)
  const far = field([16, 10], [2, 10], {}, { sure: 1.2 })
  expect(approach(far.world, far.deps, far.me, far.gob)).toBeNull()
})
it('nobody else may notice it either', () => {
  const f = field([14, 10], [30, 10])
  const other = field([14, 10], [30, 10], { creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [2, 10] }, { key: 'pell', hero: hero('rogue', 5), at: [1, 12] }, { key: 'gob', monster: 'creature.goblin', at: [14, 10], looks: [30, 10] }, { key: 'guard', monster: 'creature.goblin', at: [16, 10], looks: [2, 10] }] })
  expect([approach(f.world, f.deps, f.me, f.gob) === null, approach(other.world, other.deps, other.me, other.gob) === null]).toEqual([false, true])
})
it('whoever stands beside them does not step back for it', () => {
  const f = field([3, 10], [30, 10])
  expect(approach(f.world, f.deps, f.me, f.gob)).toBeNull()
})
