// The Studio and the finished game draw a running game with the same component. Once the finished game had no remarks, because each had its own list.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

vi.mock('../src/gui/Fight.tsx', () => ({ Fight: () => null }))
vi.mock('../src/gui/FirstHint.tsx', () => ({ FirstHint: () => null }))
vi.mock('../src/gui/World.tsx', () => ({ World: () => null, Veil: () => null, Gui: ({ children }: { children: unknown }) => children }))
const { Playing } = await import('../src/gui/Playing.tsx')

it.each([['on the road', { fighting: false }], ['in a fight', { fighting: true }]])('a remark is on the screen %s', (_, tale) => {
  const studio = { tale, bark: { id: 'a', who: null, text: 'At last, a use for my rod!' } }
  expect(renderToStaticMarkup(createElement(Playing, { studio: studio as never }))).toContain('At last, a use for my rod!')
})
it.each(['../src/ui/App.tsx', '../../player/frame/Screens.tsx'])('%s draws the game with it', (file) => {
  const text = readFileSync(new URL(file, import.meta.url), 'utf8')
  expect(text).toContain('<Playing studio={studio} />')
  expect(text).not.toMatch(/<(World|Fight|Bark|Veil) /)
})
