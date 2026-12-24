import { expect, test } from 'vitest'
import { Vector2 } from 'three/webgpu'
import { Catalog, TableCamera, segmentsClose, type Asset } from '../src/index.ts'

const v = (x: number, y: number) => new Vector2(x, y)
test('segments that cross touch, others keep their distance', () => {
  expect(segmentsClose(v(0, 0), v(4, 4), v(0, 4), v(4, 0))).toBe(0)
  expect(segmentsClose(v(0, 0), v(4, 0), v(0, 3), v(4, 3))).toBe(3)
  expect(segmentsClose(v(0, 0), v(1, 0), v(4, 4), v(4, 4))).toBe(5)
})
test('the camera stays over the table', () => {
  const camera = new TableCamera()
  camera.setBounds([10, 6])
  camera.look(50, -3)
  expect([camera.target.x, camera.target.z]).toEqual([10, 0])
  for (let i = 0; i < 50; i++) camera.zoom(0.5)
  expect(camera.distance).toBe(7)
  camera.rotate(0, 9)
  expect(camera.pitch).toBeLessThan(Math.PI / 2)
})
test('moving the camera to the right moves it to the right on the screen, wherever it looks from', () => {
  for (const yaw of [0, 1, 2.5, 4]) {
    const camera = new TableCamera()
    camera.setBounds([40, 40])
    camera.look(20, 20)
    camera.yaw = yaw
    camera.jump()
    const before = camera.target.clone()
    camera.pan(2, 0)
    const seen = camera.target.clone().project(camera.camera).x - before.project(camera.camera).x
    expect(seen).toBeGreaterThan(0)
  }
})
test('a catalog finds by id and group, and refuses doubles', () => {
  const floor = { id: 'f', name: 'F', group: 'floor', build: () => ({}) } as unknown as Asset
  const catalog = new Catalog([floor])
  expect(catalog.get('f', 'floor')).toBe(floor)
  expect(catalog.get('f', 'prop')).toBeUndefined()
  expect(() => new Catalog([floor], [floor])).toThrow('share an id')
})
