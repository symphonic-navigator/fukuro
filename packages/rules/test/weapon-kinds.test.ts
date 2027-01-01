import { expect, it } from 'vitest'
import { checkContent, CORE, formatIssue } from '../src/index.ts'
import { pack } from '../src/testing.ts'
import { definitions, handlers } from './fixtures.ts'

const weapon = { training: 'simple', hands: 'one', damage: '1d6', types: ['bludgeoning'], crit: [20, 2] }
it('a weapon can only be of a kind that is a weapon of its own', () => {
  const problems = (kind: string, ...more: object[]) => checkContent([CORE, pack('fixture', [...definitions, ...more, { id: 'item.clapper', name: 'Clapper', slot: 'weapon', weapon: { ...weapon, kind } }], handlers)]).issues.map(formatIssue).join('\n')
  expect(problems('item.sword')).toBe('')
  expect(problems('item.nothing-like-it')).toContain('item.nothing-like-it')
  expect(problems('item.shield')).toContain('is no weapon')
  expect(problems('item.clapper')).toContain('not of a kind itself')
  expect(problems('item.other', { id: 'item.other', name: 'Other', slot: 'weapon', weapon: { ...weapon, kind: 'item.sword' } })).toContain('not of a kind itself')
})
