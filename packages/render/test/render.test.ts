import { expect, test } from 'vitest'
import { Vector2 } from 'three/webgpu'
import { Catalog, TableCamera, isBehind, segmentsClose, type Asset } from '../src/index.ts'

const v = (x: number, y: number) => new Vector2(x, y)
test('segments that cross touch, others keep their distance', () => {
  expect(segmentsClose(v(0, 0), v(4, 4), v(0, 4), v(4, 0))).toBe(0)
  expect(segmentsClose(v(0, 0), v(4, 0), v(0, 3), v(4, 3))).toBe(3)
  expect(segmentsClose(v(0, 0), v(1, 0), v(4, 4), v(4, 4))).toBe(5)
})
test('a wall somebody stands in front of hides nobody, however close they are', () => {
  const door = [v(19.5, 9.5), v(19.5, 10.5), 0.1] as const
  // Seen from inside the room, right at the door.
  expect(isBehind(v(19.3, 10), v(10, 4), ...door)).toBe(true)
  // As close to a thick wall as anybody gets.
  expect(isBehind(v(18.998, 10.7), v(10, 8), v(19.5, 9.5), v(19.5, 10.5), 0.5)).toBe(true)
  // Somebody on the other side of it is hidden, and so is one who stands in the doorway.
  expect(isBehind(v(19.8, 10), v(10, 4), ...door)).toBe(false)
  expect(isBehind(v(19.45, 10), v(10, 4), ...door)).toBe(false)
  // The camera is outside.
  expect(isBehind(v(19.3, 10), v(28, 12), ...door)).toBe(false)
})
test('what the camera looks at can be higher for a while', () => {
  const camera = new TableCamera()
  const back = camera.push()
  camera.jump()
  const before = camera.camera.position.y
  camera.raise = 0.5
  camera.jump()
  expect(camera.camera.position.y).toBeCloseTo(before + 0.5)
  back()
  expect(camera.raise).toBe(0)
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
test('a tilt can have two limits, too', () => {
  const camera = new TableCamera()
  camera.setLimits({ near: 5, far: 24, pitch: [0.6, 0.9] })
  camera.rotate(0, 5)
  expect(camera.pitch).toBe(0.9)
  camera.rotate(0, -5)
  expect(camera.pitch).toBe(0.6)
  camera.setLimits({ near: 5, far: 24, pitch: [0.7, 0.9] })
  expect(camera.pitch).toBe(0.7)
})
test('a tilt can go along with the zoom: flat up close, steep from afar', () => {
  const degrees = (n: number) => (n * Math.PI) / 180
  const camera = new TableCamera()
  camera.setLimits({ near: 6, far: 30, pitch: { near: degrees(20), far: degrees(50) } })
  camera.zoom(100)
  expect([camera.report().zoom, camera.report().tilt]).toEqual([30, expect.closeTo(50)])
  camera.zoom(18 / 30)
  expect(camera.report().tilt).toBeCloseTo(35)
  // Nobody tilts it by hand.
  camera.rotate(1, 3)
  expect(camera.report().tilt).toBeCloseTo(35)
  camera.zoom(0.01)
  expect([camera.report().zoom, camera.report().tilt]).toEqual([6, expect.closeTo(20)])
  camera.setPicture(1600, 900, { left: 0, right: 0, top: 0, bottom: 0 })
  camera.frame([90, 90])
  expect(camera.report().tilt).toBeCloseTo(50)
})
test('whoever comes closer comes closer to somebody, and is there when no closer is possible', () => {
  const camera = new TableCamera()
  camera.setBounds([60, 60])
  camera.setLimits({ near: 6, far: 30 })
  camera.zoom(100)
  camera.look(10, 20)
  camera.loose = true
  camera.zoom(0.6, { x: 30, y: 20 })
  // Half of the way in is half of the way there.
  expect([camera.distance, camera.target.x, camera.loose]).toEqual([18, 20, true])
  camera.zoom(2, { x: 30, y: 20 })
  expect(camera.target.x).toBe(20)
  camera.zoom(0.01, { x: 30, y: 20 })
  expect([camera.target.x, camera.target.z, camera.loose]).toEqual([30, 20, false])
})
test('the camera follows until somebody moves it, and again after it was called back', () => {
  const camera = new TableCamera()
  camera.setBounds([40, 40])
  camera.follow(10, 10)
  expect([camera.target.x, camera.target.z]).toEqual([10, 10])
  camera.rotate(1, 0)
  camera.zoom(0.9)
  camera.follow(12, 10)
  expect(camera.target.x).toBe(12)
  camera.pan(3, 0)
  const { x, z } = camera.target
  camera.follow(20, 20)
  expect([camera.target.x, camera.target.z]).toEqual([x, z])
  camera.loose = false
  camera.follow(20, 20)
  expect([camera.target.x, camera.target.z]).toEqual([20, 20])
})
test('the camera says where it is: in squares, and in degrees from 0 to 360', () => {
  const camera = new TableCamera()
  camera.setBounds([40, 40])
  camera.setLimits({ near: 5, far: 24, pitch: Math.PI / 6 })
  camera.look(20, 10)
  camera.yaw = -Math.PI / 2
  camera.distance = 10
  const { at, eye, rotation, tilt, zoom } = camera.report()
  expect(at).toEqual([20, 10])
  expect(rotation).toBeCloseTo(270)
  expect(tilt).toBeCloseTo(30)
  expect(zoom).toBe(10)
  // Seen from the left, 10 away at 30 degrees: 5 up and 8.66 aside.
  expect(eye.map((n) => Number(n.toFixed(2)))).toEqual([11.34, 10, 5])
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

test('a camera can be put by and comes back as it was, limits included', () => {
  const camera = new TableCamera()
  camera.setLimits({ near: 6, far: 30 })
  camera.look(4, 5)
  const before = camera.report()
  const back = camera.push()
  camera.setLimits({ near: 2, far: 4 })
  camera.look(9, 9)
  camera.rotate(2, 0.2)
  back()
  expect(camera.report()).toEqual(before)
  camera.zoom(100)
  expect(camera.distance).toBe(30)
  back()
  camera.pop()
  expect(camera.distance).toBe(30)
})
test('what was put by first takes along what came later', () => {
  const camera = new TableCamera()
  camera.look(1, 1)
  const first = camera.push()
  camera.look(2, 2)
  const second = camera.push(true)
  first()
  second()
  expect([camera.target.x, camera.held]).toEqual([1, false])
})
test('while somebody holds the camera, nobody else moves it', () => {
  const camera = new TableCamera()
  camera.setLimits({ near: 6, far: 30 })
  const back = camera.push(true)
  camera.put({ at: [7, 8], rotation: 90, tilt: 5, zoom: 3 })
  camera.rotate(1, 1)
  camera.zoom(5)
  camera.pan(1, 1)
  camera.look(0, 0)
  camera.follow(0, 0)
  camera.frame([20, 20])
  camera.setLimits({ near: 9, far: 10 })
  expect(camera.report()).toMatchObject({ at: [7, 8], rotation: expect.closeTo(90), tilt: expect.closeTo(5), zoom: 3 })
  expect(camera.shown()).toEqual({ at: [7, 8], rotation: expect.closeTo(90), tilt: expect.closeTo(5), zoom: 3 })
  back()
  camera.zoom(0.01)
  // The new limits have waited.
  expect([camera.held, camera.distance]).toEqual([false, 9])
})

test('limits that change while somebody holds the camera count as soon as it is free', () => {
  const camera = new TableCamera()
  camera.setLimits({ near: 5, far: 80 })
  camera.zoom(10)
  const [title, sequence] = [camera.push(true), camera.push(true)]
  camera.put({ zoom: 40, tilt: 10 })
  // The game has begun behind the title.
  camera.setLimits({ near: 6, far: 30, pitch: { near: 0.3, far: 0.9 } })
  expect(camera.report().zoom).toBe(40)
  sequence()
  expect(camera.held).toBe(true)
  title()
  expect([camera.distance, camera.pitch]).toEqual([30, expect.closeTo(0.9)])
  camera.zoom(100)
  expect(camera.distance).toBe(30)
  camera.zoom(0.001)
  expect([camera.distance, camera.pitch]).toEqual([6, expect.closeTo(0.3)])
})
