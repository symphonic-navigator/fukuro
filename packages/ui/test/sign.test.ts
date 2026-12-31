import { expect, test } from 'vitest'
import { romanOf } from '../src/index.ts'

test('strengths are written as Roman numbers, and end at ten', () => {
  expect([1, 2, 3, 4, 5, 9, 10, 14].map(romanOf)).toEqual(['I', 'II', 'III', 'IV', 'V', 'IX', 'X', 'X'])
})
