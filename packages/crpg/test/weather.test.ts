import { expect, test } from 'vitest'
import { lightning, Storm, StormSchema, underRoof, WeatherSchema, weatherNow } from '../src/index.ts'

/** Always the same numbers for the same seed. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const thunder = { near: 'crack', middle: 'boom', far: 'rumble' }
const storm = StormSchema.parse({ thunder })
/** distance, strength, jitter (0.5 is none), direction */
const bolt = (distance: number, strength: number, off = 0.5) => { const all = [distance, strength, off, 0]; return lightning(storm, () => all.shift()!) }

test('thunder follows after 2 to 4.5 seconds, later from farther away, and never quite the same', () => {
  const all = Array.from({ length: 500 }, (_, i) => lightning(storm, dice(i * 7919 + 1)))
  for (const it of all) expect(it.delay >= 2 && it.delay <= 4.5).toBe(true)
  expect(bolt(0, 1).delay).toBe(2)
  expect(bolt(0.5, 1).delay).toBeCloseTo(3.25)
  expect(bolt(1, 1).delay).toBe(4.5)
  expect(bolt(0.5, 1, 0).delay).toBeCloseTo(2.875)
  expect(bolt(0.5, 1, 1).delay).toBeCloseTo(3.625)
})
test('strength and distance together decide how bright and how loud it is', () => {
  for (const what of ['light', 'loud'] as const) {
    expect(bolt(0.2, 0.9)[what]).toBeGreaterThan(bolt(0.8, 0.9)[what])
    expect(bolt(0.2, 0.9)[what]).toBeGreaterThan(bolt(0.2, 0.3)[what])
    expect(bolt(0, 1)[what]).toBe(1)
    expect(bolt(1, 0)[what]).toBeGreaterThan(0)
  }
  // One sees farther than one hears.
  expect(bolt(1, 1).light).toBeGreaterThan(bolt(1, 1).loud)
  expect(lightning({ ...storm, strength: 0.5 }, () => 0).light).toBeCloseTo(0.5 * bolt(0, 0).light)
})
test('near ones crack, far ones rumble, and the closest recording steps in for a missing one', () => {
  expect([0.1, 0.5, 0.9].map((far) => bolt(far, 1).sound)).toEqual(['crack', 'boom', 'rumble'])
  expect(bolt(0, 1).muffle).toBeGreaterThan(bolt(1, 1).muffle)
  const only = (thunder: object, distance: number) => { const all = [distance, 1, 0.5, 0]; return lightning(StormSchema.parse({ thunder }), () => all.shift()!).sound }
  expect(only({ far: 'rumble' }, 0.1)).toBe('rumble')
  expect(only({ near: 'crack' }, 0.9)).toBe('crack')
  expect(only({}, 0.5)).toBe(null)
})
test('a storm strikes at irregular intervals within its bounds, and each thunder comes after its own delay', () => {
  const clock = new Storm(dice(5))
  const [struck, heard]: [number[], number[]] = [[], []]
  const delays: number[] = []
  for (let i = 0; i < 40000; i++) {
    const { strikes, thunders } = clock.step(0.05, storm)
    for (const it of strikes) (struck.push(i * 0.05), delays.push(it.delay))
    for (const _ of thunders) heard.push(i * 0.05)
  }
  const gaps = struck.slice(1).map((at, i) => at - struck[i]!)
  expect(gaps.length).toBeGreaterThan(30)
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(19.9)
  expect(Math.max(...gaps)).toBeLessThanOrEqual(60.1)
  expect(new Set(gaps.map((it) => Math.round(it))).size).toBeGreaterThan(15)
  heard.forEach((at, i) => expect(Math.abs(at - struck[i]! - delays[i]!)).toBeLessThan(0.11))
})
test('when the storm is over the last thunder still comes, but not in another place', () => {
  const until = (clock: Storm) => { while (clock.step(0.1, storm).strikes.length === 0); }
  const thunders = (clock: Storm) => Array.from({ length: 100 }, () => clock.step(0.1, null).thunders.length).reduce((a, b) => a + b)
  const [one, two] = [new Storm(dice(3)), new Storm(dice(3))]
  until(one); until(two)
  expect(thunders(one)).toBe(1)
  two.clear()
  expect(thunders(two)).toBe(0)
})
test('the first weather that holds counts, and roofs keep it out', () => {
  const all = [WeatherSchema.parse({ when: { state: 'state.dry' } }), WeatherSchema.parse({ around: 'rain' })]
  expect(weatherNow(all, () => true)).toBe(all[0])
  expect(weatherNow(all, () => undefined)).toBe(all[1])
  expect(weatherNow([], () => true)).toBe(null)
  const roofs = [{ at: [5, 5] as [number, number], size: [4, 2] as [number, number] }]
  expect([underRoof(roofs, 6.5, 5.5), underRoof(roofs, 6.5, 6.5)]).toEqual([true, false])
})
test('lightning cannot be set to strike faster than every three seconds', () => {
  expect(StormSchema.safeParse({ every: [1, 5] }).success).toBe(false)
  expect(StormSchema.safeParse({ every: [30, 5] }).success).toBe(false)
})
test('a script says how far and how strong, and the rest is chance', () => {
  const near = lightning(storm, dice(4), { distance: 0, strength: 1 })
  expect([near.light, near.loud, near.delay >= 2 && near.delay < 2.5, near.sound]).toEqual([1, 1, true, 'crack'])
  expect(lightning(storm, dice(4), { strength: 0.1 }).light).toBeLessThanOrEqual(0.1)
  expect(lightning(storm, dice(4), { distance: 7, delay: 0.5, direction: 90, sound: 'bang' })).toMatchObject({ distance: 1, delay: 0.5, direction: 90, sound: 'bang' })
})
test('nobody gets two lightnings within three seconds, not from a script and a storm together either', () => {
  const clock = new Storm(dice(5))
  const quick = StormSchema.parse({ every: [3, 3], thunder })
  const struck: number[] = []
  for (let i = 0; i < 2000; i++) {
    if (clock.step(0.05, quick).strikes.length > 0) struck.push(i * 0.05)
    if (i % 7 === 0 && clock.strike(bolt(0.5, 1))) struck.push(i * 0.05)
  }
  expect(struck.length).toBeGreaterThan(20)
  expect(Math.min(...struck.slice(1).map((at, i) => at - struck[i]!))).toBeGreaterThanOrEqual(2.99)
})
