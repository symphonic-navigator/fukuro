// The frame on the left of the screen Hero: when it is there, and what it says about the level.
import { expect, test } from 'vitest'
import { isFramed } from '../src/game/book.ts'
import { levelWords } from '../src/game/numbers.ts'

const at = (page: string | null, more: object = {}) => ({ tale: null, desk: { page, changing: false, trail: [], ...more } }) as unknown as Parameters<typeof isFramed>[0]
test('every page about one hero has the frame, and the others do not', () => {
  for (const page of ['hero', 'gear', 'skills', 'spells', 'portrait']) expect(isFramed(at(page)), page).toBe(true)
  for (const page of ['formation', 'preparations', null]) expect(isFramed(at(page)), String(page)).toBe(false)
})
test('the reactions can be about everybody, and the bar is put in order without it', () => {
  expect(isFramed(at('reactions'))).toBe(false)
  expect(isFramed(at('skills', { changing: true }))).toBe(false)
})
test('the level stands behind one class, and before several', () => {
  expect(levelWords('Wizard 3', 3)).toBe('Wizard, level 3')
  expect(levelWords('Fighter 2, Rogue 1', 3)).toBe('Level 3: Fighter 2, Rogue 1')
  expect(levelWords('', 0)).toBe('No class')
})
