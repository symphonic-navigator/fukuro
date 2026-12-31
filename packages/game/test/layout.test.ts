import { expect, test } from 'vitest'
import { LayoutSchema, layLayouts, layoutCss, PIECES } from '../src/index.ts'

const wrong = (layout: unknown) => LayoutSchema.safeParse(layout).error?.issues.map((it) => `${it.path.join('.')}: ${it.message}`) ?? []

test('without a layout nothing is said to the styles', () => {
  expect(layoutCss({})).toBe('')
  expect(wrong({})).toEqual([])
})
test('a piece is moved where there is room, and stays where it was on a small window', () => {
  const css = layoutCss(LayoutSchema.parse({ quest: { at: 'top-right' } }))
  expect(css).toMatch(/^html:not\(\[data-room~=narrow\]\):not\(\[data-room~=low\]\) \.gui \.g-quest/)
  expect(css).toContain('left: auto; right: calc(')
  expect(css).not.toContain('display: none')
})
test('a piece in the middle is centered, and `by` moves it on, to the right and down', () => {
  const css = layoutCss(LayoutSchema.parse({ turns: { at: 'bottom', by: [2, -3] } }))
  expect(css).toContain('left: calc(50% + 2 * var(--unit, 16px))')
  expect(css).toContain('translateX(-50%)')
  // Up means further away from the bottom.
  expect(css).toMatch(/bottom: calc\([^;]*\+ 3 \* var\(--unit, 16px\)\)/)
})
test('the party stands in a column at the side, unless the game wants a row', () => {
  expect(layoutCss(LayoutSchema.parse({ party: { at: 'left' } }))).toContain('flex-direction: column')
  expect(layoutCss(LayoutSchema.parse({ party: { at: 'left', flow: 'row' } }))).toContain('flex-direction: row')
  expect(layoutCss(LayoutSchema.parse({ party: { at: 'top' } }))).toContain('flex-direction: row')
})
test('what is hidden is hidden everywhere', () => {
  const css = layoutCss(LayoutSchema.parse({ news: { hide: true } }))
  expect(css).toMatch(/^\.gui \.news[^{]*\{ display: none !important \}/)
})
test('a size counts from the measure of the window', () => {
  expect(layoutCss(LayoutSchema.parse({ party: { size: 1.25 } }))).toContain('--u: calc(var(--unit, 16px) * 1.25)')
})
test('what cannot be is said', () => {
  expect(wrong({ weathervane: { hide: true } }).join()).toMatch(/weathervane/)
  expect(wrong({ bar: { at: 'left' } }).join()).toMatch(/^bar\.at: .*bottom/)
  expect(wrong({ messages: { hide: true } }).join()).toMatch(/^messages/)
  expect(wrong({ quest: { by: [1, 0] } }).join()).toMatch(/^quest\.by: .*at/)
  expect(wrong({ quest: { flow: 'row' } }).join()).toMatch(/^quest/)
})
test('a mod says only what it wants otherwise', () => {
  expect(layLayouts([{ party: { at: 'left', size: 1.2 }, news: { hide: true } }, { party: { at: 'right' } }])).toEqual({ party: { at: 'right', size: 1.2 }, news: { hide: true } })
})
test('every piece says what it is', () => {
  for (const { doc, css } of Object.values(PIECES)) { expect(doc).not.toBe(''); expect(css.length).toBeGreaterThan(0) }
})
