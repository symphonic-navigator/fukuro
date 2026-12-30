// Hills in a scene: walking, standing on them, and fighting on them.
import { cutSquares, findWay, sees, squareKey } from '@fukuro/world'
import { expect, it } from 'vitest'
import { drawPicture, Atlas, groundHeight, groundOf, joined, landOfScene, lifted, SceneSchema, standIn, statesOf, surrounded, type Scene } from '../src/index.ts'
import { hero, loadRules } from '@fukuro/rules-data/node'

const footprint = (asset: string) => ({ blocks: asset === 'wall.stone' ? 'sight' : 'none', x: 0.3, y: 0.3 }) as const
/** Up from the left between 4 and 8, flat from 8 to 14, a cliff on the right. */
const hill = SceneSchema.parse({
  name: 'The hill', size: [20, 12], floor: 'floor.meadow', difficult: ['6,6'],
  hills: [{ at: [9, 6], size: [10, 12], height: 10, slope: [0, 0, 4, 0] }],
  creatures: [{ key: 'brana', hero: hero('fighter', 2), at: [1, 6] }, { key: 'crow', monster: 'creature.goblin', at: [10, 6] }, { key: 'low', monster: 'creature.goblin', at: [10, 2], height: 0 }],
  props: [{ asset: 'prop.rock', at: [6, 3] }], objects: [{ kind: 'door', key: 'gate', from: [12, 4], to: [12, 6] }],
  walls: [{ asset: 'wall.stone', from: [4.5, 1.5], to: [9.5, 1.5] }], patrols: [{ key: 'round', who: ['crow'], points: [{ at: [10, 6] }, { at: [2, 6] }] }],
  places: [{ key: 'edge', means: ['shoot'], at: [13.5, 6] }], floors: [{ at: [16.5, 6], size: [5, 2], height: 10 }],
})
const NOW = { objects: statesOf(hill) }

it('whatever has no height of its own stands on the hill', () => {
  const up = lifted(hill)
  expect(up.creatures.map((c) => c.height)).toEqual([undefined, 10, 0])
  expect([up.props[0]!.height, up.objects[0]!.height, up.places[0]!.height]).toEqual([5, 10, 10])
  expect(up.patrols[0]!.points.map((p) => p.height)).toEqual([10, undefined])
  expect([up.walls, up.floors, up.hills]).toEqual([hill.walls, hill.floors, hill.hills])
  expect(lifted(up)).toBe(up)
  expect(joined(hill, () => null)).toBe(up)
  // The file stays as it is, and a flat scene is not touched at all.
  expect(hill.creatures[1]!.height).toBeUndefined()
  const flat = SceneSchema.parse({ name: 'Flat', size: [8, 8] })
  expect([lifted(flat), landOfScene(flat)]).toEqual([flat, undefined])
})
it('the party walks up the slope, and from the top over a bridge', () => {
  const ground = groundOf(lifted(hill), footprint)
  const [low, high] = [standIn(ground, { at: [1, 6] }), standIn(ground, lifted(hill).creatures[1]!)]
  expect(ground.heightAt(high)).toBe(10)
  expect(findWay(ground, low, high, NOW)!.cost).toBeGreaterThanOrEqual(9)
  // The floor at 10 feet meets the top of the cliff.
  expect(findWay(ground, high, standIn(ground, { at: [17, 6], height: 10 }), { objects: { gate: 'open' } })).not.toBeNull()
  // Below it one is cut off: nobody walks down a cliff.
  expect(findWay(ground, high, standIn(ground, { at: [17, 10] }), NOW)).toBeNull()
})
it('rough ground and walls follow the slope', () => {
  const ground = groundOf(hill, footprint)
  const { map } = cutSquares(ground, NOW)
  expect(map.difficult).toEqual(['6,6'])
  expect(map.walls).toEqual(expect.arrayContaining([squareKey(4, 1), squareKey(9, 1)]))
  // 10 feet above the ground at each end, and nobody looks through it from the top of the hill.
  expect(sees(ground, standIn(ground, { at: [8, 3] }), standIn(ground, { at: [8, 0] }), NOW)).toBe('blocked')
})
it('hills go along with their region, and reach over its edge', () => {
  const files: Record<string, Scene> = {
    hill, cave: SceneSchema.parse({ name: 'Cave', size: [10, 12], land: 'land.cave' }),
    field: SceneSchema.parse({ name: 'Field', size: [10, 12], floor: 'floor.meadow' }),
    all: SceneSchema.parse({ name: 'All', size: [40, 12], floor: 'floor.meadow', regions: [{ scene: 'cave', at: [0, 0] }, { scene: 'hill', at: [10, 0] }, { scene: 'field', at: [30, 0] }], hills: [{ at: [30, 6], size: [6, 4], height: 4, slope: 1 }, { at: [10, 6], size: [6, 4], height: 4, slope: 1 }] }),
  }
  const find = (file: string) => files[file] ?? null
  const all = joined(files['all']!, find)
  const height = groundHeight(all)
  expect([height(20, 6), height(30.5, 6), height(29.5, 6)]).toEqual([10, 4, 4])
  // A landscape has its own ground.
  expect([height(9, 6), height(11, 6)]).toEqual([0, 4])
  expect(JSON.parse(landOfScene(all)!.slice('joined '.length)).hills).toHaveLength(3)
  // Whoever builds the field sees what reaches into it.
  const { scene } = surrounded(files['field']!, 'field', files['all']!, find)
  expect(groundHeight(scene)(0.5, 6)).toBe(4)
})
it('the map shows how high it is, and where the cliffs are', () => {
  const up = lifted({ ...hill, floors: [] })
  const picture = drawPicture(new Atlas(up, groundOf(up, footprint), loadRules(), footprint), { storey: 0 })
  expect(picture).toContain('x1="14" y1="6" x2="14" y2="7" stroke="#d8b98a"')
  expect(picture).not.toContain('x1="6" y1="6" x2="6" y2="7" stroke="#d8b98a"')
})

it('a landscape that says how high it rises is walked up, and dropped from', () => {
  // A ramp from 0 to 10 feet between 4 and 12, a ledge, and a drop at 16. A floor over the low ground behind it has a hatch.
  const rise = (x: number) => (x > 16 ? 0 : Math.min(10, Math.max(0, (x - 4) * 1.25)))
  const land = { blocks: () => 'none' as const, rough: () => false, rise }
  const scene = SceneSchema.parse({ name: 'Ledge', size: [24, 8], land: 'land.ledge', floors: [{ at: [18, 4], size: [4, 4], height: 10 }], objects: [{ kind: 'trapdoor', key: 'hatch', at: [18, 4], size: [2, 2], height: 10, state: 'closed' }] })
  const ground = groundOf(scene, footprint, () => land)
  const at = (x: number, height?: number) => ground.heightAt(standIn(ground, { at: [x, 4], height }))
  expect([at(1), at(14), at(20)]).toEqual([0, 10, 0])
  expect(findWay(ground, standIn(ground, { at: [1, 4] }), standIn(ground, { at: [14, 4] }), NOW)).not.toBeNull()
  // The same without `rise` is flat.
  const flat = groundOf(SceneSchema.parse({ name: 'Flat', size: [24, 8], land: 'land.flat' }), footprint, () => ({ blocks: land.blocks, rough: land.rough }))
  expect(flat.heightAt(standIn(flat, { at: [14, 4] }))).toBe(0)
  // Both floors are there, one above the other.
  expect([at(19, 0), at(19, 10)]).toEqual([0, 10])
})
