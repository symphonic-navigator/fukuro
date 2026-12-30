// The settings of a quality: the levels are options of the lines, one's own begins with a level, and what was kept is read with care.
import { expect, test } from 'vitest'
import type { Level } from '../src/pace.ts'
import { isSlim, LEVELS, optionAt, ownQualityFrom, ownWords, sameSpend, SPEND_LINES, spendOf, turned, undone, type OwnQuality } from '../src/spend.ts'

const ORDER: Level[] = ['frugal', 'low', 'medium', 'high']
test('every setting has a line, what a level says is one of its options, and a dearer level never says a cheaper one', () => {
  expect(SPEND_LINES.map((it) => it.id).sort()).toEqual(Object.keys(LEVELS.high).sort())
  for (const line of SPEND_LINES) {
    const at = ORDER.map((level) => optionAt(line, LEVELS[level][line.id]))
    expect(Math.min(...at), line.name).toBeGreaterThanOrEqual(0)
    expect(at, line.name).toEqual([...at].sort((a, b) => a - b))
  }
})
test('one step changes one setting and nothing else, and at the end there is no step', () => {
  const none = turned({ from: 'high', own: {} }, 'bloom', -1)!
  expect(none).toEqual({ from: 'high', own: { bloom: false } })
  expect(spendOf(none)).toEqual({ ...LEVELS.high, bloom: false })
  expect(turned(none, 'bloom', -1)).toBeNull()
  expect(turned(none, 'wings', 1)).toBeNull()
})
test('back to what the level says leaves nothing behind, also for a setting of two numbers', () => {
  const start: OwnQuality = { from: 'low', own: {} }
  const once = turned(turned(start, 'every', 1)!, 'lamps', 1)!
  expect(once.own).toEqual({ every: [1, 3], lamps: 8 })
  expect(turned(once, 'every', -1)!.own).toEqual({ lamps: 8 })
  expect(undone(once, 'lamps').own).toEqual({ every: [1, 3] })
  expect(sameSpend(spendOf(undone(undone(once, 'lamps'), 'every')), LEVELS.low)).toBe(true)
})
test('what was kept loses whatever does not exist any more', () => {
  expect(ownQualityFrom({ from: 'medium', own: { lamps: 5, bloom: 'much', wings: 2, every: [1, 1], sunShadow: 2048 } })).toEqual({ from: 'medium', own: { lamps: 5, every: [1, 1] } })
  for (const bad of [null, 'high', {}, { from: 'ultra', own: { lamps: 5 } }, { from: 'toString', own: { lamps: 5 } }, { from: 'low', own: {} }, { from: 'low', own: null }]) expect(ownQualityFrom(bad)).toBeNull()
})
test('colors with half the bytes only where nothing reads the picture back', () => {
  expect(isSlim(LEVELS.low)).toBe(true)
  expect(isSlim({ ...LEVELS.low, art: 'medium' })).toBe(false)
})
test('a report says what is different', () => {
  expect(ownWords({ from: 'high', own: { bloom: false, lamps: 5, scale: 1 } })).toBe('custom (high, Resolution without FSR 100 %, Lamps 5, Bloom No)')
})
