import { expect, it } from 'vitest'
import { rounded, seatOf } from '../src/index.ts'

// Five points in a row, pushed ahead: a cone, with its tip in the middle.
const cone = { points: Uint16Array.from([0, 1, 2, 3, 4]), by: Float32Array.from([0, 0, 0, 0, 0, 1.5, 0, 0, 3, 0, 0, 1.5, 0, 0, 0]) }
const ahead = Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1])

it('a push that comes to a point is made round: more of the skin goes along, and the tip less far', () => {
  const { by } = rounded(cone, ahead)
  const [edge, half, tip] = [by[2]!, by[5]!, by[8]!]
  expect(edge).toBe(0)
  expect(tip).toBeLessThan(3)
  expect(half / tip).toBeCloseTo(0.75)
})
it('what looks to the side goes a little to the side', () => {
  const aside = Float32Array.from(ahead)
  aside.set([1, 0, 0], 3)
  const { by } = rounded(cone, aside)
  expect(by[3]).toBeGreaterThan(0)
  expect(by[5]).toBeGreaterThan(by[3]!)
})
it('the seat goes to the back on both sides alike, and nothing in front or in between goes as far', () => {
  const place = Float32Array.from([0.072, 0.895, -0.14, -0.072, 0.895, -0.14, 0, 0.895, -0.13, 0.072, 0.895, 0.1, 0.072, 0.5, -0.08])
  const { points, by } = seatOf(place, Float32Array.from([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, -1]))
  expect([...points]).toEqual([0, 1, 2])
  expect(by[2]).toBeCloseTo(-0.028)
  expect(by[5]).toBeCloseTo(by[2]!)
  expect(by[8]! / by[2]!).toBeLessThan(0.75)
})
