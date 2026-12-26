import { Mesh } from 'three/webgpu'
import { expect, test } from 'vitest'
import { battleMap, SceneSchema } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { BASE_ASSETS } from '../src/index.ts'
import { litAt } from '../src/tavern/light.ts'

const catalog = new Catalog(BASE_ASSETS)
const tavern = catalog.land('land.tavern')!
const [width, height] = tavern.size
const map = battleMap(SceneSchema.parse({ name: 'inn', size: tavern.size, land: tavern.id, mood: 'tavern' }), catalog.footprint, catalog.land)
const closed = new Set([...map.walls, ...map.obstacles])

test('walls close the room, and one can reach every other square, also behind the bar', () => {
  for (let x = 0; x < width; x++) for (const y of [0, height - 1]) expect(map.walls).toContain(`${x},${y}`)
  for (let y = 0; y < height; y++) for (const x of [0, width - 1]) expect(map.walls).toContain(`${x},${y}`)
  const reached = new Set(['12,10'])
  for (const key of reached) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (!closed.has(`${x + dx},${y + dy}`)) reached.add(`${x + dx},${y + dy}`)
  }
  expect(reached.size).toBe(width * height - closed.size)
  expect(reached).toContain('8,2')
})
test('one sees over the bar but does not walk through it', () => {
  expect(tavern.blocks(8, 3.5)).toBe('movement')
  expect(map.obstacles).toContain('8,3')
})
test('it is brighter by the fire, and the bar throws a shadow', () => {
  const [near, far] = [tavern.glow!(17, 3), tavern.glow!(2, 13)]
  expect(near.light[0]).toBeGreaterThan(far.light[0])
  // Behind the bar, on the floor, the lantern in the room does not get down.
  expect(litAt(9, 0.01, 2.7, [0, 1, 0])[1]).toBeLessThan(litAt(9, 0.01, 5, [0, 1, 0])[1])
})
test('moonlight falls through the windows onto the floor', () => {
  const moon = (x: number) => Math.max(...Array.from({ length: 30 }, (_, i) => litAt(x, 0.01, 1.5 + i * 0.1, [0, 1, 0])[2]))
  expect(moon(14.2)).toBeGreaterThan(0.3)
  expect(moon(9)).toBe(0)
})
test('the door to the cellar can be closed, open and broken, and the walls stay as they are', () => {
  const scape = tavern.build('low')
  const corners = () => scape.object.children.map((child) => (child instanceof Mesh ? child.geometry.getAttribute('position').count : 0))
  const seen = tavern.parts!['cellar-door']!.map((state) => { scape.setParts!({ 'cellar-door': state }); return corners() })
  for (const place of corners().keys()) expect(new Set(seen.map((all) => all[place])).size > 1).toBe(place === 4)
  scape.dispose()
}, 30_000)
