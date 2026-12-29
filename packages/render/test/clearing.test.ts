// Which points of a landscape hide somebody, and so make way.
import { Vector3 } from 'three/webgpu'
import { expect, it } from 'vitest'
import { standsBefore } from '../src/clearing.ts'
import { TableCamera } from '../src/camera.ts'

const eye = new Vector3(0, 12, 12)
const who = { x: 0, y: 0, z: 0, height: 1.2 }
it('opens what lies on the way to the eye', () => {
  expect(standsBefore(new Vector3(0, 3, 3), eye, who)).toBe(true)
  // As large on the screen up close as far away: close to the camera the hole is small.
  expect(standsBefore(new Vector3(0.8, 9, 9), eye, who)).toBe(false)
})
it('leaves what is behind them, beside them, and the ground before their feet', () => {
  expect(standsBefore(new Vector3(0, 1, -2), eye, who)).toBe(false)
  expect(standsBefore(new Vector3(4, 3, 3), eye, who)).toBe(false)
  expect(standsBefore(new Vector3(0, 0.3, 1), eye, who)).toBe(false)
})
it('takes away what hangs right before the camera', () => {
  expect(standsBefore(new Vector3(1, 11.5, 11), eye, who)).toBe(true)
})
it('knows when the camera is on its way', () => {
  const camera = new TableCamera()
  camera.setBounds([40, 40])
  camera.jump()
  expect(camera.moving).toBe(false)
  camera.look(30, 30)
  expect(camera.moving).toBe(true)
  for (let i = 0; i < 120; i++) camera.update(1 / 60)
  expect(camera.moving).toBe(false)
})
