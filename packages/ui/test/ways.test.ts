// Which button gives which answer: the same in every window.
import { expect, test } from 'vitest'
import { wayKeys } from '../src/ways.ts'

const back = { back: true }
test('the first answer is A, the way back is B, the others are X and Y', () => {
  expect(wayKeys([{}])).toEqual(['a'])
  expect(wayKeys([{}, {}, back])).toEqual(['a', 'x', 'b'])
  expect(wayKeys([{}, {}, {}, back])).toEqual(['a', 'x', 'y', 'b'])
  // Yes, No, Always, Never: the way back may stand anywhere.
  expect(wayKeys([{}, back, {}, {}])).toEqual(['a', 'b', 'x', 'y'])
})
test('where something would be lost the way back stands first, and only X does it', () => {
  expect(wayKeys([back, {}])).toEqual(['b', 'x'])
})
test('whatever has no button left is reached with the light, and no button is there twice', () => {
  expect(wayKeys([{}, {}, {}, {}, {}])).toEqual(['a', 'x', 'y', null, null])
  expect(wayKeys([{}, { key: 'x' }, {}, back])).toEqual(['a', 'x', 'y', 'b'])
  expect(wayKeys([{}, {}, { key: 'x' }])).toEqual(['a', 'y', 'x'])
})
