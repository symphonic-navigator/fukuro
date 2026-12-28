import { expect, test } from 'vitest'
import { KeyPad, PadReader, together } from '../src/index.ts'
import { KEY_NAMES } from '../src/skin/frame.tsx'

test('keys are the buttons of a window, once for each press', () => {
  const keys = new KeyPad()
  expect(keys.press({ key: 'Enter' })).toBe(true)
  expect([...keys.read(0.02).pressed]).toEqual(['a'])
  keys.press({ key: 'Enter', repeat: true })
  const held = keys.read(0.02)
  expect([held.pressed.size, held.held.has('a'), held.used]).toEqual([0, true, true])
  keys.release('Enter')
  expect([...keys.read(0.02).released]).toEqual(['a'])
  expect(keys.read(0.02).used).toBe(false)
})
test('Shift is remembered as long as it is held, so that arrows can mark a row', () => {
  const keys = new KeyPad()
  keys.press({ key: 'Shift', shiftKey: true })
  keys.press({ key: 'ArrowDown', shiftKey: true })
  expect([keys.shift, keys.read(0.02).nav]).toEqual([true, 'down'])
  keys.release('Shift')
  expect(keys.shift).toBe(false)
})
test('Tab goes to the next one, and with Shift back', () => {
  const keys = new KeyPad()
  keys.press({ key: 'Tab', shiftKey: true })
  expect([...keys.read(0.02).pressed]).toEqual(['lt'])
  keys.release('Tab')
  keys.read(0.02)
  keys.press({ key: 'Tab' })
  expect([...keys.read(0.02).pressed]).toEqual(['rt'])
})
test('arrows and WASD are the left stick, two of them point between', () => {
  const keys = new KeyPad()
  keys.press({ key: 'ArrowUp' })
  expect(keys.read(0.02)).toMatchObject({ left: { x: 0, y: -1 }, nav: 'up' })
  keys.press({ key: 'D' })
  expect(keys.read(0.02).left.x).toBeCloseTo(Math.SQRT1_2)
})
test('a direction that was only tapped still counts as one step', () => {
  const keys = new KeyPad()
  keys.press({ key: 'ArrowDown' })
  keys.release('ArrowDown')
  expect(keys.read(0.02).nav).toBe('down')
  expect(keys.read(0.02).nav).toBe(null)
})
test('whoever writes keeps the letters, the blank and the way to the sides', () => {
  const keys = new KeyPad()
  expect(['x', 'e', ' ', 'ArrowLeft', 'Q'].map((key) => keys.press({ key }, true))).toEqual([false, false, false, false, false])
  expect(['ArrowDown', 'Enter', 'Escape'].map((key) => keys.press({ key }, true))).toEqual([true, true, true])
})
test('a key can hold a button for a while', () => {
  const keys = new KeyPad()
  keys.hold('r', 'rt')
  expect(keys.read(0.02).held.has('rt')).toBe(true)
  keys.release('R')
  expect(keys.read(0.02).released.has('rt')).toBe(true)
  keys.hold('c', 'x')
  keys.clear()
  expect(keys.read(0.02)).toMatchObject({ used: false, held: new Set(), released: new Set() })
})
test('a controller and the keys can be used together', () => {
  const keys = new KeyPad()
  keys.press({ key: 'q' })
  keys.press({ key: 'ArrowLeft' })
  const now = together(new PadReader().read([], 0.02), keys.read(0.02))
  expect([[...now.pressed], now.left.x, now.nav]).toEqual([['lb'], -1, 'left'])
})

test('every button that a window names has a key', () => {
  const said = (['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'rs', 'up', 'down', 'left', 'right'] as const).map((button) => {
    const name = KEY_NAMES[button]!
    const keys = new KeyPad()
    keys.press({ key: { Esc: 'Escape', '⇧Tab': 'Tab', PgUp: 'PageUp', PgDn: 'PageDown' }[name] ?? name, shiftKey: name.startsWith('⇧') })
    return [...keys.read(0.02).pressed]
  })
  expect(said).toEqual([['a'], ['b'], ['x'], ['y'], ['lb'], ['rb'], ['lt'], ['rt'], ['rs'], ['up'], ['down'], ['left'], ['right']])
})
test('page up and down, comma and point are the cross, and do not move the light', () => {
  const keys = new KeyPad()
  keys.press({ key: 'PageUp' })
  expect(keys.read(0.02)).toMatchObject({ pressed: new Set(['up']), nav: null, left: { x: 0, y: 0 } })
})
