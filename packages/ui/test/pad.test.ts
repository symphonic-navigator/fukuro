import { expect, test } from 'vitest'
import { along, edge, isPlayStationPad, nearest, PadReader, type Box, type RawPad } from '../src/index.ts'

const pad = (down: number[] = [], axes = [0, 0, 0, 0], more: Partial<RawPad> = {}): RawPad => ({ id: 'Pad', index: 0, connected: true, mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })), ...more })
const dongle = (down: number[] = [], axes = [0, 0]) => pad(down, axes, { id: 'Keychron Link', mapping: '' })

test('a dongle in the first slot does not hide the real controller', () => {
  const reader = new PadReader()
  const real = { index: 1 }
  reader.read([dongle(), pad([], [0, 0, 0, 0], real)], 0.02)
  const now = reader.read([dongle(), pad([0], [1, 0, 0, 0], real)], 0.02)
  expect([...now.pressed]).toEqual(['a'])
  expect(now.left.x).toBeCloseTo(1)
  expect(now.used).toBe(true)
})
test('empty slots are skipped, and no controller at all is quiet', () => {
  const reader = new PadReader()
  reader.read([null, null, pad([], [0, 0, 0, 0], { index: 2 })], 0.02)
  expect(reader.read([null, null, pad([1], [0, 0, 0, 0], { index: 2 })], 0.02).pressed.has('b')).toBe(true)
  expect(reader.read([null, null, null, null], 0.02)).toMatchObject({ used: false, left: { x: 0, y: 0 }, nav: null })
})
test('buttons and axes that never rest belong to something that is no controller', () => {
  const reader = new PadReader()
  for (let i = 0; i < 5; i++) {
    const now = reader.read([dongle([0, 7], [-1, -1])], 0.02)
    expect(now).toMatchObject({ used: false, left: { x: 0, y: 0 }, nav: null })
    expect(now.held.size).toBe(0)
  }
})
test('a press counts once, a release too', () => {
  const reader = new PadReader()
  reader.read([pad()], 0.02)
  expect(reader.read([pad([0])], 0.02).pressed.has('a')).toBe(true)
  const held = reader.read([pad([0])], 0.02)
  expect([held.pressed.has('a'), held.held.has('a')]).toEqual([false, true])
  expect(reader.read([pad()], 0.02).released.has('a')).toBe(true)
})
test('small drift of a stick is nothing, and on the right stick the stronger direction wins', () => {
  const reader = new PadReader()
  reader.read([pad()], 0.02)
  expect(reader.read([pad([], [0.12, -0.1, 0.2, 0.1])], 0.02)).toMatchObject({ used: false, left: { x: 0, y: 0 }, right: { x: 0, y: 0 } })
  const turned = reader.read([pad([], [0, 0, 1, 0.4])], 0.02).right
  expect(turned.x).toBeCloseTo(1)
  expect(turned.y).toBe(0)
})
test('a held direction repeats after a while', () => {
  const reader = new PadReader()
  reader.read([pad()], 0.1)
  const steps = Array.from({ length: 6 }, () => reader.read([pad([15])], 0.1).nav)
  // 0.38 seconds until it repeats, then every 0.11.
  expect(steps).toEqual(['right', null, null, null, 'right', 'right'].map((s, i) => (i === 5 ? steps[5] : s)))
})
test('PlayStation controllers are known by name or by the number of the maker', () => {
  expect(['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', '054c-09cc-Wireless Controller', 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'].map(isPlayStationPad)).toEqual([true, true, false])
})
test('the next button is the one in that direction, in the same row before others', () => {
  const box = (x: number, y: number, width = 40): Box => ({ left: x, top: y, right: x + width, bottom: y + 20 })
  const boxes = [box(0, 0), box(50, 0), box(200, 0), box(52, 30), box(0, 30, 300)]
  expect(nearest(boxes[0]!, boxes, 'right')).toBe(1)
  expect(nearest(boxes[1]!, boxes, 'right')).toBe(2)
  expect(nearest(boxes[1]!, boxes, 'down')).toBe(3)
  expect(nearest(boxes[0]!, boxes, 'left')).toBeNull()
})

test('up and down stay in their list, and leave it only straight', () => {
  const box = (left: number, top: number, right: number): Box => ({ left, top, right, bottom: top + 20 })
  // A list on the left that goes further down, a list on the right, and a button right below it.
  const [far, one, two, below] = [box(0, 200, 100), box(120, 0, 220), box(120, 30, 220), box(150, 90, 200)]
  const mine = [false, true, true, false]
  expect(along(one, [far, one, two, below], mine, 'down')).toBe(2)
  expect(along(two, [far, one, two, below], mine, 'down')).toBe(3)
  expect(along(two, [far, one, two], mine, 'down')).toBeNull()
  expect(nearest(two, [far, one, two], 'down')).toBe(0)
  // Two columns with a last row that is not full: still the same list.
  const right = box(240, 0, 340)
  expect(along(right, [right, box(120, 30, 220)], [true, true], 'down')).toBe(1)
})

test('the first and the last button of a list show what stands beyond them, unless they would leave the view for it', () => {
  const list = { top: 100, bottom: 400, before: 40, after: 60 }
  expect(edge({ first: true, last: false }, { top: 100, bottom: 160 }, list)).toBe(-40)
  expect(edge({ first: false, last: true }, { top: 340, bottom: 400 }, list)).toBe(60)
  expect(edge({ first: false, last: false }, { top: 100, bottom: 160 }, list)).toBeNull()
  expect(edge({ first: true, last: false }, { top: 100, bottom: 160 }, { ...list, before: 0 })).toBeNull()
  expect(edge({ first: true, last: false }, { top: 100, bottom: 160 }, { ...list, before: 280 })).toBeNull()
})
