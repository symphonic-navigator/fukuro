// Words over a head: several in a row can all be read.
import { Vector3 } from 'three/webgpu'
import { expect, test } from 'vitest'
import { liftsOf } from '../src/labels.ts'

const word = (x: number, age: number) => ({ at: new Vector3(x, 2, 0), age, life: 1.5, tall: 24, lift: 0 })

test('the newest word is the lowest, and pushes the older ones up', () => {
  const lifts = liftsOf([word(0, 0.3), word(0, 0.15), word(0, 0)])
  expect(lifts[2]).toBe(14)
  expect(lifts[1]! - lifts[2]!).toBeGreaterThanOrEqual(24)
  expect(lifts[0]! - lifts[1]!).toBeGreaterThanOrEqual(24)
})
test('words over somebody else are left alone, and one that is high enough already is not pushed', () => {
  expect(liftsOf([word(5, 0), word(0, 0)])).toEqual([14, 14])
  expect(liftsOf([word(0, 1.5), word(0, 0)])).toEqual([56, 14])
})
