import { expect, it } from 'vitest'
import { isPhone } from '../frame/whole-screen.ts'

it('only a phone takes the whole screen by itself', () => {
  expect(isPhone(true, { width: 780, height: 360 })).toBe(true)
  expect(isPhone(true, { width: 360, height: 780 })).toBe(true)
  expect(isPhone(true, { width: 1180, height: 820 })).toBe(false)
  expect(isPhone(false, { width: 780, height: 360 })).toBe(false)
})
