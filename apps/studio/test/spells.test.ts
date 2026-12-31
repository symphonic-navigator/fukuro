// The page for preparing spells: what its buttons do, taking it back, and the lists for the whole party.
import { prepare, SceneSchema } from '@fukuro/crpg'
import { change, execute, giveItem, rest, syncFeatures, type AnyCommand, type GameState } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { readSave, Session } from '../src/game/session.ts'
import { skillsOf } from '../src/gui/skills.ts'
import { spellsOf } from '../src/gui/spells.ts'
import type { Studio } from '../src/studio.ts'

const content = loadRules()
const quiet = { setActors() {}, async play() {}, skip() {} }
const a = (spell: string) => `action.${spell}`
/** Iselin and Dagna on the road, after a night. */
function road({ scrolls = [] as string[] } = {}) {
  const scene = SceneSchema.parse({ name: 'T', size: [8, 8], creatures: ['fighter', 'wizard', 'cleric'].map((kind, i) => ({ key: kind, hero: hero(kind, 3), at: [1 + i, 1] })) })
  const { state, ids } = prepare(scene, content, { seed: 1 })
  const [iselin, dagna] = [ids['wizard']!, ids['cleric']!]
  const session = new Session(content, quiet, { scene, ids, state: change(state, content, (w) => { rest(w, Object.values(ids)); for (const item of scrolls) giveItem(w, iselin, { item }) }).state })
  const desk = new Desk(new Commander(session))
  const now = () => session.snapshot.state
  const put = (state: GameState) => { session.put(state); return null }
  desk.road = { problemOf: () => null, begin: () => null, isReady: () => false, aims: false, cancel: () => false, forgetDeed() {}, lookAt() {}, restore: put, dress(command: AnyCommand) { const done = execute(now(), command, content); return done.status === 'done' ? put(done.state) : done.status === 'rejected' ? done.reason : 'not now' } }
  desk.select(iselin)
  const { spells } = desk
  const count = (spell: string) => spells.page!.lines.flat().find((l) => l.spell === a(spell))!.count
  return { session, desk, spells, iselin, dagna, count, now, put, content, studio: { desk, session, commander: desk.commander } as unknown as Studio }
}

test('one more, one less, and back', () => {
  const { spells, count } = road()
  expect([spells.isThere, spells.page!.name, count('web')]).toEqual([true, 'Wizard', 1])
  spells.less(a('web'))
  spells.press(a('shield'))
  // The first level is full, so it goes higher, and says so.
  expect([count('web'), count('shield'), spells.said?.text]).toEqual([0, 1, 'Shield takes a slot of level 2.'])
  spells.press(a('shield'))
  expect([count('shield'), spells.said?.text]).toEqual([1, 'No slot is free from level 1 on. Take a spell out first.'])
  spells.undo()
  spells.undo()
  expect([count('web'), count('shield'), spells.canUndo]).toEqual([1, 0, false])
})
test('a scroll goes into the book, the light to its spell, and undo gives the scroll back', () => {
  const { spells, desk, count } = road({ scrolls: ['item.scroll-of-invisibility'] })
  const [copy] = spells.page!.copies
  spells.press(copy!.item)
  expect([desk.chosen, count('invisibility'), spells.page!.copies]).toEqual([a('invisibility'), 0, []])
  spells.undo()
  expect(spells.page!.copies).toEqual([copy])
})
test('a list lays out the spells of everybody with one press, and one step takes all of it back', () => {
  const { spells, desk, dagna, iselin, count } = road()
  spells.keep()
  expect([spells.lists.length, spells.naming]).toEqual([1, 0])
  spells.rename(0, '  Old mill  ')
  expect([spells.lists[0]!.name, spells.naming]).toEqual(['Old mill', null])
  spells.less(a('web'))
  desk.select(dagna)
  spells.less(a('bless'))
  expect(spells.differences(0)).toEqual([{ who: iselin, name: 'Iselin', changes: [{ spell: a('web'), by: 1 }] }, { who: dagna, name: 'Dagna', changes: [{ spell: a('bless'), by: 1 }] }])
  spells.take(0)
  expect([count('bless'), spells.said?.text]).toEqual([1, 'Done. All of it is ready.'])
  spells.undo()
  expect(spells.differences(0).every((d) => d.changes.length === 1)).toBe(true)
  spells.remove(0)
  expect(spells.lists).toEqual([])
  spells.undo()
  expect(spells.lists).toHaveLength(1)
})
test('lists are in the save, and a save without them has none', () => {
  const { session, spells } = road()
  spells.keep()
  const text = session.save()
  const read = readSave(text, content)
  expect(read.ok && read.spellLists).toEqual(spells.lists)
  const { spellLists: _, ...old } = JSON.parse(text)
  const before = readSave(JSON.stringify(old), content)
  expect(before.ok && before.spellLists).toEqual([])
})
test('nothing changes without a road, and nothing is taken back over a night', () => {
  const { spells, desk, count, now, put, iselin } = road()
  spells.less(a('web'))
  put(change(now(), content, (w) => { w.creature(iselin).spellbooks['class.wizard']!.fresh = false; rest(w, [iselin]); w.creature(iselin).spellbooks['class.wizard']!.prepared.pop() }).state)
  expect(spells.canUndo).toBe(false)
  desk.road = null
  const was = count('sleep')
  spells.less(a('sleep'))
  expect([count('sleep'), spells.said?.text]).toEqual([was, 'Not now.'])
})
test('a page gets plain data and orders, and needs nothing else', () => {
  const { studio, count } = road({ scrolls: ['item.scroll-of-invisibility'] })
  const page = () => spellsOf(studio)
  expect(page().data.levels.map((l) => l.level)).toEqual([2, 1])
  expect(page().data.always).toContain('Daze')
  expect(page().data.scrolls.map((it) => [it.name, it.level])).toEqual([['Invisibility', 2]])
  page().orders.less(a('web'))
  expect(count('web')).toBe(0)
  expect(page().data.slots[0]!.slots.some((it) => it.spell === null)).toBe(true)
  expect(page().data.plans).toBe(null)
  page().orders.openPlans(true)
  page().orders.keep()
  page().orders.rename('Night watch')
  expect(page().data.plans!.map((it) => it.name)).toEqual(['Night watch'])
  // What a game gets can be written down: no part of the program hides in it.
  expect(JSON.parse(JSON.stringify(page().data))).toEqual(page().data)
})
test('the page of skills narrows down by tags, and takes one in the hand', () => {
  const { studio, desk } = road()
  const page = () => skillsOf(studio)
  const all = () => page().data.chapters.flatMap((it) => it.skills).filter((it) => it.kind !== 'group')
  const before = all().length
  expect(page().data.tags.map((it) => it.tag)).toEqual(expect.arrayContaining(['Spells', 'Everybody', 'Possible now', 'Control']))
  page().orders.tag('Control')
  const control = all().length
  page().orders.tag('Ground')
  // Several tags mean all of them.
  expect(all().every((it) => it.tags.includes('Ground') && it.tags.includes('Control'))).toBe(true)
  expect([control < before, all().length < control, all().length > 0]).toEqual([true, true, true])
  page().orders.clearTags()
  expect(all().length).toBe(before)
  page().orders.tag('Spells')
  // Groups that fill themselves have no level of their own.
  const shown = page().data.chapters.flatMap((it) => it.skills).filter((it) => it.kind !== 'group')
  expect(shown.every((it) => it.level !== null)).toBe(true)
  expect(page().data.defensive).toBe(false)
  page().orders.take(shown[0]!.key)
  expect([page().data.carrying, page().data.about?.name, desk.carried !== null]).toEqual([true, shown[0]!.name, true])
  // The next press lays it down.
  page().orders.take(shown[1]!.key)
  expect(page().data.carrying).toBe(false)
  expect(JSON.parse(JSON.stringify(page().data))).toEqual(page().data)
})

test('those who prepare nothing see what they know, and what is left of the day', () => {
  const scene = SceneSchema.parse({ name: 'T', size: [8, 8], creatures: [{ key: 'sorcerer', hero: hero('sorcerer', 4), at: [1, 1] }, { key: 'fighter', hero: hero('fighter', 1), at: [2, 1] }] })
  const { state, ids } = prepare(scene, content, { seed: 1 })
  const [severin, brana] = [ids['sorcerer']!, ids['fighter']!]
  const spent = change(state, content, (w) => { w.creature(severin).spellbooks['class.sorcerer']!.spent = [0, 2] }).state
  const desk = new Desk(new Commander(new Session(content, quiet, { scene, ids, state: spent })))
  const page = (who: string) => { desk.select(who); return spellsOf({ desk, session: desk.commander.session } as unknown as Studio).data }
  const { book, known, now, about } = page(severin)
  // The rulebook, level 4: 6 spells of level 1 and 3 of level 2 a day, one more of each with Charisma 19. Knows 3 and 1; the bloodline has given one more at level 3.
  expect([book, known.map((it) => it.levels.map(({ level, left, of, spells }) => [level, left, of, spells.length]))]).toEqual([null, [[[2, 4, 4, 1], [1, 5, 7, 4]]]])
  expect([known[0]!.always.length > 3, about?.name === content.action(now!).name]).toEqual([true, true])
  expect(page(brana).known).toEqual([])
})
test('a spell of a school somebody has turned away from says that it takes two slots, and a slot of the own school what it is for', () => {
  const { spells, desk, iselin, studio, now, put } = road()
  put(change(now(), content, (w) => { w.creature(iselin).progressions[0]!.choices['opposition-school'] = ['feature.opposed-abjuration', 'feature.opposed-necromancy']; syncFeatures(w, iselin) }).state)
  desk.select(iselin)
  spells.less(a('mirror-image'))
  spells.less(a('scorching-ray'))
  const { data } = spellsOf(studio)
  const second = data.slots.find((l) => l.level === 2)!.slots
  expect(second.map((s) => s.only)).toEqual([null, null, 'Evocation'])
  const shield = () => spellsOf(studio).data.levels.flatMap((l) => l.spells).find((s) => s.id === a('shield'))!
  expect([shield().takes, shield().goes, shield().full]).toEqual([2, null, 'It takes 2 slots of one level, and nowhere are so many free.'])
  spells.less(a('web'))
  spells.press(a('shield'))
  expect(spells.said?.text).toBe('Shield takes 2 slots of level 2.')
  expect(spellsOf(studio).data.slots.find((l) => l.level === 2)!.slots.map((s) => [s.spell?.id ?? null, s.more])).toEqual([[a('shield'), false], [a('shield'), true], [null, false]])
  spells.press(a('sleep'))
  expect(spells.said?.text).toBe('What is still free is only for Evocation. Take a spell out first.')
})
test('a scroll is made with one press, and undo gives back the spell and the money', () => {
  const { spells, desk, studio, now, put } = road()
  put({ ...now(), containers: { ...now().containers, bag: { money: 10_000 } } })
  desk.choose(a('web'))
  const it = () => spellsOf(studio)
  expect(it().data.makes).toEqual([{ id: 'item.scroll-of-web', name: 'Scroll of Web', price: '75 gp', because: null }])
  it().orders.make('item.scroll-of-web')
  expect([spells.said?.text, now().containers['bag']!.money, it().data.makes[0]!.because]).toEqual(['Scroll of Web lies in the bag.', 2_500, 'No such spell left today.'])
  spells.undo()
  expect([now().containers['bag']!.money, it().data.makes[0]!.because, Object.values(now().items).some((i) => i.base === 'item.scroll-of-web')]).toEqual([10_000, null, false])
})
