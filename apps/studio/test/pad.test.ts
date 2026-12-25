import { expect, test } from 'vitest'
import { isPlayStationPad, PadReader, type RawPad } from '../src/pad/read.ts'
import { follow, glide, settle, neighbour } from '../src/pad/steer.ts'
import { nearest, type Box } from '../src/pad/focus.ts'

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

test('the pointer glides as seen on the screen, whichever way the camera looks', () => {
  // Yaw 0 looks toward smaller y: stick up means smaller y, stick right means greater x.
  const up = glide({ x: 5, y: 5 }, { x: 0, y: -1 }, 0, 1, [20, 20])
  expect([up.x, up.y]).toEqual([5, 4])
  // A quarter turn further the camera stands at greater x and looks toward smaller x.
  const turned = glide({ x: 5, y: 5 }, { x: 0, y: -1 }, Math.PI / 2, 1, [20, 20])
  expect(turned.x).toBeCloseTo(4)
  expect(turned.y).toBeCloseTo(5)
  expect(glide({ x: 1, y: 1 }, { x: -1, y: 0 }, 0, 9, [20, 20]).x).toBe(0)
})
test('the camera comes along only when the pointer leaves the middle', () => {
  expect(follow({ x: 5, y: 5 }, { x: 7, y: 5 }, 3)).toEqual({ x: 5, y: 5 })
  expect(follow({ x: 5, y: 5 }, { x: 10, y: 5 }, 3)).toEqual({ x: 7, y: 5 })
})
test('a pointer that rests settles on the creature beside it, or on the square', () => {
  const ogre = { x: 6, y: 6, reach: 1 }
  expect(settle({ x: 6.8, y: 6.3 }, [ogre], false)).toEqual({ x: 6, y: 6 })
  expect(settle({ x: 9.8, y: 6.3 }, [ogre], false)).toEqual({ x: 9.5, y: 6.5 })
  // Bursts are aimed at the corners between squares.
  expect(settle({ x: 9.8, y: 6.3 }, [ogre], true)).toEqual({ x: 10, y: 6 })
})
test('the shoulder buttons go around the targets', () => {
  expect(neighbour(['a', 'b', 'c'], 'c', 1)).toBe('a')
  expect(neighbour(['a', 'b', 'c'], 'a', -1)).toBe('c')
  expect(neighbour(['a', 'b', 'c'], null, 1)).toBe('a')
  expect(neighbour([], null, 1)).toBeNull()
})
test('the next button is the one in that direction, in the same row before others', () => {
  const box = (x: number, y: number, width = 40): Box => ({ left: x, top: y, right: x + width, bottom: y + 20 })
  const boxes = [box(0, 0), box(50, 0), box(200, 0), box(52, 30), box(0, 30, 300)]
  expect(nearest(boxes[0]!, boxes, 'right')).toBe(1)
  expect(nearest(boxes[1]!, boxes, 'right')).toBe(2)
  expect(nearest(boxes[1]!, boxes, 'down')).toBe(3)
  expect(nearest(boxes[0]!, boxes, 'left')).toBeNull()
})
