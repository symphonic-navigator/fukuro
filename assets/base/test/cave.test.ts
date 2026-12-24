import { Mesh, Vector3 } from 'three/webgpu'
import { expect, test } from 'vitest'
import { Catalog, type Quality } from '@fukuro/render'
import { battleMap, SceneSchema } from '@fukuro/crpg'
import { BASE_ASSETS } from '../src/index.ts'
import { PLANKS } from '../src/cave/shape.ts'

const catalog = new Catalog(BASE_ASSETS)
const cave = catalog.land('land.cave-lake')!
const [width, height] = cave.size
const scene = SceneSchema.parse({ name: 'cave', size: cave.size, land: cave.id, mood: 'cave' })
const map = battleMap(scene, catalog.footprint, catalog.land)
const closed = new Set([...map.walls, ...map.obstacles])

test('the edge of the cave is closed, so nobody walks out of it', () => {
  for (let x = 0; x < width; x++) for (const y of [0, height - 1]) expect(map.walls).toContain(`${x},${y}`)
  for (let y = 0; y < height; y++) for (const x of [0, width - 1]) expect(map.walls).toContain(`${x},${y}`)
})
test('one can walk from the shore over the jetty to the island, and all around the lake', () => {
  const reached = new Set(['20,21'])
  for (const key of reached) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = `${x + dx},${y + dy}`
      if (!closed.has(next)) reached.add(next)
    }
  }
  for (const plank of PLANKS) expect(reached).toContain(plank.join(','))
  expect(reached).toContain('13,11')
  expect(reached).toContain('26,6')
  const open = width * height - closed.size
  expect(reached.size / open).toBeGreaterThan(0.9)
})
test('one sees across the water but cannot walk on it, and wading is slow', () => {
  expect(cave.blocks(20.5, 12.5)).toBe('movement')
  expect(map.walls).not.toContain('20,12')
  expect(map.difficult.length).toBeGreaterThan(5)
  for (const plank of PLANKS) expect(map.difficult).not.toContain(plank.join(','))
})
test('the jetty is flat and above the water', () => {
  for (const [x, y] of PLANKS) expect(cave.height(x + 0.5, y + 0.5)).toBeGreaterThan(0.1)
})
test('fungi light those who stand near them', () => {
  const [near, far] = [cave.glow!(13.5, 11.2), cave.glow!(23.5, 21.5)]
  expect(Math.max(...near.light)).toBeGreaterThan(Math.max(...far.light))
  expect(Math.max(...near.light)).toBeLessThan(1.2)
  expect(new Vector3(...near.from).length()).toBeCloseTo(1)
})
test.each(['low', 'medium', 'high'] as Quality[])('it is few meshes with sound numbers at quality %s', (quality) => {
  const scape = cave.build(quality)
  let meshes = 0
  scape.object.traverse((child) => {
    if (!(child instanceof Mesh)) return
    meshes++
    for (const name of ['position', 'normal', 'glow', 'toward']) {
      const values = child.geometry.getAttribute(name)?.array as Float32Array | undefined
      if (values) expect(values.every(Number.isFinite), `${name} of mesh ${meshes}`).toBe(true)
    }
  })
  // Rock, floor and lake bed are one shell in three meshes, because floor and bed get by with a cheaper shader.
  expect(meshes).toBeLessThanOrEqual(15)
  scape.dispose()
})
