import type { Throw } from '@fukuro/crpg'
import { facesOf } from '@fukuro/rules'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Tray, type DiceShown } from '../src/game/tray.ts'

const one = (who: string, natural = 12): Throw => ({ who, target: null, kind: 'attack', what: 'Attack roll', title: 'Sword', natural, bonus: 5, parts: [], total: natural + 5, goal: 15, against: 'AC', faces: facesOf({ goal: 15, bonus: 5 }), good: true, word: 'Hit' })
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
  await vi.advanceTimersByTimeAsync(500)
  expect(done).toBe(true)
  expect(tray.current).not.toBeNull()
  await vi.advanceTimersByTimeAsync(5000)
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
  await vi.advanceTimersByTimeAsync(5000)
  expect(tray.dice).toEqual([])
})
const harm = (who: string, target: string | null = null): Throw => ({ ...one(who, 8), target, kind: 'damage', what: 'Damage roll', bonus: 0, total: 8, goal: null, against: '', faces: '', word: '8 damage' })
test('what a blow does is laid beside its die, and holds nothing up', async () => {
  const { tray } = made('all')
  const rolling = tray.roll([one('me')])
  await vi.advanceTimersByTimeAsync(2000)
  await rolling
  tray.tell([harm('me')])
  expect(tray.lanes.map((lane) => lane.map((t) => [t.kind, t.lies]))).toEqual([[['attack', true], ['damage', true]]])
  await vi.advanceTimersByTimeAsync(5000)
  expect(tray.lanes).toEqual([])
})
test('the last three throws can be read, and no more', async () => {
  const { tray } = made('all')
  const rolling = tray.roll([one('me', 2), one('me', 3), one('me', 4), one('me', 5)])
  await vi.advanceTimersByTimeAsync(6000)
  await rolling
  expect(tray.lanes.map((lane) => lane.map((t) => t.natural))).toEqual([[3, 4, 5]])
})
test('what has been read makes room as soon as the next die falls', async () => {
  const { tray } = made('all')
  for (const n of [2, 3, 4, 5]) {
    const rolling = tray.roll([one('me', n)])
    await vi.advanceTimersByTimeAsync(2000)
    await rolling
  }
  expect(tray.lanes.map((lane) => lane.map((t) => t.natural))).toEqual([[4, 5]])
})
test('whoever only wants their own rolls still sees what hurts them', () => {
  const { tray } = made('mine')
  tray.tell([harm('orc', 'goblin')])
  expect(tray.lanes).toEqual([])
  tray.tell([harm('orc', 'me')])
  expect(tray.lanes).toHaveLength(1)
})
test('dice that belong together fall at the same time', async () => {
  const { tray } = made('all')
  const veil: Throw = { ...one('me', 13), kind: 'veil', what: 'Miss chance', bonus: 0, total: 13, goal: 21, against: 'at least', faces: '', percent: true, together: true, good: false, word: 'Lost' }
  const rolling = tray.roll([one('me', 15), veil])
  expect(tray.lanes[0]!.map((t) => [t.kind, t.lies, t.seconds])).toEqual([['attack', false, 1], ['veil', false, 1]])
  await vi.advanceTimersByTimeAsync(1100)
  expect(tray.lanes[0]!.map((t) => [t.natural, t.lies])).toEqual([[15, true], [13, true]])
  await vi.advanceTimersByTimeAsync(1000)
  await rolling
})
test('whoever needs the place gets it as soon as the last throw has been read', async () => {
  const { tray } = made()
  const rolling = tray.roll([one('me')])
  // The die still falls: it may come to lie, and can be read.
  tray.makeRoom()
  await vi.advanceTimersByTimeAsync(2000)
  await rolling
  expect(tray.dice).toMatchObject([{ lies: true }])
  await vi.advanceTimersByTimeAsync(2000)
  expect(tray.dice).toEqual([])
  // One that has been read already goes at once, and the next one stays as long as ever.
  await Promise.all([tray.roll([one('me')]), vi.advanceTimersByTimeAsync(2000)])
  await vi.advanceTimersByTimeAsync(2500)
  expect(tray.dice).toHaveLength(1)
  tray.makeRoom()
  expect(tray.dice).toEqual([])
  await Promise.all([tray.roll([one('me')]), vi.advanceTimersByTimeAsync(2000)])
  await vi.advanceTimersByTimeAsync(3000)
  expect(tray.dice).toHaveLength(1)
})
test('it says when something new comes onto an empty table', async () => {
  let begins = 0
  const tray = new Tray({ shown: () => 'mine', speed: () => 1, isMine: (id) => id === 'me', changed: () => undefined, begins: () => { begins++ } })
  await Promise.all([tray.roll([one('orc')]), vi.advanceTimersByTimeAsync(100)])
  expect(begins).toBe(0)
  await Promise.all([tray.roll([one('me')]), vi.advanceTimersByTimeAsync(2000)])
  tray.tell([harm('me')])
  expect(begins).toBe(1)
  tray.clear()
  tray.tell([harm('me')])
  expect(begins).toBe(2)
})
test('the dice for damage fall and are heard, and still hold nothing up', () => {
  const heard: number[] = []
  const tray = new Tray({ shown: () => 'all', speed: () => 1, isMine: () => true, changed: () => undefined, heard: (die) => heard.push(die.natural) })
  tray.tell([{ ...harm('me'), dice: [{ sides: 6, value: 5 }, { sides: 6, value: 3 }] }])
  expect(tray.lanes[0]).toMatchObject([{ kind: 'damage', lies: true }])
  expect(tray.lanes[0]![0]!.seconds).toBeGreaterThan(0)
  expect(heard).toEqual([8])
  // Without dice there is only the slip.
  tray.tell([harm('me')])
  expect(tray.lanes[0]!.at(-1)!.seconds).toBe(0)
  expect(heard).toEqual([8])
})
