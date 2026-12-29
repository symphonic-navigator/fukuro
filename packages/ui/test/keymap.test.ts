import { expect, test } from 'vitest'
import { keysIn, keySwaps, keyWords, moveKey } from '../src/keymap.ts'

test('two letters change places, so nothing gets lost', () => {
  const one = moveKey({}, 'm', 'k')
  expect(one).toEqual({ k: 'm', m: 'k' })
  // K did something of its own: that is on M now. Moving on takes the whole ring along.
  const two = moveKey(one, 'm', 'j')
  expect(two).toEqual({ j: 'm', m: 'k', k: 'j' })
  expect([...Object.keys(two)].sort()).toEqual([...Object.values(two)].sort())
  expect(moveKey(one, 'm', 'm')).toEqual({})
  expect(moveKey(one, 'm', 'k')).toEqual(one)
})
test('letters of other alphabets work too, numbers and the like do not', () => {
  expect(moveKey({}, 'z', 'Ö')).toEqual({ ö: 'z', z: 'ö' })
  for (const key of ['1', ' ', 'Enter', 'F5', '-']) expect(moveKey({}, 'z', key)).toEqual({})
})
test('what was kept counts only if every letter is still there', () => {
  expect(keySwaps({ k: 'm', m: 'k' })).toEqual({ k: 'm', m: 'k' })
  for (const broken of [{ k: 'm' }, { k: 'm', m: 'm' }, { K: 'm', m: 'K' }, { '1': 'm', m: '1' }, 'k', null, undefined, { k: 3 }]) expect(keySwaps(broken)).toEqual({})
})
test('a key is shown where it is now', () => {
  const swaps = moveKey(moveKey({}, 'm', 'k'), 'w', 'i')
  expect(['M', 'Q, E', 'Arrows, W A S D', 'Esc', '1 to 0', 'Space, Enter', '⇧Tab'].map((it) => keyWords(it, swaps))).toEqual(['K', 'Q, E', 'Arrows, I A S D', 'Esc', '1 to 0', 'Space, Enter', '⇧Tab'])
  expect(keysIn('Click there. W A S D or the arrows move the picture. I like M. A map (M).', swaps)).toBe('Click there. I A S D or the arrows move the picture. I like K. A map (K).')
  expect(keysIn('A map (I)', moveKey({}, 'i', 'a'))).toBe('A map (A)')
})
