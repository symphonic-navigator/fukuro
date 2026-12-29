import { expect, test } from 'vitest'
import { groundSeen, lampTurns, nearestLamps, sunRound, type LampTurns, type Ray } from '../src/nearby.ts'

const down = (x: number, y: number, dx: number, dy: number): Ray => ({ from: [x, 10, y], along: [dx, -1, dy] })
const box = (spots: [number, number][]) => [Math.min(...spots.map((p) => p[0])), Math.min(...spots.map((p) => p[1])), Math.max(...spots.map((p) => p[0])), Math.max(...spots.map((p) => p[1]))].map((n) => Math.round(n * 100) / 100)

test('what the picture shows of the ground', () => {
  const rays = [down(50, 40, -1, -1), down(50, 40, 1, -1), down(50, 40, 1, 1), down(50, 40, -1, 1)]
  expect(box(groundSeen(rays, [160, 80], 0))).toEqual([40, 30, 60, 50])
  // Cut off at the edge of the scene.
  expect(box(groundSeen(rays.map((r) => ({ ...r, from: [5, 10, 40] })), [160, 80], 0))).toEqual([0, 30, 15, 50])
  expect(groundSeen(rays.map((r) => ({ ...r, from: [-50, 10, 40] })), [160, 80], 0)).toEqual([])
  // A look to the horizon ends in the fog and not in infinity.
  expect(groundSeen([down(50, 40, -1, 0), down(50, 40, 1, 0), { from: [50, 10, 40], along: [0.5, 0.1, 1] }, { from: [50, 10, 40], along: [-0.5, 0.1, 1] }], [160, 80], 0).flat().every(Number.isFinite)).toBe(true)
})
test('the round of the sun covers the picture and stays put for small moves', () => {
  const whole = { x: 80, y: 40, reach: 92 }
  const seen = (x: number, y: number, r = 10): [number, number][] => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]]
  const covers = (round: { x: number; y: number; reach: number }, spots: [number, number][]) => spots.every(([x, y]) => Math.hypot(x - round.x, y - round.y) <= round.reach)
  const first = sunRound(seen(50, 40), null, whole)
  expect(first.reach).toBeLessThan(25)
  expect(covers(first, seen(50, 40))).toBe(true)
  expect(sunRound(seen(50.5, 40), first, whole)).toBe(first)
  const moved = sunRound(seen(70, 40), first, whole)
  expect(moved).not.toBe(first)
  expect(covers(moved, seen(70, 40))).toBe(true)
  // Closer: the old one is too coarse. Everything at once: the whole scene.
  expect(sunRound(seen(50, 40, 2), first, whole).reach).toBeLessThan(first.reach)
  expect(sunRound(seen(80, 40, 60), first, whole)).toBe(whole)
})
test('a small scene keeps one shadow for all of it', () => {
  const whole = { x: 8, y: 6, reach: 12 }
  expect(sunRound([[0, 0], [16, 0], [16, 12], [0, 12]], null, whole)).toBe(whole)
})
test('the nearest lamps shine, and whoever stays keeps their light', () => {
  const lamps = [0, 10, 20, 30, 40].map((x) => ({ x, y: 0 }))
  expect(nearestLamps(lamps, [], { x: 0, y: 0 }, 3)).toEqual([0, 1, 2])
  expect(nearestLamps(lamps, [0, 1, 2], { x: 21, y: 0 }, 3)).toEqual([3, 1, 2])
  // Not back and forth in the middle between two.
  expect(nearestLamps(lamps, [0, 1, 2], { x: 16, y: 0 }, 3)).toEqual([0, 1, 2])
  expect(nearestLamps(lamps.slice(0, 2), [], { x: 9, y: 0 }, 3)).toEqual([0, 1, null])
})

test('lamps draw their shadows in turn, but not those whose light is out of the picture', () => {
  const turns = (inPicture: boolean[][]) => {
    let old: LampTurns = { inside: inPicture[0]!, last: -1 }
    return inPicture.slice(1).map((inside) => {
      const next = lampTurns(inside, old, true)
      old = next
      return next.draw
    })
  }
  expect(turns([[true, true], [true, true], [true, true], [true, true]])).toEqual([[0], [1], [0]])
  expect(turns([[true, false], [true, false], [true, false]])).toEqual([[0], [0]])
  expect(turns([[false, false], [false, false]])).toEqual([[]])
  // Whoever comes into the picture may have an old shadow, and must not wait for a turn.
  expect(turns([[true, false, false], [true, false, false], [true, true, true], [true, true, true]])).toEqual([[0], [1, 2], [0]])
  expect(lampTurns([true, true], { inside: [true, true], last: 0 }, false)).toEqual({ inside: [true, true], last: 0, draw: [] })
  expect(lampTurns([true, true], { inside: [true, false], last: 0 }, false).draw).toEqual([1])
})
