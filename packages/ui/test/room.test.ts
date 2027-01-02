import { expect, test } from 'vitest'
import { roomFor, unitFor } from '../src/skin/room.ts'

const at = (width: number, height: number, scale = 1, touch = false) => { const unit = unitFor(width, height); return roomFor({ width: width / scale / unit, height: height / scale / unit, touch }) }

test('a letter grows with the window, but never becomes too small to read', () => {
  expect(unitFor(3840, 2160)).toBe(30)
  expect(unitFor(1600, 900)).toBeCloseTo(18.9, 0)
  expect(unitFor(390, 844)).toBe(15)
})
test('there is room for everything on a large screen', () => {
  expect(at(1920, 1080)).toBe('')
  expect(at(1600, 900)).toBe('')
})
test('large letters take room away, and two columns stay as long as the screen is wide', () => {
  expect(at(1600, 900, 1.2)).toBe('snug brief')
  expect(at(1600, 900, 1.5)).toBe('snug brief narrow')
  expect(at(1600, 900, 2)).toBe('snug brief narrow slim low')
})
test('a phone', () => {
  expect(at(390, 844)).toBe('snug brief narrow slim tight')
  expect(at(844, 390)).toBe('snug brief narrow low')
})
test('the names of six pages never run over the three screens beside them', () => {
  // Measured: with the hero beside them the names end at 55.8 letters, and the screens begin 19.2 before the right edge.
  for (let width = 300; width <= 2000; width += 20) for (const height of [300, 360, 412, 760, 900]) {
    const letters = width / unitFor(width, height)
    if (letters - 19.2 < 55.8) expect(at(width, height)).toContain('brief')
  }
  expect(at(1180, 820)).toBe('snug')
})
test('a phone held sideways has a word of its own, but only for fingers', () => {
  expect(at(780, 360, 1, true)).toBe('snug brief narrow low palm')
  // The bars of a browser or an app leave no more than this.
  expect(at(703, 287, 1, true)).toContain('palm')
  expect(at(703, 287)).not.toContain('palm')
  expect(at(390, 760, 1, true)).not.toContain('palm')
  expect(at(1180, 820, 1, true)).not.toContain('palm')
})
