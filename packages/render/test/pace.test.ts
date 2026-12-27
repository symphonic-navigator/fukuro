import { expect, test } from 'vitest'
import { artOf, Pace, RUNGS } from '../src/pace.ts'

/** Lets a machine draw for a while that needs `full` seconds for the best picture. */
function play(pace: Pace, full: number, seconds: number, limit = 0): string[] {
  const steps: string[] = []
  for (let t = 0; t < seconds;) {
    const took = Math.max(limit > 0 ? 1 / limit : 1 / 60, full * pace.now.cost)
    t += took
    if (pace.seen(took, limit)) steps.push(`${pace.now.level} ${pace.now.fit}`)
  }
  return steps
}
test('a fast machine keeps the best picture', () => {
  expect(play(new Pace(), 1 / 60, 60)).toEqual([])
})
test('a little too slow: only the picture gets smaller, the look stays', () => {
  expect(play(new Pace(), 1 / 30, 60)).toEqual(['high 0.82'])
})
test('much too slow: it goes straight to what fits, and stays there', () => {
  expect(play(new Pace(), 1 / 12, 60)).toEqual(['low 1'])
  expect(play(new Pace(), 1 / 6, 60)).toEqual(['frugal 1'])
})
test('a weak device that begins lower only ever goes down', () => {
  const pace = new Pace('medium')
  expect(pace.now).toEqual(RUNGS[2])
  const steps = play(pace, 1 / 13, 60)
  expect(steps).toEqual(['low 1'])
})
test('one long gap is a hidden tab, three are a machine out of breath', () => {
  const pace = new Pace()
  expect([pace.seen(30), pace.seen(1 / 60), pace.seen(30), pace.seen(30)]).toEqual([false, false, false, false])
  expect(pace.seen(2)).toBe(true)
  expect(pace.now).toEqual(RUNGS.at(-1))
})
test('fewer pictures on purpose are not a stutter', () => {
  expect(play(new Pace(), 1 / 60, 60, 30)).toEqual([])
  expect(play(new Pace(), 1 / 12, 60, 30)).not.toEqual([])
})
test('every step costs less than the one before, and assets know three qualities', () => {
  for (const [i, rung] of RUNGS.slice(1).entries()) expect(rung.cost).toBeLessThan(RUNGS[i]!.cost)
  expect([artOf('frugal'), artOf('high')]).toEqual(['low', 'high'])
})
