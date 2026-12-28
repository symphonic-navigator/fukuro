import { expect, test } from 'vitest'
import { personOf } from '../src/person.ts'

test('a look names the expression, and without one the face is calm', () => {
  expect(personOf({ expression: 'angry' }, 'figure.person-man').expression).toBe('angry')
  for (const look of [{}, { expression: '' }, { expression: 3 }, { expression: null }]) expect(personOf(look, 'figure.person-woman').expression).toBe('calm')
})
