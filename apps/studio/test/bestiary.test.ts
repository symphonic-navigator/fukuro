// The bestiary in the book and the window for looking closely: what is chosen, what the buttons do, and what a save keeps.
import { begin, oddsBetween, prepare, SceneSchema } from '@fukuro/crpg'
import { change } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { beastOf } from '../src/gui/beast.ts'
import { readSave, Session } from '../src/game/session.ts'

const content = loadRules()
const quiet = { setActors() {}, async play() {}, skip() {} }
const c = (name: string) => `creature.${name}`
const LORE = { wolf: 4, 'small-air-elemental': 4, 'medium-air-elemental': 1, skeleton: 2 }
/** A fight with two ghouls, by a party that has met others before. */
function table() {
  const scene = SceneSchema.parse({ name: 'Crypt', size: [12, 12], creatures: [{ key: 'one', hero: hero('fighter', 3), at: [2, 2] }, { key: 'two', hero: hero('cleric', 3), at: [3, 2] }, ...[8, 9].map((x, i) => ({ key: `g${i}`, monster: c('ghoul'), at: [x, 8] }))] })
  const ready = prepare(scene, content, { seed: 1 })
  const begun = begin(scene, ready, content, () => null as never, null as never)
  if (!begun.ok) throw new Error(begun.reason)
  const state = change(begun.state, content, (w) => { for (const [name, level] of Object.entries(LORE)) w.state.lore[c(name)] = { level, met: 1, beaten: 0, last: 1, place: 'Hill' } }).state
  const session = new Session(content, quiet, { scene, ids: ready.ids, state })
  const desk = new Desk(new Commander(session))
  return { session, desk, bestiary: desk.bestiary, ids: ready.ids }
}

test('another creature begins with its strongest version, and the cross goes through them', () => {
  const { desk, bestiary } = table()
  desk.open('bestiary')
  desk.choose(bestiary.beasts.find((b) => b.name === 'Air Elemental')!.id)
  const seen = () => bestiary.now!.page.study.name
  expect(seen()).toBe('Medium Air Elemental')
  bestiary.turnVersion(1)
  expect(seen()).toBe('Small Air Elemental')
  // There is none below it.
  bestiary.turnVersion(1)
  expect(seen()).toBe('Small Air Elemental')
  // The light coming back to the same entry leaves the version alone.
  desk.choose(bestiary.now!.beast.id)
  expect(seen()).toBe('Small Air Elemental')
})
test('whoever is read stays open while the list changes, unless they are no longer in it', () => {
  const { desk, bestiary } = table()
  desk.open('bestiary', c('wolf'))
  bestiary.turnGroup(1)
  bestiary.turnOrder()
  expect([bestiary.group, bestiary.order, bestiary.now!.page.key]).toEqual(['What hurts it', 'Challenge', c('wolf')])
  bestiary.turnGroup(-1)
  bestiary.turnShow(1)
  // Everything is known about the wolf.
  expect([bestiary.show, bestiary.now!.page.key === c('wolf')]).toEqual(['Not all known', false])
  bestiary.turnShow(-1)
  bestiary.turnShow(-1)
  expect(bestiary.show).toBe('News')
})
test('what was read is not new, and a save remembers it', () => {
  const { session, desk, bestiary } = table()
  desk.open('bestiary', c('wolf'))
  expect(bestiary.now!.page.fresh).toBe(true)
  bestiary.read(c('wolf'))
  expect(bestiary.now!.page.fresh).toBe(false)
  // It stays among the news until the book is opened again.
  expect(bestiary.news.has(c('wolf'))).toBe(true)
  desk.close()
  desk.open('bestiary')
  expect(bestiary.news.has(c('wolf'))).toBe(false)
  expect(readSave(session.save(), content)).toMatchObject({ loreRead: { [c('wolf')]: 4 } })
})
test('one stays beside another, and a second press takes it away', () => {
  const { desk, bestiary } = table()
  desk.open('bestiary', c('wolf'))
  bestiary.pin(c('wolf'))
  bestiary.version(c('skeleton'))
  expect([bestiary.beside, bestiary.now!.page.key]).toEqual([c('wolf'), c('skeleton')])
  bestiary.pin(c('wolf'))
  expect(bestiary.beside).toBeNull()
})
test('only enemies are looked at closely, and with a chance to hit', () => {
  const { session, bestiary, ids } = table()
  expect(bestiary.look(ids['one']!)).toBe(false)
  expect(bestiary.look(ids['g0']!)).toBe(true)
  expect(bestiary.subject!.key).toBe(c('ghoul'))
  const odds = oddsBetween(session.snapshot.state, content, ids['one']!, ids['g0']!)
  expect([odds.hits, odds.hit].every((n) => n !== null && n >= 5 && n <= 95 && n % 5 === 0)).toBe(true)
  // Opening the book closes the window.
  bestiary.begin(c('ghoul'))
  expect([bestiary.looking, bestiary.now!.page.key]).toEqual([null, c('ghoul')])
})

test('a page gets only what the party knows, and a sentence for the rest', () => {
  const { session, bestiary } = table()
  const { state } = session.snapshot
  const page = (name: string) => beastOf(state, content, bestiary.pageOf(c(name))!)
  // Known up to its nature: hit points and what hurts it, but neither its attacks nor what else it can do.
  expect(page('skeleton')).toMatchObject({ kind: 'Medium undead', challenge: '1/3', met: 1, defence: { ac: 16, hp: 4 }, nature: { reductions: [{ but: ['Bludgeoning'], amount: 5 }] }, attack: null, gifts: null, trained: null })
  const [defence, , attack] = page('skeleton').parts
  expect(defence).toMatchObject({ id: 'defence', how: 'own', finder: null })
  expect(attack).toMatchObject({ id: 'attack', how: null, finder: { words: expect.stringMatching(/finds out with|would need|Nobody here is trained/) } })
  expect(page('wolf')).toMatchObject({ attack: { attacks: [{ name: 'Bite', bonus: 2, dice: '1d6', damage: 1, crit: '' }], speed: 50 }, trained: [{ name: 'Perception', bonus: 5 }, { name: 'Stealth', bonus: 6 }] })
  expect(page('wolf').gifts!.map((g) => g.name)).toContain('Trip')
})
