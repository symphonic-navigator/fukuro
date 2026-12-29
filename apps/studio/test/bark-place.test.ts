import { expect, it } from 'vitest'
import { clearOf } from '../src/gui/bark-place.ts'

const quest = { left: 20, top: 80, right: 390, bottom: 130 }

it('a remark that hides nothing stays where it is', () => {
  expect(clearOf({ left: 400, top: 80, right: 700, bottom: 130 }, quest, 1000)).toEqual({ x: 0, y: 0 })
  expect(clearOf({ left: 40, top: 140, right: 340, bottom: 190 }, quest, 1000)).toEqual({ x: 0, y: 0 })
  expect(clearOf({ left: 40, top: 80, right: 340, bottom: 130 }, null, 1000)).toEqual({ x: 0, y: 0 })
})
it('a remark under the box of the quest goes below it, or beside it if that is nearer', () => {
  expect(clearOf({ left: 40, top: 80, right: 340, bottom: 130 }, quest, 1000)).toEqual({ x: 0, y: 58 })
  expect(clearOf({ left: 370, top: 80, right: 670, bottom: 130 }, quest, 1000)).toEqual({ x: 28, y: 0 })
})
it('it never leaves the picture for that', () => {
  expect(clearOf({ left: 370, top: 80, right: 670, bottom: 130 }, quest, 690)).toEqual({ x: 0, y: 58 })
})
