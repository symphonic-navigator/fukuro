import { expect, test } from 'vitest'
import { BULLET, creptAfter, rushAt, rushSeconds } from '../src/rush.ts'

test('even the longest charge is over in less than a second, and much faster than a walk', () => {
  expect(rushSeconds(12)).toBeLessThan(0.6)
  for (const squares of [2, 6, 12]) expect(rushSeconds(squares)).toBeLessThan(squares * 0.16)
  expect(rushSeconds(0)).toBe(0)
})
test('they do not slow down before the blow', () => {
  for (const standing of [true, false]) {
    expect([rushAt(0, standing), rushAt(1, standing)]).toEqual([0, 1])
    expect(rushAt(1, standing) - rushAt(0.9, standing)).toBeGreaterThanOrEqual(0.0999)
  }
})
test('in slow motion nobody gets into the next square', () => {
  expect(creptAfter(0)).toBe(0)
  expect(creptAfter(60)).toBeLessThan(0.5)
  expect(BULLET[1]).toBeGreaterThan(BULLET[0])
})
