import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { defineCode, defineLine, definePart, openCode } from '../src/index.ts'
import { Face, Lines, Page, PageHosts, type PageHost } from '../src/ui.tsx'

const part = (id: string, page?: object) => definePart({ id, doc: '', show: () => null, ...(page ? { page } : {}) } as never)
const said = (...parts: object[]) => openCode(defineCode(() => ({ parts: parts as never }))).problems.join('\n')
test('a page in the place of ours needs nothing, a page more a name and a symbol', () => {
  expect(said(part('camp'), part('stars', { name: 'Stars', glyph: 'star', after: 'moons', wheel: ['rounds'] }), part('moons', { name: 'Moons', glyph: 'sleep' }))).toBe('')
  expect(said(part('stars'))).toMatch(/takes the place of no page of ours, so it needs "page".*camp/)
  expect(said(part('Stars!', { name: 'Stars', glyph: 'star' }))).toMatch(/small letters/)
  expect(said(part('stars', { name: 'Stars', glyph: 'stern' }))).toMatch(/"stern", which nobody has drawn/)
  expect(said(part('stars', { name: 'Stars', glyph: 'star', after: 'herro' }))).toMatch(/behind "herro", which is no page/)
  expect(said(part('stars', { name: 'Stars', glyph: 'star', screen: 'sky' }))).toMatch(/on the screen "sky"\. There are: world, hero, party/)
  expect(said(part('stars', { name: 'Stars', glyph: 'star', wheel: ['top'] }))).toMatch(/place of "top" in the wheel/)
  // The window with a chest or a merchant is no page of the book.
  expect(said(part('goods'), part('talk'))).toBe('')
  expect(said(part('goods', { name: 'Goods', glyph: 'star' }))).toMatch(/no page of the book/)
  expect(said(part('camp'), part('camp'))).toMatch(/two parts "camp"/)
})
test('a line script twice is a mistake', () => {
  const line = defineLine({ name: 'bond', doc: '', value: () => 1 })
  expect(openCode(defineCode(() => ({ lines: [line, line] }))).problems).toEqual(['code: there are two lines "bond".'])
})
test('a page has its columns, its line of buttons, faces and lines', () => {
  const host: PageHost = { face: (id, framed) => <i>{id}{framed ? ' framed' : ''}</i>, speaker: (id) => <b>{id}</b>, foot: () => <footer />, belt: () => null, who: () => null, figure: () => null, die: () => null, leaning: () => null, lines: (at, about) => [{ name: `${at} ${about}`, text: undefined, value: { bar: 0.5, text: 'half' } }], creature: (key) => <u>{key}</u>, land: ({ marks, sign }) => marks.map(sign), landAround: () => null, above: (what) => what, pad: 'xbox' }
  const html = renderToStaticMarkup(<PageHosts value={host}><Page name="stars"><section><Face id="c1" framed /><Lines at="stars.person" about="c1" /></section></Page></PageHosts>)
  expect(html).toMatch(/^<div class="g-page" data-page="stars"><section><i>c1 framed<\/i><span class="g-own-lines" data-at="stars.person">.*stars.person c1.*half.*<\/section><footer><\/footer><\/div>$/)
})
