import { expect, test } from 'vitest'
import { facesOf, goodFaces } from '../src/index.ts'

test('a face hits when it and the bonus reach the goal', () => {
  // +5 against AC 15 needs a 10.
  expect(facesOf({ goal: 15, bonus: 5 })).toBe('m'.repeat(9) + 'h'.repeat(11))
  expect(goodFaces(facesOf({ goal: 15, bonus: 5 }))).toBe(11)
})
test('a 1 always misses and a 20 always hits, except where the rules say otherwise', () => {
  expect(facesOf({ goal: 5, bonus: 20 })).toBe('m' + 'h'.repeat(19))
  expect(facesOf({ goal: 60, bonus: 0 })).toBe('m'.repeat(19) + 'h')
  // Skill checks know neither.
  expect(facesOf({ goal: 5, bonus: 20, one: false, twenty: false })).toBe('h'.repeat(20))
  expect(facesOf({ goal: 60, bonus: 0, one: false, twenty: false })).toBe('m'.repeat(20))
})
test('a threat has to hit first: a 19 with a greatsword that misses is only a miss', () => {
  expect(facesOf({ goal: 15, bonus: 5, threat: 19 })).toBe('m'.repeat(9) + 'h'.repeat(9) + 'cc')
  expect(facesOf({ goal: 40, bonus: 5, threat: 19 })).toBe('m'.repeat(19) + 'c')
})
