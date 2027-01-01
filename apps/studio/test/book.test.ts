// The book: which pages there are, how one gets from one to the next, and what the letters do.
import { afterEach, expect, test } from 'vitest'
import { addChapters, behind, bookKey, chapters, CHAPTERS, chaptersOf, goBack, goTo, isJoined, jump, leavesOf, measureBook, nameOf, openChapter, turnPage } from '../src/game/book.ts'

afterEach(() => { addChapters([], () => true); measureBook(() => false) })
/** A story and a desk that only know what the book asks them. */
function play({ fighting = false, story = true, talk = false, spells = true, preparations = true, grounds = true, companions = true } = {}) {
  const tale = {
    fighting, roaming: !fighting, map: null as object | null, company: false, journalOpen: false, goods: null, night: null, talk: talk ? {} : null, asking: null, showing: false, closed: 0, hasCompanions: companions,
    showMap(on: boolean) { tale.map = on ? {} : null }, showCompany(on: boolean) { tale.company = on }, showJournal(on: boolean) { tale.journalOpen = on }, bookClosed() { tale.closed++ },
  }
  const desk = { page: null as string | null, trail: [], selected: 'ada', select(id: string) { desk.selected = id }, open(page = 'skills') { desk.page = page }, close() { desk.page = null }, choose() {}, spells: { isThere: spells }, preparing: { hasPage: preparations }, hasMetGround: grounds }
  return { tale, desk, book: { tale: story ? tale : null, desk } as unknown as Parameters<typeof openChapter>[0] }
}
/** All pages one comes to with the shoulder button. */
function round(book: Parameters<typeof openChapter>[0], from: string) {
  goTo(book, from)
  const seen = [from]
  for (turnPage(book, 1); openChapter(book) !== from; turnPage(book, 1)) seen.push(openChapter(book)!)
  return seen
}
test('the shoulder buttons go round through the pages of one screen', () => {
  const { book } = play()
  expect(round(book, 'map')).toEqual(['map', 'journal', 'bestiary', 'library', 'grounds'])
  expect(round(book, 'hero')).toEqual(['hero', 'gear', 'potions', 'skills', 'feats', 'spells'])
  expect(round(book, 'formation')).toEqual(['formation', 'preparations', 'companions', 'camp'])
  turnPage(book, -1)
  expect(openChapter(book)).toBe('camp')
  expect(CHAPTERS).toHaveLength(15)
})
test('a jump goes one step deeper, and back leads to the page and the hero one came from', () => {
  const { book, desk } = play()
  goTo(book, 'formation')
  expect(jump(book, 'hero', 'bo')).toBe(true)
  expect([openChapter(book), desk.selected, behind(book)]).toEqual(['hero', 'bo', 'formation'])
  // Turning the page is no step.
  turnPage(book, 1)
  expect([openChapter(book), behind(book)]).toEqual(['gear', 'formation'])
  jump(book, 'journal')
  jump(book, 'map')
  expect(desk.trail).toEqual([{ page: 'formation', who: 'ada' }, { page: 'gear', who: 'bo' }, { page: 'journal', who: 'bo' }])
  goBack(book)
  expect([openChapter(book), behind(book)]).toEqual(['journal', 'gear'])
  goBack(book, 0)
  expect([openChapter(book), desk.selected, behind(book)]).toEqual(['formation', 'ada', null])
  goBack(book)
  expect(openChapter(book)).toBeNull()
})
test('whoever opens a page from the wheel, or closes the book, begins the way anew', () => {
  const { book, desk } = play()
  goTo(book, 'journal')
  jump(book, 'map')
  goTo(book, 'gear')
  expect(desk.trail).toEqual([])
  jump(book, 'map')
  goTo(book, null)
  expect(desk.trail).toEqual([])
  // From the road a jump is the first step, and back leads into the game.
  jump(book, 'spells')
  goBack(book)
  expect(openChapter(book)).toBeNull()
})
test('back out of the book if the page behind cannot be read any more', () => {
  const { book, tale } = play()
  goTo(book, 'map')
  jump(book, 'gear')
  tale.fighting = true
  goBack(book)
  expect(openChapter(book)).toBeNull()
})
test('the bag and the potions share a letter: with Shift it is the potions', () => {
  const { book } = play({ fighting: true })
  bookKey(book, 'i', true)
  expect(openChapter(book)).toBe('potions')
  bookKey(book, 'i')
  expect(openChapter(book)).toBe('gear')
  bookKey(book, 'i', true)
  bookKey(book, 'i', true)
  expect(openChapter(book)).toBeNull()
  bookKey(book, 'k', true)
  expect(openChapter(book)).toBe('feats')
  // The other letters do not mind Shift.
  bookKey(book, 'h', true)
  expect(openChapter(book)).toBe('hero')
})
test('in a fight there is neither map nor camp, and without a story no journal', () => {
  const fight = play({ fighting: true }).book
  expect(chaptersOf(fight)).toEqual(['journal', 'bestiary', 'library', 'grounds', 'hero', 'gear', 'potions', 'skills', 'feats', 'spells', 'companions'])
  expect(goTo(fight, 'map')).toBe(false)
  expect(openChapter(fight)).toBeNull()
  expect(chaptersOf(play({ story: false }).book)).toEqual(['bestiary', 'grounds', 'hero', 'gear', 'potions', 'skills', 'feats', 'spells'])
})
test('a party in which nobody prepares spells has no page for it', () => {
  const { book } = play({ spells: false })
  expect(chaptersOf(book)).toEqual(['map', 'journal', 'bestiary', 'library', 'grounds', 'hero', 'gear', 'potions', 'skills', 'feats', 'formation', 'preparations', 'companions', 'camp'])
  expect(goTo(book, 'spells')).toBe(false)
})
test('preparations are there on the road, in games that have them', () => {
  expect(chaptersOf(play({ preparations: false }).book)).toEqual(['map', 'journal', 'bestiary', 'library', 'grounds', 'hero', 'gear', 'potions', 'skills', 'feats', 'spells', 'formation', 'companions', 'camp'])
  expect(goTo(play({ fighting: true }).book, 'preparations')).toBe(false)
})
test('there is no page of grounds before the party has met any', () => {
  expect(chaptersOf(play({ grounds: false }).book)).not.toContain('grounds')
  expect(goTo(play({ grounds: false }).book, 'grounds')).toBe(false)
})
test('a story that shows nothing of what people think has no page for it', () => {
  const { book } = play({ companions: false })
  expect(chaptersOf(book)).not.toContain('companions')
  expect(goTo(book, 'companions')).toBe(false)
})
test('one page is open at a time, whoever keeps it', () => {
  const { book, tale, desk } = play()
  for (const id of ['hero', 'map', 'gear', 'journal', 'camp', 'spells', 'bestiary', 'library', 'grounds', 'companions', 'formation', 'skills'] as const) {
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
test('pages of a game stand behind the one they name, or at the end of their screen, and are kept by the desk', () => {
  const page = (id: string, after?: string) => ({ id, page: { name: id.toUpperCase(), glyph: 'star', ...(after ? { after } : {}) } })
  let open = false
  // "moons" names a page that comes after it in the list; "lost" names one that is not there.
  addChapters([page('moons', 'stars'), page('stars', 'hero'), page('last'), page('lost', 'nowhere'), { id: 'songs', page: { name: 'Songs', glyph: 'star', screen: 'party' } }, { id: 'camp', page: { name: 'Fire', glyph: 'flame' } }], (id) => id !== 'last' || open)
  const { book, desk, tale } = play()
  expect(chaptersOf(book)).toEqual(['map', 'journal', 'bestiary', 'library', 'grounds', 'hero', 'stars', 'moons', 'gear', 'potions', 'skills', 'feats', 'spells', 'formation', 'preparations', 'companions', 'camp', 'songs'])
  open = true
  expect(leavesOf(book, 'world')).toEqual(['map', 'journal', 'bestiary', 'library', 'grounds', 'last'])
  expect(chapters().find((it) => it.id === 'camp')).toEqual({ id: 'camp', name: 'Fire', glyph: 'flame', key: 'N', screen: 'party' })
  goTo(book, 'hero')
  turnPage(book, 1)
  expect([openChapter(book), desk.page]).toEqual(['stars', 'stars'])
  goTo(book, 'map')
  expect([openChapter(book), desk.page]).toEqual(['map', null])
  goTo(book, 'last')
  expect([openChapter(book), tale.map]).toEqual(['last', null])
  goTo(book, null)
  expect(openChapter(book)).toBeNull()
})
test('where there is room, map and journal are one page', () => {
  const { book, tale, desk } = play()
  measureBook(() => true)
  expect(round(book, 'map')).toEqual(['map', 'bestiary', 'library', 'grounds'])
  expect(nameOf(book, 'map')).toBe('Map and journal')
  goTo(book, null)
  goTo(book, 'journal')
  expect([openChapter(book), tale.journalOpen, (desk as { inQuests?: boolean }).inQuests]).toEqual(['map', false, true])
  // The key of the journal closes it again.
  bookKey(book, 'j')
  expect(openChapter(book)).toBeNull()
  goTo(book, 'map')
  expect((desk as { inQuests?: boolean }).inQuests).toBe(false)
  // In a fight there is no map, and the journal stands alone.
  const fight = play({ fighting: true }).book
  expect([isJoined(fight), goTo(fight, 'journal'), openChapter(fight)]).toEqual([false, true, 'journal'])
})
test('a game with a page of its own for one of them has two pages, unless its map shows the journal as well', () => {
  const { book } = play()
  measureBook(() => true)
  const joined = (...parts: Parameters<typeof addChapters>[0]) => { addChapters(parts, () => true); return isJoined(book) }
  expect([joined({ id: 'journal' }), joined({ id: 'map' }), joined({ id: 'map', beside: 'journal' }), joined({ id: 'camp' })]).toEqual([false, false, true, true])
})
