import { expect, test } from 'vitest'
import { asideFor, SLIP, type Table } from '../src/game/dice-place.ts'

/** A window in pixels, with an interface of this scale, as the tray measures it. */
const table = (width: number, height: number, scale = 1, more: Partial<Table> = {}): Table => {
  const [w, h] = [width / scale, height / scale]
  return { width: w, height: h, taken: 0, top: 0, unit: Math.max(15, Math.min(30, width * 0.0118, height * 0.021)), size: Math.round(Math.max(92, Math.min(150, Math.min(w, h) * 0.17))), map: null, fight: true, ...more }
}

test('in a wide window the die and its slips lie right of the middle, at every scale', () => {
  for (const [width, height] of [[2573, 1053], [2560, 1080], [3440, 1440]] as const) for (const scale of [1, 1.5, 2]) {
    const it = table(width, height, scale)
    const at = asideFor(it, 0)!
    expect(at.x - 0.6 * it.size).toBeGreaterThan(it.width / 2)
    expect(at.x + 0.6 * it.size + SLIP.width).toBeLessThan(it.width)
    // Above the skills, with the dice for the damage below it.
    expect(at.y - size(it)).toBeGreaterThanOrEqual(0)
    expect(at.y + 1.3 * it.size).toBeLessThan(it.height - 180)
  }
})
const size = (it: Table) => it.size / 2
test('in 16:9, in a small window and on a phone it lies beside whom it is about, as before', () => {
  for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [844, 390], [390, 844]] as const) expect(asideFor(table(width, height), 0)).toBeNull()
})
test('it keeps away from the small map: below it, or left of it where there is no height', () => {
  const below = table(2573, 1053, 1, { fight: false, map: { left: 2245, bottom: 330 } })
  expect(asideFor(below, 0)!.y - size(below)).toBeGreaterThan(330)
  const beside = table(2573, 1053, 1.5, { fight: false, map: { left: 1475, bottom: 301 } })
  expect(asideFor(beside, 0)!.x + 0.6 * beside.size + SLIP.width).toBeLessThan(1475)
})
test('an open log takes its part of the window', () => {
  const it = table(2573, 1053, 1, { taken: 620 })
  expect(asideFor(it, 0)!.x + 0.6 * it.size + SLIP.width).toBeLessThan(2573 - 620)
})
test('several at once lie below each other, then in a second column', () => {
  const it = table(2573, 1053)
  const all = [0, 1, 2, 3].map((lane) => asideFor(it, lane, 4)!)
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(Math.abs(a.x - b.x) > 1.2 * it.size + SLIP.width || Math.abs(a.y - b.y) > 1.8 * it.size).toBe(true)
  // Enlarged, four of them would cover the middle and leave the window.
  expect(asideFor(table(2573, 1053, 1.5), 0, 4)).toBeNull()
})
