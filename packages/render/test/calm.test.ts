import { expect, test } from 'vitest'
import { Calm } from '../src/calm.ts'
import { BEHIND, Slices, strips } from '../src/slices.ts'

const draw = (calm: Calm, perSecond: number, seconds: number) => { for (let i = 0; i < perSecond * seconds; i++) calm.seen(1 / perSecond) }

test('behind a window there are half as many pictures as usual', () => {
  const calm = new Calm()
  draw(calm, 60, 60)
  expect(calm.limit).toBeCloseTo(30, 0)
})
test('never fewer than 15 on purpose', () => {
  for (const pace of [25, 12]) {
    const calm = new Calm()
    draw(calm, pace, 60)
    expect(calm.limit).toBe(15)
  }
})
test('only the last minute counts', () => {
  const calm = new Calm()
  draw(calm, 30, 300)
  draw(calm, 120, 65)
  expect(calm.limit).toBeCloseTo(60, 0)
  // Half of it at each pace.
  draw(calm, 40, 30)
  expect(calm.usual).toBeGreaterThan(70)
  expect(calm.usual).toBeLessThan(90)
})
test('without anything to go by nothing is held back, and one long gap is no pace', () => {
  const calm = new Calm()
  expect(calm.limit).toBe(0)
  calm.seen(40)
  expect(calm.limit).toBe(0)
  draw(calm, 60, 2)
  calm.seen(40)
  expect(calm.limit).toBeCloseTo(30, 0)
  calm.forget()
  expect(calm.usual).toBeNull()
})
const long = (slices: Slices, ms: number) => { for (let i = 0; i < 4; i++) slices.took(ms) }
test('a fast chip draws in one go, a slow one in slices, and a few long pictures are no reason', () => {
  const slices = new Slices()
  for (const ms of [8, 12, 400, 300, 200, 15]) { slices.took(ms); expect(slices.next(true)).toBe(1) }
  long(slices, 5 * BEHIND.slice)
  expect(slices.next(true)).toBe(5)
  slices.forget()
  expect(slices.next(true)).toBe(1)
})
test('what the cutting itself costs is no reason to cut more', () => {
  const slices = new Slices()
  long(slices, 40)
  for (let i = 0; i < 30; i++) { expect(slices.next(true)).toBe(5); slices.took(90) }
})
test('one picture in one go tells what the scene takes now: when it seems to have changed, and every now and then', () => {
  const slices = new Slices()
  long(slices, 60)
  slices.next(true)
  slices.took(90)
  slices.took(60)
  expect(slices.next(true)).toBe(1)
  slices.took(12)
  expect(slices.next(true)).toBe(1)
  long(slices, 60)
  const counts = Array.from({ length: 100 }, () => { const count = slices.next(true); slices.took(count === 1 ? 60 : 90); return count })
  expect(counts.filter((count) => count === 1)).toHaveLength(2)
})
test('without a window only very long pictures are cut, and into fewer pieces', () => {
  const slices = new Slices()
  long(slices, 40)
  expect(slices.next(false)).toBe(1)
  expect(slices.next(true)).toBe(5)
  slices.forget()
  long(slices, 100)
  expect(slices.next(false)).toBe(4)
})
test('however slow it is, there is a most', () => {
  const slices = new Slices()
  long(slices, 5000)
  expect(slices.next(true)).toBe(16)
})
test('strips leave no gap and never overlap', () => {
  for (const [height, count] of [[554, 7], [720, 16], [3, 8], [1, 1]] as const) {
    const all = strips(height, count)
    let at = 0
    for (const [top, high] of all) { expect(top).toBe(at); expect(high).toBeGreaterThan(0); at += high }
    expect(at).toBe(height)
  }
})
