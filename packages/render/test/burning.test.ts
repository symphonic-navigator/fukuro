import { expect, test } from 'vitest'
import { BURNING, scorchedAt } from '../src/burning.ts'

const moments = Array.from({ length: 581 }, (_, i) => i / 100)
test('whoever burns leaps, runs, stares and is gone, in this order', () => {
  expect([...new Set(moments.map((t) => scorchedAt(t).does))]).toEqual(['stands', 'flies', 'runs', 'stares', 'is-gone'])
})
test('nobody leaves their square, and nobody jumps from one picture to the next', () => {
  for (const [i, t] of moments.entries()) {
    const at = scorchedAt(t)
    expect(Math.hypot(at.x, at.y)).toBeLessThan(0.5)
    expect(at.up).toBeGreaterThanOrEqual(0)
    const before = scorchedAt(moments[Math.max(0, i - 1)]!)
    expect(Math.hypot(at.x - before.x, at.y - before.y), `at ${t}`).toBeLessThan(0.08)
  }
})
test('the eyes are there from the soot on, blink, and close at the end', () => {
  expect(scorchedAt(BURNING.black - 0.01).eyes).toBeNull()
  const open = moments.filter((t) => t >= BURNING.black && t < BURNING.closes).map((t) => scorchedAt(t).eyes)
  expect([Math.max(...open.map(Number)), Math.min(...open.map(Number))]).toEqual([1, 0])
  expect(scorchedAt(BURNING.over).eyes).toBeNull()
})
test('the heap is there when the figure is gone', () => {
  expect(scorchedAt(BURNING.falls).heap).toBe(0)
  expect(scorchedAt(BURNING.over)).toMatchObject({ does: 'is-gone', heap: 1, burns: false })
})
