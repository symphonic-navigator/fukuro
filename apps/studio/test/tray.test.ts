import type { Throw } from '@fukuro/crpg'
import { facesOf } from '@fukuro/rules'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Tray, type DiceShown } from '../src/game/tray.ts'

const one = (who: string, natural = 12): Throw => ({ who, target: null, kind: 'attack', title: 'Sword', natural, bonus: 5, goal: 15, against: 'AC', faces: facesOf({ goal: 15, bonus: 5 }), good: true, word: 'Hit' })
const made = (shown: DiceShown = 'mine') => {
  const seen: string[] = []
  const tray: Tray = new Tray({ shown: () => shown, speed: () => 1, isMine: (id) => id === 'me', changed: () => { const c = tray.current; seen.push(c ? `${c.who} ${c.lies ? c.natural : '…'}` : 'empty') } })
  return { tray, seen }
}
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

test('a die falls, lies, and is cleared away while the fight goes on', async () => {
  const { tray, seen } = made()
  let done = false
  void tray.roll([one('me')]).then(() => { done = true })
  expect(seen).toEqual(['me …'])
  await vi.advanceTimersByTimeAsync(1100)
  expect(seen).toEqual(['me …', 'me 12'])
  await vi.advanceTimersByTimeAsync(400)
  expect(done).toBe(true)
  expect(tray.current).not.toBeNull()
  await vi.advanceTimersByTimeAsync(3000)
  expect(tray.current).toBeNull()
})
test('only the dice one wants to see', async () => {
  for (const [shown, expected] of [['mine', ['me']], ['all', ['orc', 'me']], ['off', []]] as const) {
    const { tray, seen } = made(shown)
    const rolling = tray.roll([one('orc'), one('me')])
    await vi.advanceTimersByTimeAsync(5000)
    await rolling
    expect(seen.filter((s) => s.endsWith('…')).map((s) => s.split(' ')[0])).toEqual(expected)
  }
})
test('skipping ends the fall at once and shows no other die', async () => {
  const { tray, seen } = made()
  const rolling = tray.roll([one('me', 20), one('me', 3)])
  tray.skip()
  await rolling
  expect(seen).toEqual(['me …', 'me 20'])
})
test('deeds of one beat throw together, and the tray waits for the last die', async () => {
  const { tray } = made('all')
  let done = false
  void tray.roll([one('me', 4)], [one('orc', 9), one('orc', 17)]).then(() => { done = true })
  expect(tray.dice.map((d) => [d.who, d.lies])).toEqual([['me', false], ['orc', false]])
  await vi.advanceTimersByTimeAsync(1300)
  expect(done).toBe(false)
  await vi.advanceTimersByTimeAsync(2000)
  expect(done).toBe(true)
  await vi.advanceTimersByTimeAsync(3000)
  expect(tray.dice).toEqual([])
})
