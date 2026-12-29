// Hints that come once: which one is due, and how a game says its own.
import { expect, it } from 'vitest'
import { HINTS, hintFor, hintText, openCode, type FirstHint } from '../src/index.ts'

const all = (...at: string[]) => new Set(at) as never
it('brings the first one that fits and has not been read', () => {
  expect(hintFor(HINTS, all('road', 'around'), [])?.id).toBe('walking')
  expect(hintFor(HINTS, all('road', 'around'), ['walking'])?.id).toBe('around')
  expect(hintFor(HINTS, all('road'), ['walking'])).toBeNull()
})
it('skips a hint that a game has taken out', () => {
  const none: FirstHint = { id: 'walking', at: 'road', title: '', text: null }
  expect(hintFor([none, ...HINTS.filter((it) => it.id !== 'walking')], all('road'), [])).toBeNull()
})
it('says for each way to play how it is done there', () => {
  const around = HINTS.find((it) => it.id === 'around')!
  expect([hintText(around, 'keys'), hintText(around, 'touch')].map((it) => it.includes('Alt'))).toEqual([true, false])
})
it('tells a game about a moment that does not exist', () => {
  const code = openCode(() => ({ hints: [{ id: 'moon', at: 'full-moon', title: 'Moon', text: 'It is full.' }] }))
  expect(code.problems.join()).toContain('"full-moon", which nobody knows')
})
