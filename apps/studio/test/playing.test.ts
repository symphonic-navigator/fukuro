// The Studio and the finished game draw a running game with the same component. Once the finished game had no remarks, because each had its own list.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

vi.mock('../src/gui/Fight.tsx', () => ({ Fight: () => null }))
vi.mock('../src/gui/FirstHint.tsx', () => ({ FirstHint: () => null }))
vi.mock('../src/ui/Dice.tsx', () => ({ DiceTray: () => 'the dice' }))
vi.mock('../src/gui/World.tsx', () => ({ World: () => null, Veil: () => null, Sleeping: () => null, Gui: ({ children }: { children: unknown }) => children }))
const { Playing } = await import('../src/gui/Playing.tsx')

it.each([['on the road', { fighting: false }], ['in a fight', { fighting: true }]])('a remark is on the screen %s', (_, tale) => {
  const studio = { tale, bark: { id: 'a', who: null, text: 'At last, a use for my rod!' } }
  expect(renderToStaticMarkup(createElement(Playing, { studio: studio as never }))).toContain('At last, a use for my rod!')
})
it('the dice lie on one table, so that those of the last blow do not fall again on the road', () => {
  const draw = (tale: object) => renderToStaticMarkup(createElement(Playing, { studio: { tale } as never }))
  expect(draw({ fighting: true })).toContain('the dice')
  expect(draw({ fighting: false })).toContain('the dice')
  // A scene that plays like a film has none.
  expect(draw({ fighting: false, showing: {} })).not.toContain('the dice')
  for (const file of ['Fight', 'World']) expect(readFileSync(new URL(`../src/gui/${file}.tsx`, import.meta.url), 'utf8')).not.toContain('DiceTray')
})
it.each(['../src/ui/App.tsx', '../../player/frame/Screens.tsx'])('%s draws the game with it', (file) => {
  const text = readFileSync(new URL(file, import.meta.url), 'utf8')
  expect(text).toContain('<Playing studio={studio} />')
  expect(text).not.toMatch(/<(World|Fight|Bark|Veil) /)
})
it('nothing of the game shines through the page on which somebody is made or learns anew', () => {
  const studio = { tale: { fighting: false }, bark: { id: 'a', who: null, text: 'At last, a use for my rod!' }, making: {} }
  expect(renderToStaticMarkup(createElement(Playing, { studio: studio as never }))).toBe('')
})
