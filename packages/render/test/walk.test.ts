import { expect, test } from 'vitest'
import { paceFor, smoothWay } from '../src/walk.ts'

const p = (x: number, y: number) => ({ x, y })
test('a straight walk stays straight', () => {
  const way = smoothWay([p(0, 0), p(1, 0), p(2, 0), p(3, 0)])
  expect(way.length).toBeCloseTo(3)
  expect(way.at(1.5).x).toBeCloseTo(1.5)
  expect(way.at(1.5).y).toBe(0)
})
test('one step, and none', () => {
  expect(smoothWay([p(0, 0), p(1, 1)]).at(9)).toMatchObject(p(1, 1))
  expect(smoothWay([p(2, 2)]).at(1)).toMatchObject(p(2, 2))
})
test('a corner is rounded, with both ends where they belong', () => {
  const way = smoothWay([p(0, 0), p(1, 0), p(1, 1)])
  expect(way.length).toBeLessThan(2)
  expect(way.at(0)).toMatchObject(p(0, 0))
  expect(way.at(way.length)).toMatchObject(p(1, 1))
  // The inner corner of a wall at (0.5, 0.5) stays out of reach.
  for (let d = 0; d <= way.length; d += 0.05) expect(Math.hypot(way.at(d).x - 0.5, way.at(d).y - 0.5)).toBeGreaterThan(0.35)
})
test('a zigzag turns softly', () => {
  const way = smoothWay([p(0, 0), p(1, 0), p(2, 1), p(3, 1), p(4, 2), p(5, 2)])
  let [last, sharpest] = [0, 0]
  for (let d = 0.02; d < way.length; d += 0.02) {
    const { dx, dy } = way.at(d)
    sharpest = Math.max(sharpest, Math.abs(Math.atan2(dy, dx) - last))
    last = Math.atan2(dy, dx)
  }
  expect(sharpest).toBeLessThan(Math.PI / 12)
})

test('heroes move as fast as the player says, whatever body they have', () => {
  for (const walk of [0.17, 0.22, 0.32, 0.42, undefined]) expect(paceFor(4, walk, true)).toBe(4)
})
test('whoever is quick by nature stays quicker than people, and nobody holds a fight up', () => {
  // A wolf, by its body 0.17 seconds for a square, beside people with 0.32.
  expect(paceFor(4, 0.17, false)).toBeCloseTo(4 * 0.32 / 0.17)
  expect(paceFor(2, 0.17, false)).toBeCloseTo(2 * 0.32 / 0.17)
  expect(paceFor(4, 0.42, false)).toBe(4)
  expect(paceFor(4, undefined, false)).toBe(4)
})
