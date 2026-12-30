import { expect, test } from 'vitest'
import { DIE, falling, showing, solid, TEN, tenthFaces, tenths, turned } from '../src/die.ts'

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
test('a ten-sided die: flat sides, every number once, opposite sides add up to 9', () => {
  expect(TEN.map((s) => s.number).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  for (const side of TEN) {
    const far = side.corners.map((c) => c.reduce((sum, v, k) => sum + v * side.out[k]!, 0))
    for (const it of far) expect(it).toBeCloseTo(far[0]!, 9)
    expect(far[0]).toBeGreaterThan(0)
    expect(side.number + TEN.find((o) => o.out.every((v, k) => Math.abs(v + side.out[k]!) < 1e-9))!.number).toBe(9)
    for (const matrix of [showing(side.number, TEN), falling(side.number, 1, { x: 2, y: 1 }, TEN).matrix]) expect(turned(matrix, side.out)[2]).toBeCloseTo(1, 6)
  }
})
test('two of them show every number up to 100, and their paint never lies about it', () => {
  expect([1, 20, 57, 100].map(tenths)).toEqual([{ tens: 0, ones: 1 }, { tens: 2, ones: 0 }, { tens: 5, ones: 7 }, { tens: 0, ones: 0 }])
  expect(tenthFaces(57, 21)).toEqual({ tens: 'mmhhhhhhhh', ones: '       h  ' })
  for (let value = 1; value <= 100; value++) {
    const [top, faces] = [tenths(value), tenthFaces(value, 21)]
    expect([faces.tens[top.tens], faces.ones[top.ones]]).toEqual(Array(2).fill(value >= 21 ? 'h' : 'm'))
  }
})
test('dice for damage: flat sides, every number, and the one that was rolled lies on top', () => {
  for (const [sides, count] of [[2, 6], [3, 6], [4, 4], [6, 6], [8, 8], [10, 10], [12, 12], [20, 20]] as const) {
    const die = solid(sides)!
    expect(die).toHaveLength(count)
    expect([...new Set(die.map((s) => s.number))].sort((a, b) => a - b)).toEqual(Array.from({ length: sides }, (_, i) => i + (sides === 10 ? 0 : 1)))
    for (const side of die) {
      const far = side.corners.map((c) => c.reduce((sum, v, k) => sum + v * side.out[k]!, 0))
      for (const it of far) expect(it).toBeCloseTo(far[0]!, 9)
      expect(far[0]).toBeGreaterThan(0)
      const other = die.find((o) => o.out.every((v, k) => Math.abs(v + side.out[k]!) < 1e-9))
      if (sides >= 6 && sides !== 10) expect(side.number + other!.number).toBe(sides + 1)
      for (const matrix of [showing(side.number, die), falling(side.number, 1, { x: 2, y: 1 }, die).matrix]) {
        const seen = die.map((s) => ({ number: s.number, z: turned(matrix, s.out)[2] })).sort((a, b) => b.z - a.z)[0]!
        expect(seen.number).toBe(side.number)
      }
    }
  }
  expect(solid(100)).toBeNull()
})
