import { expect, test } from 'vitest'
import { emberAt } from '../tools/ember.ts'

test('embers glow, and what is only brown or bright does not', () => {
  expect(emberAt(255, 120, 20)).toBe(1)
  expect(emberAt(230, 80, 20)).toBe(1)
  for (const [red, green, blue] of [[120, 60, 25], [200, 150, 120], [240, 235, 225], [90, 20, 10], [20, 60, 220]] as const) expect(emberAt(red, green, blue)).toBe(0)
})
test('in a dark picture embers may be darker', () => {
  expect(emberAt(150, 45, 20)).toBe(0)
  expect(emberAt(160, 45, 20, 90)).toBe(1)
  expect(emberAt(120, 60, 45, 90)).toBeLessThan(0.05)
})
