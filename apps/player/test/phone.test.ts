import { expect, it } from 'vitest'
import { isPhone } from '../phone.ts'

it('a phone is small and played by finger', () => {
  expect(isPhone(true, { width: 780, height: 360 })).toBe(true)
  expect(isPhone(true, { width: 360, height: 780 })).toBe(true)
  expect(isPhone(true, { width: 1180, height: 820 })).toBe(false)
  expect(isPhone(false, { width: 780, height: 360 })).toBe(false)
})
