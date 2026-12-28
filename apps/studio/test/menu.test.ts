import { expect, test } from 'vitest'
import type { Studio } from '../src/studio.ts'
import { menuItems } from '../src/game/menu.ts'
import { addChapters } from '../src/game/book.ts'

function wheel(fighting: boolean, open = true) {
  const parts = [{ id: 'stars', page: { name: 'Stars', glyph: 'star', wheel: ['rounds', 'score'] } }, { id: 'camp', page: { name: 'Fire', glyph: 'flame' } }]
  addChapters(parts as never, () => open)
  const studio = { parts, tale: { fighting, roaming: !fighting, leader: null, sneaking: false, inRounds: false, armed: false }, desk: { party: ['a', 'b'], spells: { isThere: false }, preparing: { isThere: false } }, commander: { hit: null }, session: { snapshot: { shown: { creatures: {} } } } }
  const items = menuItems(studio as unknown as Studio)
  addChapters([], () => true)
  return items.map((it) => `${it.name}${it.problem ? ` (${it.problem})` : ''}`)
}
test('a page of the game takes the place it asks for in the wheel, and all the others keep theirs', () => {
  expect(wheel(false)).toEqual(['Map', 'Journal', 'Hero', 'Gear', 'Skills', 'Fire', 'Sneak', 'Stars'])
  expect(wheel(true)).toEqual(['Creature', 'Journal', 'Hero', 'Gear', 'Skills', 'Combat log', 'Find who acts', 'Stars'])
  expect(wheel(false, false).at(-1)).toBe('Stars (Not now)')
})
