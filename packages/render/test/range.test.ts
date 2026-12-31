import { expect, test } from 'vitest'
import { rimOf, waveAt } from '../src/range.ts'

test('the line runs around all squares together, not around each', () => {
  const rim = rimOf(['3,3', '4,3', '3,4'])
  // Left, right, near, far.
  expect(rim.get('3,3')).toEqual([1, 0, 1, 0])
  expect(rim.get('4,3')).toEqual([0, 1, 1, 1])
  expect(rim.get('3,4')).toEqual([1, 1, 0, 1])
})
test('a step up to another floor is no gap in it', () => {
  const rim = rimOf(['3,3', '4,3,1'])
  expect(rim.get('3,3')![1]).toBe(0)
  expect(rim.get('4,3,1')![0]).toBe(0)
})
test('the ring of a wave runs outwards all the way, and arrives before it fades', () => {
  const way = [0, 0.2, 0.4, 0.6, 0.7, 1].map(waveAt)
  expect(way[0]).toBe(0)
  expect(way).toEqual([...way].sort((a, b) => a - b))
  expect([way[4], way[5]]).toEqual([1, 1])
})
