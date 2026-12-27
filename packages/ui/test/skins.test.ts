import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { artOf, DEFAULT_SKIN, FLICKER, FLICKER_LENGTH, flickerAt, seamAt, sidesOf, SKIN_NAMES, skinOf } from '../src/skin/skins.ts'

test('every look has all of its pictures', () => {
  const missing = SKIN_NAMES.flatMap((name) => sidesOf(name)).flatMap(artOf).filter((name) => !existsSync(new URL(`../src/skin/art/${name}.webp`, import.meta.url)))
  expect(missing).toEqual([])
})
test('a look nobody knows any more becomes the usual one', () => {
  expect(skinOf('gone')).toBe(DEFAULT_SKIN)
  expect(skinOf(null)).toBe(DEFAULT_SKIN)
  expect(skinOf('toString')).toBe(DEFAULT_SKIN)
  expect(skinOf('wire-and-thorns')).toBe('wire-and-thorns')
})
test('the seam gives each side its share, and never the whole screen', () => {
  expect(seamAt(0)).toBe(0.5)
  expect(seamAt(1)).toBeCloseTo(0.9)
  expect(seamAt(-1)).toBeCloseTo(0.1)
  expect(seamAt(7)).toBeCloseTo(0.9)
})
test('the change begins with the old look in the light and ends with the new one in the light', () => {
  expect(flickerAt(0)).toEqual({ dark: 0, next: false })
  expect(flickerAt(FLICKER_LENGTH)).toEqual({ dark: 0, next: true })
})
test('the screen flashes at most three times in any second', () => {
  // A flash is a pair of opposing changes: dark, and bright again.
  const bright = FLICKER.filter((step, i) => step.dark !== undefined && step.dark < 0.5 && i > 0 && flickerAt(step.at - 1).dark >= 0.5).map((s) => s.at)
  for (const from of bright) expect(bright.filter((at) => at >= from && at < from + 1000).length).toBeLessThanOrEqual(3)
})
