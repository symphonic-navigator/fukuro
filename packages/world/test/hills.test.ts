import { expect, it } from 'vitest'
import { buildGround, CELLS, cutSquares, findWay, hillsAt, sees, squareKey, type Ground, type Hill } from '../src/index.ts'

const NOW = { objects: {} }
function land(hills: Hill[], size: [number, number] = [20, 12]): Ground {
  const [w, h] = [size[0] * CELLS, size[1] * CELLS]
  const height = Float32Array.from({ length: w * h }, (_, c) => hillsAt(hills, ((c % w) + 0.5) / CELLS, (Math.floor(c / w) + 0.5) / CELLS))
  return buildGround({ size, shapes: [], terrain: { height, blocks: new Uint8Array(w * h), rough: new Uint8Array(w * h) } })
}
const at = (g: Ground, x: number, y: number) => g.locate(x, y, 0)!
/** Up from the left over four squares, a cliff on all other sides. */
const bluff: Hill = { at: [12, 6], size: [8, 8], height: 10, slope: [0, 0, 4, 0] }

it('rises over its slope and is flat on top', () => {
  const mound: Hill = { at: [10, 6], size: [12, 8], height: 8, slope: 2 }
  expect([3, 4, 5, 6, 10, 15, 16].map((x) => hillsAt([mound], x, 6))).toEqual([0, 0, 4, 8, 8, 4, 0])
  // The corner is round, so it lies lower than either side.
  expect(hillsAt([mound], 5, 3)).toBeLessThan(4)
  expect(hillsAt([{ ...mound, turn: 90 }], 10, 1)).toBeCloseTo(4)
  expect(hillsAt([{ ...mound, round: true, size: [8, 8] }], 13, 6)).toBeCloseTo(4)
  // The highest counts.
  expect(hillsAt([mound, bluff], 14, 6)).toBe(10)
})
it('is walked up over the slope, and not over the cliff', () => {
  const g = land([bluff])
  const way = findWay(g, at(g, 2.5, 6.5), at(g, 14.5, 6.5), NOW)!
  expect(g.heightAt(way.points.at(-1)!)).toBe(10)
  expect(way.cost).toBeCloseTo(12, 0)
  // From the right one has to go all the way around.
  expect(findWay(g, at(g, 18.5, 6.5), at(g, 14.5, 6.5), NOW)!.cost).toBeGreaterThan(15)
  expect(findWay(land([{ ...bluff, slope: 0 }]), at(g, 18.5, 6.5), at(g, 14.5, 6.5), NOW)).toBeNull()
})
it('nobody looks through it', () => {
  const g = land([bluff])
  expect(sees(g, at(g, 2.5, 6.5), at(g, 18.5, 6.5), NOW)).toBe('blocked')
  expect(sees(g, at(g, 15.5, 6.5), at(g, 19.5, 6.5), NOW)).not.toBe('blocked')
})
it('gives a fight heights, solid ground, and steep squares', () => {
  const { map } = cutSquares(land([bluff]), NOW)
  expect(map.heights![squareKey(14, 6)]).toBe(10)
  expect(map.heights![squareKey(9, 6)]).toBe(4)
  expect(map.solid).toContain('14,6')
  expect(map.solid).not.toContain('2,6')
  // 10 feet over 4 squares is not steep, over 2 it is.
  expect(map.steep).toBeUndefined()
  const steep = cutSquares(land([{ ...bluff, slope: [0, 0, 2, 0] }]), NOW).map.steep!
  expect(steep).toContain('8,6')
  expect(steep).not.toContain('14,6')
  // The edge of the cliff: neighbours, but nobody steps down.
  expect(map.ledges).toContain('15,6|16,6')
})
it('flat ground says nothing about hills', () => {
  const { map } = cutSquares(land([]), NOW)
  expect([map.heights, map.solid, map.steep]).toEqual([undefined, undefined, undefined])
})
