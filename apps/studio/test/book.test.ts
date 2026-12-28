// The book: which pages there are, how one gets from one to the next, and what the letters do.
import { expect, test } from 'vitest'
import { bookKey, CHAPTERS, chaptersOf, goTo, openChapter, turnPage } from '../src/game/book.ts'

/** A story and a desk that only know what the book asks them. */
function play({ fighting = false, story = true, talk = false, spells = true } = {}) {
  const tale = {
    fighting, roaming: !fighting, map: null as object | null, company: false, journalOpen: false, goods: null, night: null, talk: talk ? {} : null, asking: null, showing: false, closed: 0,
    showMap(on: boolean) { tale.map = on ? {} : null }, showCompany(on: boolean) { tale.company = on }, showJournal(on: boolean) { tale.journalOpen = on }, bookClosed() { tale.closed++ },
  }
  const desk = { page: null as string | null, open(page = 'skills') { desk.page = page }, close() { desk.page = null }, choose() {}, spells: { isThere: spells } }
  return { tale, desk, book: { tale: story ? tale : null, desk } as unknown as Parameters<typeof openChapter>[0] }
}
test('on the road the book goes round through all of its pages', () => {
  const { book } = play()
  goTo(book, 'map')
  const seen = CHAPTERS.map(() => { const now = openChapter(book); turnPage(book, 1); return now })
  expect(seen).toEqual(['map', 'journal', 'hero', 'gear', 'skills', 'spells', 'bestiary', 'camp'])
  expect(openChapter(book)).toBe('map')
  turnPage(book, -1)
  expect(openChapter(book)).toBe('camp')
})
test('in a fight there is neither map nor camp, and without a story no journal', () => {
  const fight = play({ fighting: true }).book
  expect(chaptersOf(fight)).toEqual(['journal', 'hero', 'gear', 'skills', 'spells', 'bestiary'])
  expect(goTo(fight, 'map')).toBe(false)
  expect(openChapter(fight)).toBeNull()
  expect(chaptersOf(play({ story: false }).book)).toEqual(['hero', 'gear', 'skills', 'spells', 'bestiary'])
})
test('a party in which nobody prepares spells has no page for it', () => {
  const { book } = play({ spells: false })
  expect(chaptersOf(book)).toEqual(['map', 'journal', 'hero', 'gear', 'skills', 'bestiary', 'camp'])
  expect(goTo(book, 'spells')).toBe(false)
})
test('one page is open at a time, whoever keeps it', () => {
  const { book, tale, desk } = play()
  for (const id of ['hero', 'map', 'gear', 'journal', 'camp', 'spells', 'bestiary', 'skills'] as const) {
    expect(goTo(book, id)).toBe(true)
    expect([tale.map !== null, tale.journalOpen, tale.company, desk.page !== null].filter(Boolean)).toHaveLength(1)
    expect(openChapter(book)).toBe(id)
  }
  goTo(book, null)
  expect(openChapter(book)).toBeNull()
  // The story hears of it once, when the book is really closed, and not at every page.
  expect(tale.closed).toBe(1)
})
test('going up a level and the portrait studio belong to the page of the hero', () => {
  const { book, desk } = play()
  for (const page of ['level', 'portrait'] as const) {
    desk.page = page
    expect(openChapter(book)).toBe('hero')
  }
})
test('a letter opens its page, changes to it, and closes it again', () => {
  const { book } = play()
  expect(bookKey(book, 'j')).toBe(true)
  expect(openChapter(book)).toBe('journal')
  bookKey(book, 'u')
  expect(openChapter(book)).toBe('spells')
  bookKey(book, 'i')
  expect(openChapter(book)).toBe('gear')
  bookKey(book, 'i')
  expect(openChapter(book)).toBeNull()
  bookKey(book, 'b')
  expect(openChapter(book)).toBe('skills')
  bookKey(book, 'b')
  expect(openChapter(book)).toBeNull()
  expect(bookKey(book, 'z')).toBe(false)
})
test('while people talk the letters do nothing', () => {
  const { book } = play({ talk: true })
  expect(bookKey(book, 'j')).toBe(false)
  expect(openChapter(book)).toBeNull()
})
