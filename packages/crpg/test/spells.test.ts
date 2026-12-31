// The page for preparing spells, as data. The numbers of slots are those of the rulebook.
import { change, execute, giveItem, rest, syncFeatures, type GameState, type SlotPlan } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { changesTo, fitted, lineOf, makesOf, oneLess, oneMore, plansNow, prepare, preparedBooks, readSpellLists, SceneSchema, spellPage, stepBetween, takeBack } from '../src/index.ts'

const content = loadRules()
const WIZARD = 'class.wizard'
const a = (spell: string) => `action.${spell}`
/** An evoker of level 3 with 18 Intelligence: 2 + 1 + 1 slots of the first level, 1 + 1 + 1 of the second. The last one of each is only for evocation. */
const KEPT = { spell: null, ready: true, only: 'Evocation' }
function table(kinds = ['wizard', 'cleric', 'fighter']) {
  const creatures = kinds.map((kind, i) => { const spec = hero(kind, 3); return { key: kind, hero: kind === 'wizard' ? { ...spec, equipment: [], scores: { ...spec.scores, int: 16 }, spells: { [WIZARD]: { known: ['shield', 'sleep', 'magic-missile', 'web'].map(a), prepared: [{ spell: a('shield'), level: 1 }, { spell: a('ray-of-frost'), level: 0 }] } } } : spec, at: [1 + i, 1] } })
  const { state, ids } = prepare(SceneSchema.parse({ name: 'T', size: [8, 8], creatures }), content, { seed: 1 })
  return { state: change(state, content, (w) => rest(w, Object.values(ids))).state, ids, id: ids['wizard']! }
}
const page = (state: GameState, id: string) => spellPage(state, content, id, WIZARD)!
function lay(state: GameState, id: string, spells: SlotPlan[] | null): GameState {
  const done = execute(state, { type: 'prepare', actor: id, book: WIZARD, spells: spells! }, content)
  if (done.status !== 'done') throw new Error(done.status === 'rejected' ? done.reason : done.status)
  return done.state
}
const cast = (state: GameState, id: string, spell: string) => change(state, content, (w) => { const own = w.creature(id).spellbooks[WIZARD]!; own.prepared.find((p) => p.spell === spell)!.used = true; own.fresh = false; w.touch() }).state

test('only those who prepare have such a page', () => {
  const { state, ids } = table()
  expect(['wizard', 'cleric', 'fighter'].map((k) => preparedBooks(state, content, ids[k]!))).toEqual([[WIZARD], ['class.cleric'], []])
  expect(spellPage(state, content, ids['fighter']!, WIZARD)).toBeNull()
})
test('slots, what lies in them, and what is in the book', () => {
  const { state, id } = table()
  const p = page(state, id)
  expect(p.slots.map((s) => s.length)).toEqual([0, 4, 3])
  expect(p.slots[1]).toEqual([{ spell: a('shield'), ready: true }, ...Array(2).fill({ spell: null, ready: true }), KEPT])
  expect(p.reserved).toEqual([{ name: 'Evocation', slots: [0, 1, 1] }])
  expect(p.lines[1]!.map((l) => l.name)).toEqual(['Magic Missile', 'Shield', 'Sleep'])
  expect(p.missing).toContain('Mage Armor')
  // 10 + level of the spell + Intelligence.
  expect([lineOf(p, a('web'))!.dc, lineOf(p, a('shield'))!.dc]).toEqual([10 + 2 + 4, null])
})
test('one more goes into its own level, then into the next one, then nowhere', () => {
  const { id, ...t } = table()
  let { state } = t
  for (const level of [1, 1, 2, 2]) {
    expect(lineOf(page(state, id), a('sleep'))!.goes).toBe(level)
    state = lay(state, id, oneMore(page(state, id), a('sleep')))
  }
  expect(lineOf(page(state, id), a('sleep'))).toMatchObject({ count: 4, ready: 4, goes: null })
  expect(oneMore(page(state, id), a('sleep'))).toBeNull()
  // What is kept for evocation still takes a missile.
  expect(lineOf(page(state, id), a('magic-missile'))!.goes).toBe(1)
  // The slot that is worth the most is given back first.
  expect(changesTo(page(state, id).plan, oneLess(page(state, id), a('sleep'))!)).toEqual([{ spell: a('sleep'), by: -1 }])
  expect(oneLess(page(state, id), a('sleep'))!.filter((s) => s.level === 2)).toHaveLength(1)
})
test('cantrips lie in no slot and are not to be chosen: the page only names them', () => {
  const { state, ids, id } = table()
  const p = page(state, id)
  expect([p.slots[0], p.lines[0], p.always]).toEqual([[], [], ['Acid Splash', 'Daze', 'Disrupt Undead', 'Flare', 'Jolt', 'Light', 'Ray of Frost', 'Resistance', 'Sotto Voce', 'Touch of Fatigue']])
  expect(spellPage(state, content, ids['cleric']!, 'class.cleric')!.always).toEqual(['Enhanced Diplomacy', 'Guidance', 'Light', 'Resistance', 'Sotto Voce', 'Stabilize', 'Vigor', 'Virtue'])
  // A list from before.
  expect(fitted(p, [{ spell: a('daze'), level: 0 }, { spell: a('sleep'), level: 1 }])).toEqual([{ spell: a('sleep'), level: 1 }])
})
test('after the first spell of the day a swapped slot waits, an empty one does not', () => {
  const { state: morning, id } = table()
  let state = cast(morning, id, a('shield'))
  expect(page(state, id).fresh).toBe(false)
  expect(lineOf(page(state, id), a('sleep'))).toMatchObject({ goes: 1, atOnce: true })
  state = lay(state, id, oneLess(page(state, id), a('shield')))
  // The slot of the spell that was cast gives nothing more today.
  expect(page(state, id).slots[1]).toEqual([...Array(3).fill({ spell: null, ready: true }), { spell: null, ready: false, only: 'Evocation' }])
  for (const ready of [1, 2, 3]) {
    state = lay(state, id, oneMore(page(state, id), a('sleep')))
    expect(lineOf(page(state, id), a('sleep'))!.ready).toBe(ready)
  }
})
test('a scroll in the bag can be copied once, and then its spell is in the book', () => {
  const { state: before, id } = table()
  const state = change(before, content, (w) => { for (const item of ['item.scroll-of-mage-armor', 'item.scroll-of-mage-armor', 'item.scroll-of-shield', 'item.scroll-of-bless']) giveItem(w, id, { item }) }).state
  const { copies } = page(state, id)
  expect(copies.map((c) => c.name)).toEqual(['Mage Armor'])
  const done = execute(state, { type: 'copy-spell', actor: id, book: WIZARD, item: copies[0]!.item }, content)
  if (done.status !== 'done') throw new Error('not copied')
  expect(page(done.state, id).copies).toEqual([])
  expect(lineOf(page(done.state, id), a('mage-armor'))).toMatchObject({ count: 0, goes: 1 })
  // Taken back: the scroll is there again.
  const back = takeBack(done.state, stepBetween(state, done.state))!
  expect(page(back, id)).toEqual(page(state, id))
})
test('taking back leaves alone what else has happened, and stops when a spell was cast', () => {
  const { state, id } = table()
  const after = lay(state, id, oneMore(page(state, id), a('sleep')))
  const step = stepBetween(state, after)
  const later = { ...after, clock: after.clock + 10 }
  const back = takeBack(later, step)!
  expect(back.clock).toBe(later.clock)
  expect(page(back, id).plan).toEqual(page(state, id).plan)
  expect(takeBack(cast(after, id, a('sleep')), step)).toBeNull()
})
test('a list is laid out as far as it fits', () => {
  const { state, id } = table()
  const p = page(state, id)
  const plan = [...Array.from({ length: 5 }, () => ({ spell: a('sleep'), level: 1 })), { spell: a('fireball'), level: 3 }, { spell: a('mage-armor'), level: 1 }, { spell: a('web'), level: 2 }, { spell: a('daze'), level: 0 }, { spell: a('daze'), level: 0 }, { spell: a('web'), level: 1 }]
  const fits = fitted(p, plan)
  expect(fits.map((s) => `${s.spell.slice(7)} ${s.level}`)).toEqual(['sleep 1', 'sleep 1', 'sleep 1', 'web 2'])
  expect(page(lay(state, id, fits), id).plan).toHaveLength(4)
})
test('a list holds everybody who prepares, survives being saved, and nonsense is left out', () => {
  const { state, ids } = table()
  const list = { name: 'Road', plans: plansNow(state, content, Object.values(ids)) }
  expect(Object.keys(list.plans)).toEqual([ids['wizard'], ids['cleric']])
  expect(readSpellLists(JSON.parse(JSON.stringify([list, { name: '' }, 7])))).toEqual([list])
  expect(readSpellLists(undefined)).toEqual([])
})
test('a spell from a school somebody has turned away from takes two slots', () => {
  const { state: before, id } = table()
  const state = change(before, content, (w) => { w.creature(id).progressions[0]!.choices['opposition-school'] = ['feature.opposed-enchantment', 'feature.opposed-necromancy']; syncFeatures(w, id) }).state
  const p = page(state, id)
  expect([lineOf(p, a('sleep')), lineOf(p, a('shield'))].map((l) => [l!.takes, l!.goes])).toEqual([[2, 1], [1, 1]])
  const after = page(lay(state, id, oneMore(p, a('sleep'))), id)
  expect(after.slots[1]).toEqual([{ spell: a('shield'), ready: true }, { spell: a('sleep'), ready: true }, { spell: a('sleep'), ready: true, more: true }, KEPT])
  expect(lineOf(after, a('sleep'))!.goes).toBe(2)
})
test('a scroll is written out of a ready spell, for half its price, and that can be taken back', () => {
  const { state: before, id } = table()
  const state = { ...before, containers: { ...before.containers, bag: { money: 10_000 } } }
  const [it] = makesOf(state, content, id, WIZARD, a('shield'))
  expect(it).toEqual({ item: 'item.scroll-of-shield', name: 'Scroll of Shield', level: 1, cost: 1_250, problem: null })
  const done = execute(state, { type: 'make-item', actor: id, book: WIZARD, spell: a('shield'), level: it!.level, item: it!.item }, content)
  if (done.status !== 'done') throw new Error('not made')
  expect(done.state.containers['bag']!.money).toBe(8_750)
  expect(makesOf(done.state, content, id, WIZARD, a('shield'))[0]!.problem).toBe('no such spell left today')
  const step = stepBetween(state, done.state)
  const back = takeBack(done.state, step)!
  expect([back.items, back.containers, page(back, id)]).toEqual([state.items, state.containers, page(state, id)])
  // Once it is read, there is nothing to take back.
  expect(takeBack({ ...done.state, items: state.items }, step)).toBeNull()
})
