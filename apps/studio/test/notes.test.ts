import { expect, test } from 'vitest'
import { movable } from '../src/game/key-table.ts'
import { noteOf, placeBeside } from '../src/gui/Notes.tsx'

const button = (textContent: string) => ({ textContent }) as Element
test('nothing is said twice', () => {
  expect(noteOf(button('Close'), 'Close')).toBeNull()
  expect(noteOf(button(' Take\n all '), 'take all')).toBeNull()
  expect(noteOf(button('×'), 'Close (Esc)')).toBe('Close (Esc)')
})
test('it stands below, above if there is no room, and never outside', () => {
  const [room, size] = [{ width: 1000, height: 600 }, { width: 200, height: 100 }]
  expect(placeBeside({ left: 400, right: 500, top: 100, bottom: 130 }, size, room)).toEqual({ left: 350, top: 138 })
  expect(placeBeside({ left: 0, right: 40, top: 540, bottom: 580 }, size, room)).toEqual({ left: 8, top: 432 })
  expect(placeBeside({ left: 960, right: 1000, top: 0, bottom: 600 }, size, room)).toEqual({ left: 792, top: 8 })
})
test('every letter of the help can be moved, and says what it is for', () => {
  const all = movable()
  expect(all.map((it) => it.letter)).toEqual(expect.arrayContaining(['w', 'a', 's', 'd', 'q', 'e', 'm', 'j', 'z']))
  expect(all.filter((it) => it.what.length < 3)).toEqual([])
})
