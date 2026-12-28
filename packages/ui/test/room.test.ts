import { expect, test } from 'vitest'
import { roomFor, unitFor } from '../src/skin/room.ts'

const at = (width: number, height: number, scale = 1) => { const unit = unitFor(width, height); return roomFor({ width: width / scale / unit, height: height / scale / unit }) }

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
  expect(at(1600, 900, 1.2)).toBe('snug')
  expect(at(1600, 900, 1.5)).toBe('snug narrow')
  expect(at(1600, 900, 2)).toBe('snug narrow slim low')
})
test('a phone', () => {
  expect(at(390, 844)).toBe('snug narrow slim tight')
  expect(at(844, 390)).toBe('snug narrow low')
})
