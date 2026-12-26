import { expect, test } from 'vitest'
import { DIE, falling, showing, turned } from '../src/die.ts'

const numbers = Array.from({ length: 20 }, (_, i) => i + 1)
const top = (matrix: Parameters<typeof turned>[0]) => DIE.map((s) => ({ number: s.number, z: turned(matrix, s.out)[2] })).sort((a, b) => b.z - a.z)[0]!

test('a real die: every number once, opposite sides add up to 21', () => {
  expect(DIE.map((s) => s.number).sort((a, b) => a - b)).toEqual(numbers)
  for (const side of DIE) {
    const other = DIE.find((o) => o.out.every((v, k) => Math.abs(v + side.out[k]!) < 1e-9))!
    expect(side.number + other.number).toBe(21)
  }
})
test('it falls on the number it is told, from wherever it comes', () => {
  for (const n of numbers) {
    expect(top(showing(n))).toMatchObject({ number: n, z: expect.closeTo(1, 6) })
    for (const direction of [{ x: 1, y: 0 }, { x: -3, y: 2 }, { x: 0, y: 0 }]) {
      const end = falling(n, 1, direction)
      expect(top(end.matrix)).toMatchObject({ number: n, z: expect.closeTo(1, 6) })
      expect(end).toMatchObject({ way: 1, height: 0 })
    }
  }
})
test('it only moves forward and never sinks into the table', () => {
  let way = -1
  for (let t = 0; t <= 1; t += 0.01) {
    const fall = falling(7, t, { x: 1, y: 1 })
    expect(fall.way).toBeGreaterThanOrEqual(way)
    expect(fall.height).toBeGreaterThanOrEqual(0)
    way = fall.way
  }
})
