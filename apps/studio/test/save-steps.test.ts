import { expect, test } from 'vitest'
import { lift, stamp, type PlayedGame } from '../src/game/save-steps.ts'

const game = (steps: PlayedGame['steps'], more: Partial<PlayedGame> = {}): PlayedGame => ({ id: 'owl', version: '0.3.0', steps, ...more })
const steps: PlayedGame['steps'] = [(save) => ({ ...save, trail: [...(save['trail'] ?? []), 'one'] }), (save) => ({ ...save, trail: [...(save['trail'] ?? []), 'two'] })]

test('a save from before versions goes through every step, in order', () => {
  expect(lift({ format: 'fukuro-studio-save' }, game(steps))).toMatchObject({ ok: true, save: { trail: ['one', 'two'], version: 1, played: { id: 'owl', step: 2 } } })
})
test('steps it has behind it are not taken again', () => {
  const saved = { ...stamp(game(steps.slice(0, 1))) }
  expect(lift(saved, game(steps))).toMatchObject({ ok: true, save: { trail: ['two'] } })
  expect(lift({ ...stamp(game(steps)) }, game(steps))).toMatchObject({ ok: true, notes: [] })
})
test('from old to new only, and only within one game', () => {
  expect(lift({ ...stamp(game(steps, { version: '0.9.0' })) }, game([]))).toEqual({ ok: false, problem: 'This save comes from a newer version of the game (0.9.0). Update the game first.' })
  expect(lift({ version: 99 }, game([]))).toMatchObject({ ok: false })
  expect(lift({ ...stamp(game([], { id: 'cat' })) }, game([]))).toEqual({ ok: false, problem: 'This save belongs to another game (cat).' })
})
test('a step that fails says so and leaves the old save alone', () => {
  const save = { bag: ['rope'] }
  const spoil: PlayedGame['steps'] = [(it) => { it['bag'].length = 0; throw new Error('no rope') }]
  expect(lift(save, game(spoil))).toEqual({ ok: false, problem: 'This save could not be brought up to date: no rope' })
  expect(save).toEqual({ bag: ['rope'] })
})
