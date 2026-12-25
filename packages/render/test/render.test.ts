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
test('in a fight the camera keeps one angle, turns all the way round and zooms between two limits', () => {
  const camera = new TableCamera()
  camera.setBounds([60, 60])
  camera.rotate(0, 0.5)
  camera.setLimits({ near: 5, far: 24, pitch: 0.8 })
  expect(camera.pitch).toBe(0.8)
  camera.rotate(9, 0.4)
  expect(camera.pitch).toBe(0.8)
  expect(camera.yaw).toBeCloseTo(Math.PI / 4 - 9)
  for (let i = 0; i < 50; i++) camera.zoom(2)
  expect(camera.distance).toBe(24)
  camera.setPicture(1600, 900, { left: 0, right: 0, top: 0, bottom: 0 })
  camera.frame([60, 60])
  expect(camera.distance).toBe(24)
  for (let i = 0; i < 50; i++) camera.zoom(0.5)
  expect(camera.distance).toBe(5)
  camera.setLimits({ near: 7, far: 80 })
  camera.rotate(0, 0.2)
  expect([camera.distance, camera.pitch]).toEqual([7, 1])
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
