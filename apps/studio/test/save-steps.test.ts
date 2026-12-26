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
test('a step sees the story as it is, not as text, and a new name goes everywhere', () => {
  const world = { items: { 'weapon.oar': { base: 'weapon.oar' } } }
  const save = { game: { items: [{ base: 'weapon.oar' }] }, tale: { story: JSON.stringify({ world }), fighting: true, calm: { story: JSON.stringify({ world }) } } }
  const seen: unknown[] = []
  const lifted = lift(save, game([(it, { rename }) => { seen.push(it['tale'].story.world); rename('weapon.oar', 'weapon.boat-hook'); return it }]))
  if (!lifted.ok) throw new Error(lifted.problem)
  expect(seen).toHaveLength(1)
  expect(typeof lifted.save['tale'].story).toBe('string')
  expect(JSON.stringify(lifted.save)).not.toContain('weapon.oar')
  expect(JSON.parse(lifted.save['tale'].calm.story)).toEqual({ world: { items: { 'weapon.boat-hook': { base: 'weapon.boat-hook' } } } })
})
test('a step can put the new version of a scene into the save', () => {
  const now = { name: 'Landing', walls: [1] }
  const lifted = lift({ scene: { name: 'Landing', walls: [] } }, { ...game([(it, { scene }) => ({ ...it, scene: scene('landing') })]), scene: () => now })
  expect(lifted).toMatchObject({ ok: true, save: { scene: now } })
})
