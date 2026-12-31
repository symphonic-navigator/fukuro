import { expect, it } from 'vitest'
import { FACE, FEATURES, featureOf } from '../src/index.ts'

/** Points all over a head and the shoulders, both sides alike. */
const rest = Float32Array.from(Array.from({ length: 41 * 41 }, (_, i) => { const [x, y] = [(i % 41 - 20) * 0.005, 1.36 + Math.floor(i / 41) * 0.0085]; return [x, y, 0.09 - Math.abs(x) * 1.3] }).flat())
const far = (by: Float32Array, j: number) => [by[j * 3]!, by[j * 3 + 1]!, by[j * 3 + 2]!] as const

it('every feature has a slider', () => {
  const sliders = FACE.flatMap((it) => it.sliders.map((s) => s.key))
  for (const key of Object.keys(FEATURES)) expect(sliders).toContain(key)
})
it.each(Object.entries(FEATURES))('%s moves something, never far, and leaves the body alone', (_, feature) => {
  const { points, by } = featureOf(feature, rest)
  expect(points.length).toBeGreaterThan(0)
  for (let j = 0; j < points.length; j++) {
    expect(Math.hypot(...far(by, j))).toBeLessThan(0.02)
    expect(rest[points[j]! * 3 + 1]).toBeGreaterThan(1.419)
  }
})
it.each(Object.entries(FEATURES).filter(([key]) => !['noseCrooked', 'lopsided'].includes(key)))('%s does the same on both sides', (_, feature) => {
  const { points, by } = featureOf(feature, rest)
  const all = new Map(Array.from(points, (p, j) => [p, far(by, j)]))
  for (const [p, [x, y, z]] of all) {
    const other = all.get(Math.floor(p / 41) * 41 + 40 - (p % 41))!
    expect(other[0]).toBeCloseTo(-x, 6); expect(other[1]).toBeCloseTo(y, 6); expect(other[2]).toBeCloseTo(z, 6)
  }
})
