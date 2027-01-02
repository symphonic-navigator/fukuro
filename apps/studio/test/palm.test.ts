// The screen of a phone held sideways. That nothing is covered there is a matter of pictures, docs/cookbook/play-on-a-phone.md.
import { PLACES } from '@fukuro/crpg'
import { expect, it } from 'vitest'
import { FOOT } from '../src/game/key-table.ts'
import { filledPlaces, fitsInPalm, menuInPalm, pagesInPalm } from '../src/gui/palm.ts'

it('one row shows what lies in both, the own one first, and no empty places', () => {
  const cells = Array<unknown>(PLACES * 2).fill(null)
  for (const slot of [0, 3, PLACES + 1, PLACES + 5]) cells[slot] = {}
  expect(filledPlaces(cells)).toEqual([PLACES + 1, PLACES + 5, 0, 3])
})
it('what is switched on stands behind both rows and is not shown twice', () => {
  expect(filledPlaces(Array<unknown>(PLACES * 2 + 3).fill({}))).toHaveLength(PLACES * 2)
})
it('pages keep everything, and there is always one', () => {
  expect(pagesInPalm([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  expect(pagesInPalm([], 6)).toEqual([[]])
})
it('the smallest phone shows several skills, and a large one not too many', () => {
  expect(fitsInPalm(703 / 15)).toBe(6)
  expect(fitsInPalm(320 / 15)).toBe(3)
  expect(fitsInPalm(200)).toBe(8)
})
it('the menu has everything of the line at the bottom that has no button of its own', () => {
  const words = (place: 'road' | 'fight' | 'score') => menuInPalm(FOOT[place]).map((it) => it.words)
  expect(words('fight')).toEqual(FOOT.fight.map((it) => it.words).filter((it) => !['Skills', 'Weapon sets', 'End turn'].includes(it)).map((it) => (it === 'Menu' ? 'All pages' : it)))
  expect(words('road')).toContain('Rest')
  expect(words('score')).not.toContain('Play')
})
