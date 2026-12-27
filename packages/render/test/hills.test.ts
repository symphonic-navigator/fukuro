import type { Hill } from '@fukuro/world'
import { expect, test } from 'vitest'
import { Box3, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu'
import { hillsIn } from '../src/hills.ts'

const [ground, rock] = [new MeshBasicMaterial(), new MeshBasicMaterial()]
/** 10 feet are 2 units high. Up from the left over four squares, cliffs elsewhere. */
const bluff: Hill = { at: [12, 6], size: [8, 8], height: 10, slope: [0, 0, 4, 0] }

test('only the hill is made of many pieces', () => {
  const { meshes, flat } = hillsIn([bluff], [0, 0, 40, 12], ground, () => rock)
  expect(flat.reduce((sum, { size }) => sum + size[0] * size[1], 0)).toBe(40 * 12 - 64)
  expect(flat.length).toBeLessThan(6)
  const box = meshes.reduce((all, mesh) => all.union(new Box3().setFromObject(mesh)), new Box3())
  expect([box.min.toArray(), box.max.toArray()]).toEqual([[8, 0, 2], [16, 2, 10]])
  const triangles = meshes.reduce((sum, mesh) => sum + mesh.geometry.index!.count / 3, 0)
  expect(triangles).toBeLessThan(64 * 32)
})
test('one looks at it from above, and cliffs are of rock', () => {
  const { meshes } = hillsIn([bluff], [0, 0, 40, 12], ground, () => rock)
  for (const mesh of meshes) mesh.updateMatrixWorld()
  const hit = (from: Vector3, to: Vector3) => new Raycaster(from, to.normalize()).intersectObjects(meshes)[0]
  const top = hit(new Vector3(14.4, 9, 6.1), new Vector3(0, -1, 0))!
  expect([top.point.y, (top.object as (typeof meshes)[number]).material]).toEqual([2, ground])
  expect(hit(new Vector3(10, 9, 6.1), new Vector3(0, -1, 0))!.point.y).toBeCloseTo(1)
  const side = hit(new Vector3(20, 1, 6.1), new Vector3(-1, 0, 0))!
  expect((side.object as (typeof meshes)[number]).material).toBe(rock)
  expect(side.point.x).toBeGreaterThan(15.7)
})
test('without hills nothing changes, and two halves fit together', () => {
  expect(hillsIn([], [3, 0, 10, 5], ground, () => rock)).toEqual({ meshes: [], flat: [{ at: [3, 0], size: [7, 5] }] })
  const at = (part: [number, number, number, number]) => new Set(hillsIn([bluff], part, ground, () => rock).meshes.flatMap(({ geometry }) => { const p = geometry.getAttribute('position'); return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]) }).filter(([x]) => x === 10).map((it) => it.join()))
  expect(at([0, 0, 10, 12])).toEqual(at([10, 0, 40, 12]))
})
