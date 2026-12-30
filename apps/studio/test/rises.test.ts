// When the player hears that somebody can go up a level: once, and only when nothing else has their eyes.
import { expect, test } from 'vitest'
import { FLASH, Rises } from '../src/game/rises.ts'

const still = (...ids: string[]) => () => ids
const [yes, no] = [() => true, () => false]
test('waits as long as something else goes on, and then for a moment of quiet', () => {
  const rises = new Rises()
  rises.add(['mira', 'aldric'])
  rises.add(['mira'])
  for (let i = 0; i < 20; i++) expect(rises.step(1, no, still('mira', 'aldric'))).toBeNull()
  expect(rises.step(0.2, yes, still('mira', 'aldric'))).toBeNull()
  // The word at the end of the fight comes between.
  expect(rises.step(0.2, no, still('mira', 'aldric'))).toBeNull()
  expect(rises.step(0.3, yes, still('mira', 'aldric'))).toBeNull()
  expect(rises.now).toEqual([])
  expect(rises.step(0.3, yes, still('mira', 'aldric'))).toBe('begins')
  expect([rises.now, rises.waiting]).toEqual([['mira', 'aldric'], []])
})
test('is over after a while, and does not come again', () => {
  const rises = new Rises()
  rises.add(['mira'])
  expect(rises.step(1, yes, still('mira'))).toBe('begins')
  expect(rises.step(FLASH / 2, yes, still('mira'))).toBeNull()
  expect(rises.step(FLASH, yes, still('mira'))).toBe('over')
  expect(rises.now).toEqual([])
  expect(rises.step(9, yes, still('mira'))).toBeNull()
})
test('says nothing to somebody who has taken the level already', () => {
  const rises = new Rises()
  rises.add(['mira'])
  expect(rises.step(1, yes, still('aldric'))).toBe('missed')
  expect([rises.now, rises.waiting]).toEqual([[], []])
})
