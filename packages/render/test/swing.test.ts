import { Group } from 'three/webgpu'
import { expect, test } from 'vitest'
import { swinging } from '../src/shared.ts'
import { Swing } from '../src/swing.ts'

const chest = () => { const lid = swinging(new Group(), 'x', -90); return { lid, whole: new Group().add(new Group(), lid) } }
test('a lid opens softly, and shuts again', () => {
  const { lid, whole } = chest()
  const swing = new Swing(0)
  swing.take(whole)
  expect(lid.rotation.x).toBeCloseTo(0)
  swing.toward(1, 0.1)
  expect(lid.rotation.x).toBeLessThan(-0.3)
  expect(lid.rotation.x).toBeGreaterThan(-1.3)
  for (let i = 0; i < 30; i++) swing.toward(1, 0.1)
  expect(lid.rotation.x).toBeCloseTo(-Math.PI / 2, 2)
  for (let i = 0; i < 30; i++) swing.toward(0, 0.1)
  expect(lid.rotation.x).toBeCloseTo(0, 2)
})
test('a lid whose file comes late is as far open as the chest is', () => {
  const swing = new Swing(1)
  swing.take(new Group())
  swing.toward(1, 0.1)
  const { lid, whole } = chest()
  swing.take(whole)
  expect(lid.rotation.x).toBeCloseTo(-Math.PI / 2)
  for (let i = 0; i < 30; i++) swing.toward(0, 0.1)
  expect(lid.rotation.x).toBeCloseTo(0, 2)
})
