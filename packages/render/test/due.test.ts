import { expect, test } from 'vitest'
import { Due } from '../src/due.ts'

test('a limit leaves pictures out, and one a little early is in time', () => {
  const due = new Due()
  expect([0, 16, 30, 46, 60].map((at) => due.now(at, 30))).toEqual([true, false, true, false, true])
})
test('without a limit every picture is drawn', () => {
  const due = new Due()
  expect([0, 7, 14].every((at) => due.now(at, 0))).toBe(true)
})
test('an empty canvas waits for no limit, or it would be seen as black', () => {
  const due = new Due()
  due.now(0, 15)
  expect(due.now(16, 15)).toBe(false)
  due.wiped()
  expect(due.now(17, 15)).toBe(true)
  expect(due.now(33, 15)).toBe(false)
})
