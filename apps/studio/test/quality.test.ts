// The page of the quality: looking changes nothing, turning a line counts at once, and one's own is kept while another is used.
import type { Level } from '@fukuro/render'
import { expect, test } from 'vitest'
import { Tuning } from '../src/game/quality.ts'
import { afresh, choiceOf, DEFAULTS, settingsFrom, type Settings } from '../src/settings.ts'

function open(start: Partial<Settings> = {}, now: Level = 'medium') {
  const seen = { said: [] as string[], settings: { ...DEFAULTS, ...start } as Settings, sets: 0, done: 0 }
  const page = new Tuning({ taken: () => seen.settings, now: () => now, set: (part) => { seen.sets++; seen.settings = { ...seen.settings, ...part } }, changed: () => {}, say: (text) => { seen.said.push(text) }, done: () => { seen.done++ } })
  return { page, seen }
}
test('looking at a level leaves the picture as it is, using it does not close the page', () => {
  const { page, seen } = open({ quality: 'high' })
  page.lightOn('low')
  expect([page.at, page.current, seen.sets]).toEqual(['low', false, 0])
  page.take()
  expect([seen.settings.quality, page.current, seen.done]).toEqual(['low', true, 0])
})
test('turning a line of a level makes it one’s own, and the picture is drawn with it at once', () => {
  const { page, seen } = open({ quality: 'high' })
  page.turn('bloom', -1)
  expect(page.at).toBe('own')
  expect(seen.settings).toMatchObject({ quality: 'own', ownQuality: { from: 'high', own: { bloom: false } } })
  expect(choiceOf(seen.settings)).toEqual({ from: 'high', own: { bloom: false } })
  page.turn('lamps', -1)
  page.undo('bloom')
  expect(seen.settings.ownQuality).toEqual({ from: 'high', own: { lamps: 11 } })
  page.undoAll()
  expect([page.at, seen.settings.quality, seen.settings.ownQuality]).toEqual(['high', 'high', null])
})
test('one’s own begun from the automatic one begins with the level it has reached', () => {
  const { page, seen } = open({}, 'low')
  page.turn('lamps', 1)
  expect(seen.settings.ownQuality).toEqual({ from: 'low', own: { lamps: 8 } })
})
test('one’s own is still there after another one was used', () => {
  const { page, seen } = open({ quality: 'own', ownQuality: { from: 'low', own: { bloom: true } } })
  page.look('medium')
  page.take()
  expect(choiceOf(seen.settings)).toBe('medium')
  page.lightOn('own')
  page.take()
  expect(choiceOf(seen.settings)).toEqual({ from: 'low', own: { bloom: true } })
})
test('at the end of a line nothing happens, and without one’s own a press says how to get one', () => {
  const { page, seen } = open({ quality: 'high' })
  page.turn('bloom', 1)
  page.lightOn('own')
  page.lightOn('always.limit')
  expect([seen.sets, seen.said]).toEqual([0, []])
  page.look('own')
  expect(seen.said).toHaveLength(1)
})
test('what a browser has kept is read with care, and the defaults leave one’s own alone', () => {
  expect(settingsFrom({ quality: 'own' }).quality).toBe('auto')
  expect(settingsFrom({ quality: 'own', ownQuality: { from: 'high', own: { lamps: 3, wings: 1 } } } as never)).toMatchObject({ quality: 'own', ownQuality: { from: 'high', own: { lamps: 3 } } })
  expect(afresh({ ...DEFAULTS, quality: 'own', volume: 0, ownQuality: { from: 'high', own: { lamps: 3 } } })).toEqual({ ...DEFAULTS, ownQuality: { from: 'high', own: { lamps: 3 } } })
})
