import { expect, test } from 'vitest'
import { clash, FRAME, Hands, TooFewFingers, type Grip } from '../src/hands.ts'
import { DeedRunner, PadReader } from '../src/index.ts'

/** Two hands, and everything they did to the controller. */
function hands(grip: Partial<Grip> = {}) {
  const frames: { axes: readonly number[]; buttons: readonly number[] }[] = []
  return { frames, it: new Hands((frame) => { frames.push(frame) }, { slip: 0, ...grip }) }
}
const [A, X, L1, L2, OPTIONS, L3, DOWN] = [0, 2, 4, 6, 9, 10, 13]

test('a thumb is in one place: whoever goes from the left stick to the cross lets go of the stick', () => {
  const { it, frames } = hands()
  it.push('left', { x: 1, y: 0 })
  expect(frames.at(-1)!.axes[0]).toBe(1)
  it.tap('down')
  const pressed = frames.findIndex((f) => f.buttons[DOWN]! > 0)
  expect(pressed).toBeGreaterThan(0)
  expect(Math.abs(frames[pressed]!.axes[0]!)).toBeLessThan(0.2)
  expect(it.effort.dropped).toBe(1)
})
test('the right stick and the four buttons share the other thumb', () => {
  const { it, frames } = hands()
  it.push('left', { x: 0, y: -1 })
  it.push('right', { x: 1, y: 0 })
  it.tap('a')
  // The left thumb has nothing to do with it and goes on walking.
  expect(frames.at(-1)!.axes).toEqual([0, -1, 0, 0])
  expect(it.effort.dropped).toBe(1)
})
test('what is held keeps its finger busy', () => {
  const { it } = hands()
  it.hold('x')
  expect(() => it.tap('a')).toThrow(TooFewFingers)
  expect(() => it.push('right', { x: 1, y: 0 })).toThrow(/right thumb.*holds x/)
  it.push('left', { x: 1, y: 0 })
  it.release('x')
  it.tap('a')
})
test('L1 and L2 are for one finger, and so are R1 and R2; left and right go together', () => {
  const { it, frames } = hands()
  it.hold('lt')
  expect(() => it.tap('lb')).toThrow(/left index finger/)
  it.hold('rt')
  expect(() => it.tap('rb')).toThrow(/right index finger/)
  expect(frames.at(-1)!.buttons[L2]).toBe(1)
  expect(frames.at(-1)!.buttons[L1]).toBe(0)
})
test('Options and Create are a long way for a thumb, and paddles spare the way', () => {
  const [near, far, paddle] = [hands().it, hands().it, hands({ paddles: ['start'] })]
  near.tap('b')
  far.tap('start')
  expect(far.now).toBeGreaterThan(near.now + 0.1)
  expect([near.effort.reaches, far.effort.reaches]).toEqual([0, 1])
  paddle.it.push('right', { x: 1, y: 0 })
  paddle.it.tap('start')
  expect(paddle.it.effort).toMatchObject({ reaches: 0, dropped: 0, presses: 1 })
  expect(paddle.frames.some((f) => f.buttons[OPTIONS] === 1 && f.axes[2] === 1)).toBe(true)
})
test('Create belongs to the left thumb: whoever walks stops for it', () => {
  const { it } = hands()
  it.push('left', { x: 1, y: 0 })
  it.tap('back')
  expect(it.effort).toMatchObject({ reaches: 1, dropped: 1 })
})
test('a stick is pressed down by the thumb that lies on it, without letting go', () => {
  const { it, frames } = hands()
  it.push('left', { x: 0, y: 1 })
  it.tap('ls')
  expect(it.effort.dropped).toBe(0)
  const down = frames.find((f) => f.buttons[L3] === 1)!
  expect(Math.hypot(down.axes[0]!, down.axes[1]!)).toBeGreaterThan(0.9)
})
test('sticks and triggers travel: they pass everything in between', () => {
  const { it, frames } = hands()
  it.push('left', { x: 1, y: 0 })
  it.hold('lt')
  expect(frames.some((f) => f.axes[0]! > 0.1 && f.axes[0]! < 0.9)).toBe(true)
  expect(frames.some((f) => f.buttons[L2]! > 0.1 && f.buttons[L2]! < 0.9)).toBe(true)
})
test('a stick that is let go swings a little to the other side', () => {
  const { it, frames } = hands()
  it.push('left', { x: 1, y: 0 })
  it.let('left')
  expect(Math.min(...frames.map((f) => f.axes[0]!))).toBeLessThan(0)
  expect(frames.at(-1)!.axes[0]).toBe(0)
})
test('from button to button is no change, from the stick to the cross is one', () => {
  const { it } = hands()
  for (const button of ['a', 'y', 'x'] as const) it.tap(button)
  it.push('left', { x: 0, y: 1 })
  it.tap('up')
  it.tap('left')
  expect(it.effort.uses).toEqual([{ finger: 'right thumb', group: 'buttons' }, { finger: 'left thumb', group: 'left stick' }, { finger: 'left thumb', group: 'cross' }])
})
test('both shapes of controllers reach everything; they differ in the ways', () => {
  const ways = (['ps', 'xbox'] as const).map((shape) => { const { it } = hands({ shape }); for (const b of ['up', 'lb', 'lt', 'back', 'start', 'y', 'rs', 'a', 'rt', 'rb', 'ls'] as const) it.tap(b); return it.now })
  expect(ways[0]).not.toBe(ways[1])
})
test('which controls can be held at the same moment', () => {
  expect(clash(['lt', 'left-stick', 'a'])).toBeNull()
  expect(clash(['x', 'dpad'])).toBeNull()
  expect(clash(['ls', 'left-stick'])).toBeNull()
  expect(clash(['left-stick', 'down'])).toEqual({ finger: 'left thumb', controls: ['left-stick', 'down'] })
  expect(clash(['x', 'a'])?.finger).toBe('right thumb')
  expect(clash(['rb', 'rt'])?.finger).toBe('right index finger')
  expect(clash(['start', 'right-stick'])?.finger).toBe('right thumb')
  expect(clash(['start', 'right-stick'], ['start'])).toBeNull()
})
test('the game hears a tap of these hands as a tap, and a long press as a long press', () => {
  const [reader, runner, heard] = [new PadReader(), new DeedRunner(), [] as string[]]
  const deeds = { x: { words: '', run: () => heard.push('short'), hold: { words: '', run: () => heard.push('long') } }, a: { words: '', run: () => heard.push('a') } }
  const it = new Hands(({ axes, buttons }) => {
    const raw = { id: 'pad', index: 0, connected: true, mapping: 'standard', axes, buttons: buttons.map((value) => ({ value, pressed: value > 0.1 })) }
    runner.step(deeds, reader.read([raw], FRAME), FRAME)
  })
  it.wait(0.1)
  it.tap('x')
  it.tap('x', 0.7)
  it.tap('a')
  expect(heard).toEqual(['short', 'long', 'a'])
  expect(it.effort).toMatchObject({ presses: 3, holds: 1, uses: [{ finger: 'right thumb', group: 'buttons' }] })
})
