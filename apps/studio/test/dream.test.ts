// Between the evening and the morning: dark, a pattern, and light again.
import { expect, test } from 'vitest'
import { openStory } from '@fukuro/crpg'
import { loadRules } from '@fukuro/rules-data/node'
import { CLOSING, Dreams, OPENING } from '../src/game/dream.ts'

const LOOK = { seconds: 4, colors: ['#6a3fd4', '#1fa58c', '#e0884a'] }
function sleep(look: typeof LOOK | 'none' = LOOK) {
  const dreams = new Dreams(() => look, () => {})
  let dark = 0
  void dreams.begin().then(() => { dark++ })
  return { dreams, dark: () => dark }
}

test('it gets dark, the pattern goes by, and it gets light again', async () => {
  const { dreams, dark } = sleep()
  dreams.tick(CLOSING - 0.1)
  await Promise.resolve()
  expect([dreams.now?.phase, dreams.holds, dreams.dark, dark()]).toEqual(['closing', true, false, 0])
  dreams.tick(0.2)
  await Promise.resolve()
  expect([dreams.now?.phase, dreams.dark, dark()]).toEqual(['dreaming', true, 1])
  dreams.tick(3.9)
  expect(dreams.dark).toBe(true)
  dreams.tick(0.2)
  expect([dreams.now?.phase, dreams.holds]).toEqual(['opening', false])
  dreams.tick(OPENING)
  expect([dreams.now, dark()]).toEqual([null, 1])
})
test('whoever skips it early still sees the picture go dark, and no pattern', () => {
  const { dreams } = sleep()
  dreams.skip()
  expect(dreams.now?.phase).toBe('closing')
  dreams.tick(CLOSING)
  dreams.tick(0.01)
  expect(dreams.now?.phase).toBe('opening')
})
test('whoever skips it later gets the morning at once', () => {
  const { dreams } = sleep()
  dreams.tick(CLOSING)
  dreams.tick(1)
  dreams.skip()
  dreams.tick(0.01)
  expect(dreams.now?.phase).toBe('opening')
})
test('nobody waits for ever if another game is loaded, and the next night is a whole one', async () => {
  const { dreams, dark } = sleep()
  dreams.skip()
  dreams.end()
  await Promise.resolve()
  expect([dreams.now, dark()]).toEqual([null, 1])
  void dreams.begin()
  dreams.tick(CLOSING)
  dreams.tick(1)
  expect(dreams.now).toMatchObject({ id: 2, phase: 'dreaming' })
})
test('a game can do without it', async () => {
  const { dreams, dark } = sleep('none')
  await Promise.resolve()
  expect([dreams.now, dark()]).toEqual([null, 1])
})
test('a game says how long it takes and in which colors', () => {
  const dreamOf = (text: string) => openStory(loadRules(), { definitions: text ? [{ data: { id: 'settings', dream: text === 'none' ? 'none' : JSON.parse(text) } }] : [] }).content.settings.dream
  expect(dreamOf('')).toEqual(LOOK)
  expect(dreamOf('none')).toBe('none')
  expect(dreamOf('{"seconds":0}')).toEqual({ ...LOOK, seconds: 0 })
})
