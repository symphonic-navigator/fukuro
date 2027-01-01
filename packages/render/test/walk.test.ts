import { expect, test } from 'vitest'
import { secondsASquare, smoothWay } from '../src/walk.ts'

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
test('told a pace everybody walks at it, only whoever is nimbler than a person stays ahead', () => {
  // Somebody, a knight, a brute in iron, and a wolf.
  const own = [undefined, 0.32, 0.42, 0.16]
  expect(own.map((it) => secondsASquare(it, 4))).toEqual([0.25, 0.25, 0.25, 0.125])
  expect(own.map((it) => secondsASquare(it, 2))).toEqual([0.5, 0.5, 0.5, 0.25])
  expect(own.map((it) => secondsASquare(it, null))).toEqual([0.16, 0.32, 0.42, 0.16])
})
