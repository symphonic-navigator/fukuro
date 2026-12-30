// From which side somebody is shown: not with a barrel before their legs.
import { BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Sprite, Vector3 } from 'three/webgpu'
import { expect, it } from 'vitest'
import { openSide } from '../src/sides.ts'

const box = (x: number, z: number, high = 0.7, wide = 0.8) => {
  const mesh = new Mesh(new BoxGeometry(wide, high, wide), new MeshBasicMaterial({ side: DoubleSide }))
  mesh.position.set(x, high / 2, z)
  mesh.updateMatrixWorld()
  return mesh
}
const look = { at: new Vector3(0, 0, 0), tall: 1.15, reach: 3.8, eye: 0.8 }
const [front, right, back] = [0, Math.PI / 2, Math.PI]
it('stays where it is as long as nothing is in the way', () => {
  expect(openSide([], look, [front, right])).toBe(front)
  expect(openSide([box(0, -1)], look, [front, right])).toBe(front)
})
it('goes around a barrel before the legs', () => {
  expect(openSide([box(0, 1)], look, [front, right])).toBe(right)
})
it('takes the side with the least in the way when all are closed', () => {
  expect(openSide([box(0, 2, 3, 2), box(1.5, 0)], look, [front, right])).toBe(right)
  expect(openSide([box(0, 2, 3, 2), box(2.5, 0, 3, 2), box(0, -2, 3, 2)], look, [front, right, back])).toBe(front)
})
it('looks through glows, smoke and water', () => {
  const water = box(0, 1)
  water.material.depthWrite = false
  expect(openSide([new Group().add(water, new Sprite())], look, [front, right])).toBe(front)
})
