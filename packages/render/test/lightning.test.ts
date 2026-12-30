import { expect, test } from 'vitest'
import { brightness, LASTS, NO_LIGHTNING, skyLight } from '../src/lightning.ts'

const pictures = (soft: boolean, light = 1) => Array.from({ length: 180 }, (_, i) => brightness(i / 60, { light, soft }))
/** How often it gets clearly brighter and darker again: by a tenth of white or more. */
function flashes(levels: number[]): number {
  let [count, low, high, rising] = [0, 0, 0, true]
  for (const level of levels) {
    if (rising) { high = Math.max(high, level); if (high - level > 0.1) { count++; rising = false; low = level } }
    else { low = Math.min(low, level); if (level - low > 0.1) { rising = true; high = level } }
  }
  return count
}
test('a lightning flickers, but never more than twice, and then it is dark', () => {
  const full = pictures(false)
  expect(Math.max(...full)).toBeGreaterThan(0.85)
  expect(flashes(full)).toBe(2)
  expect(brightness(LASTS.full, { light: 1 })).toBe(0)
  expect(brightness(0, { light: 1 })).toBe(0)
})
test('the soft one is one weak glow that comes and goes slowly', () => {
  const soft = pictures(true)
  expect(Math.max(...soft)).toBeLessThan(0.25)
  expect(flashes(soft)).toBeLessThanOrEqual(1)
  const steps = soft.slice(1).map((level, i) => Math.abs(level - soft[i]!))
  expect(Math.max(...steps)).toBeLessThan(0.01)
})
test('it is as bright as what arrives of it, and it comes from above', () => {
  expect(brightness(0.04, { light: 0.4 })).toBeCloseTo(0.4)
  const { from } = skyLight(0.1, { light: 1, direction: 90 })
  expect(Math.hypot(...from)).toBeCloseTo(1)
  expect(from[0]).toBeGreaterThan(0.6)
  expect(from[1]).toBeGreaterThan(0.5)
  expect(skyLight(9, { light: 1, direction: 0 })).toBe(NO_LIGHTNING)
})
