import { expect, test } from 'vitest'
import { heardFrom, landed, platformAt, treadOf } from '../src/steps.ts'

test('a foot comes down once in every round', () => {
  const tread = { at: [0.1, 0.35], every: 0.5 }
  let count = 0
  for (let i = 0; i < 100; i++) if (landed(tread, i * 0.02, (i + 1) * 0.02)) count++
  expect(count).toBe(8)
  expect(landed(tread, 1, 1)).toBe(false)
  // A pause, or another movement: nobody makes up for lost steps.
  expect(landed(tread, 0, 3)).toBe(false)
})
test('the moments are where each foot begins to stay down', () => {
  const left = [3, 2, 1, 0, 0, 0, 0, 0, 1, 2]
  const right = [0, 0, 0, 1, 2, 3, 2, 1, 0, 0]
  const tread = treadOf([left, right], 1)!
  expect(tread.every).toBe(1)
  expect(tread.at).toEqual([0.3, 0.8])
  expect(treadOf([[1, 1, 1]], 1)).toBeNull()
  // Two strides in one clip, with a foot that rolls off in between.
  expect(treadOf([[9, 0, 1, 3, 0, 9, 0, 1, 3, 0]], 1)!.at).toEqual([0.1, 0.6])
})
test('whoever walks on a bridge hears the bridge, and whoever walks under it does not', () => {
  const bridge = { at: { x: 5, y: 5 }, along: { x: 1, y: 0 }, half: [3, 1] as const, low: 2, high: 2, surface: 'boards' }
  const stairs = { at: { x: 1, y: 5 }, along: { x: 1, y: 0 }, half: [1, 1] as const, low: 0, high: 2, surface: 'stone' }
  const on = (x: number, y: number, lift: number) => platformAt([bridge, stairs], { x, y }, lift)?.surface
  expect([on(5, 5, 2), on(5, 5, 0), on(5, 7, 2), on(1, 5, 1), on(1.5, 5, 1.5)]).toEqual(['boards', undefined, undefined, 'stone', 'stone'])
})
test('what is far away is quieter, and what is on the left comes from the left', () => {
  expect(heardFrom(0, 0, 20)).toEqual({ pan: 0, near: 1 })
  expect(heardFrom(-0.4, 9, 20).near).toBeCloseTo(0.5)
  expect(heardFrom(-7, 9, 20).pan).toBe(-1)
  expect(heardFrom(0, 0, 60).near).toBeLessThan(heardFrom(0, 0, 20).near)
})
