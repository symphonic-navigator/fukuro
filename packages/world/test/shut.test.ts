// Ways around what nobody should walk into, and through it if there is no other.
import { describe, expect, it } from 'vitest'
import { along, buildGround, cutWay, findWay, placeNear, shutAt, shutOn, steer, type CellEffect, type Ground, type Location, type Now } from '../src/index.ts'
import { floor, wall } from './rooms.ts'

const at = (g: Ground, x: number, y: number): Location => g.locate(x, y, 0)!
const lies = (x: number, y: number, w: number, h: number, of = 'fire'): CellEffect => ({ area: { at: [x + w / 2, y + h / 2], size: [w, h] }, layer: 0, shut: true, of })
const now = (...effects: CellEffect[]): Now => ({ objects: {}, effects })
const met = (g: Ground, way: { points: Location[]; cost: number }, n: Now) => { let count = 0; for (let far = 0; far <= way.cost; far += 0.05) if (shutAt(g, along(way as never, far).at, n).length > 0) count++; return count }

describe('what is shut', () => {
  // Two rooms, a door in the middle and a gap at the far end.
  const g = buildGround({ size: [40, 12], shapes: [floor([40, 12]), wall([0, 6], [4, 6]), wall([6, 6], [36, 6])] })
  const [a, b] = [at(g, 5, 2), at(g, 5, 10)]
  it('is gone around, however long that is', () => {
    const fire = now(lies(4, 5, 2, 2))
    expect(findWay(g, a, b, now())!.cost).toBeCloseTo(8, 0)
    const way = findWay(g, a, b, fire)!
    expect(way.cost).toBeGreaterThan(60)
    expect([way.through, met(g, way, fire)]).toEqual([undefined, 0])
  })
  it('is gone through if there is no other way, by the shortest part of it, and the way says where', () => {
    const both = now(lies(4, 5, 2, 2, 'fire'), lies(36, 3, 4, 6, 'ice'))
    const way = findWay(g, a, b, both)!
    expect(way.through!.of).toEqual(['fire'])
    const edge = along(way, way.through!.spent).at
    expect(edge.y).toBeGreaterThan(4.6)
    // The wall is half a square thick on this side, and beside the fire it is free.
    expect(edge.y).toBeLessThanOrEqual(5.5)
    const cut = cutWay(way, way.through!.spent)
    expect([met(g, cut, both), cut.cost]).toEqual([0, way.through!.spent])
    expect(cut.points.at(-1)).toMatchObject({ x: expect.closeTo(edge.x), y: expect.closeTo(edge.y) })
  })
  it('does not keep anybody who stands in it from leaving it', () => {
    const way = findWay(g, a, at(g, 20, 2), now(lies(2, 0, 6, 5)))!
    expect(way.through).toBeUndefined()
    expect(shutAt(g, a, now(lies(2, 0, 6, 5)))).toEqual(['fire'])
  })
  it('that comes up on the way is seen ahead', () => {
    const way = findWay(g, a, at(g, 30, 2), now())!
    expect(shutOn(g, way, now(lies(20, 0, 3, 6)), 0, 3)).toBeUndefined()
    expect(shutOn(g, way, now(lies(20, 0, 3, 6)), 13, 3)).toMatchObject({ of: ['fire'] })
  })
  it('is no place to stand, and a wall for whoever is steered', () => {
    const fire = now(lies(10, 0, 4, 6))
    expect(placeNear(g, at(g, 11, 2), fire)!.x).toBeLessThan(10)
    expect(steer(g, at(g, 8, 2), [1, 0], 5, fire).x).toBeLessThan(10)
  })
  it('makes no difference to anybody if there is none', () => {
    expect(findWay(g, a, b, { objects: {}, effects: [] })).toEqual(findWay(g, a, b, { objects: {} }))
  })
  it('fifty patches in a large place are found around in time', () => {
    const large = buildGround({ size: [120, 120], shapes: [floor([120, 120])] })
    const many = now(...Array.from({ length: 50 }, (_, i) => lies(10 + (i % 10) * 10, 10 + Math.floor(i / 10) * 20 + (i % 3) * 3, 6, 6, String(i))))
    findWay(large, at(large, 2, 2), at(large, 3, 3), many)
    const before = performance.now()
    const way = findWay(large, at(large, 2, 2), at(large, 118, 118), many)!
    expect(performance.now() - before).toBeLessThan(1500)
    expect([way.through, met(large, way, many)]).toEqual([undefined, 0])
  })
})
