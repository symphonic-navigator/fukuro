import { expect, it } from 'vitest'
import { atLeast, flightOf, GREAT, NEAR, keepInside, rateFor, SHORT, turnTo } from '../src/flight.ts'

const start = { at: [3, 3] as [number, number], rotation: 45, tilt: 48, zoom: 20 }
const [from, to] = [{ x: 5, y: 5 }, { x: 6, y: 5 }]

it('ends beside the two of them, after it has gone around at least so far', () => {
  for (let rotation = 0; rotation < 360; rotation += 15) for (const least of [45, 170]) {
    const turn = turnTo(rotation, from, to, least)
    expect(Math.abs(turn)).toBeGreaterThanOrEqual(least)
    expect(Math.abs(turn)).toBeLessThanOrEqual(least + 130)
    // The blow goes along x, and from the side means looking along y.
    expect(Math.abs(Math.cos(((rotation + turn) * Math.PI) / 180))).toBeCloseTo(Math.cos((25 * Math.PI) / 180))
  }
  expect(turnTo(10, from, to, 0)).toBe(0)
})
it('goes on to the other side when somebody would stand before them', () => {
  const turn = turnTo(0, from, to, 45)
  const angle = (turn * Math.PI) / 180
  const before = { x: 5.5 + Math.sin(angle) * 2, y: 5 + Math.cos(angle) * 2 }
  expect(turnTo(0, from, to, 45, [before])).not.toBe(turn)
  expect(turnTo(0, from, to, 45, [{ x: 20, y: 20 }])).toBe(turn)
})
it('looks for a side with room behind it, and stays in the room', () => {
  const turn = turnTo(0, from, to, 45)
  const shut = (_: object, rotation: number) => (Math.abs(rotation - turn) < 1 ? 1 : Infinity)
  expect(turnTo(0, from, to, 45, [], 6, shut)).not.toBe(turn)
  expect(keepInside(6, Infinity, 6, 1 / 60)).toBe(6)
  let zoom = 6
  for (let i = 0; i < 60; i++) zoom = keepInside(6, 4, zoom, 1 / 60)
  expect(zoom).toBeCloseTo(3.6)
  expect(keepInside(6, 0.5, 2.6, 1)).toBeCloseTo(2.6)
  for (let i = 0; i < 120; i++) zoom = keepInside(6, Infinity, zoom, 1 / 60)
  expect(zoom).toBeCloseTo(6, 1)
})
it('begins where the camera is, and comes close without ever going back', () => {
  const fly = flightOf(start, from, to, SHORT)
  expect(fly(0, { x: 5.6, y: 5 })).toEqual(start)
  const end = fly(1, { x: 5.6, y: 5 })
  expect([end.at, end.zoom, end.tilt]).toEqual([[5.6, 5], SHORT.close, SHORT.tilt])
  const close = flightOf({ ...start, zoom: 4, tilt: 10 }, from, to, SHORT)(1, { x: 5.6, y: 5 })
  expect([close.zoom, close.tilt]).toEqual([4, 10])
})
it('stays farther away from giants, and does not turn when it only comes near', () => {
  expect(flightOf(start, from, { ...to, tall: 2.7 }, GREAT)(1, to).zoom).toBeCloseTo(GREAT.close * 2)
  expect(flightOf(start, from, to, NEAR)(1.3, to).rotation).toBe(start.rotation)
})
it('a blow lands when the flight is over, and is slowest just before', () => {
  for (const [table, wall] of [[0.25, 0.6], [0.45, 2.4], [0.1, 5]] as const) {
    let [left, rates, t] = [table, [] as number[], 0]
    for (; left > 0 && t < wall * 2; t += 1 / 60) {
      const rate = t < wall ? rateFor(left, wall - t) : 1
      rates.push(rate)
      left -= rate / 60
    }
    expect(t).toBeGreaterThan(wall * 0.8)
    expect(t).toBeLessThan(wall + 0.15)
    expect(rates[Math.floor(wall * 0.75 * 60)]!).toBeLessThan(rates[0]!)
  }
})
it('never hurries a slow blow', () => {
  expect(atLeast(0.6, 1)).toBeCloseTo(1.3)
  expect(rateFor(5, 1)).toBe(1)
})
it('the short one costs hardly any time', () => {
  expect(SHORT.seconds + SHORT.after).toBeLessThan(1)
})
