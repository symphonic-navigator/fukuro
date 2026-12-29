import { turnPage } from '../src/game/book.ts'
import { begin, isGroup, prepare, SceneSchema, type Bar, type Shortcut, type What, type SceneCreature } from '@fukuro/crpg'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { change, currentActor } from '@fukuro/rules'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { readSave, Session } from '../src/game/session.ts'

const content = loadRules()
const quiet = { setActors() {}, async play() {}, skip() {} }
const settled = () => new Promise((resolve) => setTimeout(resolve, 20))
/** Turns come in the order of the list. */
async function table(creatures: Omit<SceneCreature, 'key'>[], order: string[]) {
  const scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: creatures.map((c, i) => ({ controller: 'player', ...c, key: `k${i}` })) })
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const { state } = change(begun.state, content, (w) => { w.state.encounter!.acted = Object.keys(w.state.creatures) })
  const session = new Session(content, quiet, { scene, ids: prepared.ids, state })
  await session.start()
  while (currentActor(session.snapshot.state.encounter!) !== order[0]) await session.order({ type: 'end-turn', actor: currentActor(session.snapshot.state.encounter!)! })
  // The rest of the round in the wanted order.
  const e = session.snapshot.state.encounter!
  e.order = order.map((id, i) => ({ ...e.order.find((x) => x.creature === id)!, initiative: 20 - i }))
  e.current = 0
  const commander = new Commander(session)
  const kept: Record<string, Bar>[] = []
  const desk = new Desk(commander, () => {}, (bars) => kept.push(bars))
  commander.subscribe(() => desk.follow())
  return { session, commander, desk, kept }
}
const PARTY: Omit<SceneCreature, 'key'>[] = [{ hero: hero('fighter', 3), at: [3, 3] }, { hero: hero('rogue', 3), at: [3, 5] }, { hero: hero('cleric', 3), at: [3, 7] }, { monster: 'creature.orc', at: [4, 3], controller: 'ai' }]

test('selecting a hero who can act right now hands over the turn, any other is only looked at', async () => {
  const { commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  expect(desk.party).toEqual(['brana', 'pell', 'dagna'])
  expect([desk.selected, commander.group]).toEqual(['brana', ['brana', 'pell']])
  desk.select('pell')
  await settled()
  expect([desk.selected, commander.actor]).toEqual(['pell', 'pell'])
  desk.select('dagna')
  await settled()
  expect([desk.selected, commander.actor]).toEqual(['dagna', 'pell'])
  expect(desk.use({ slot: 0 })).toBe(false)
  expect(desk.complaint).toContain('not the turn of Dagna')
  desk.select('brana')
  await settled()
  expect(commander.actor).toBe('brana')
})
test('the next hero is the next one who can act too', async () => {
  const { commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.next()
  await settled()
  expect(commander.actor).toBe('pell')
  desk.next()
  await settled()
  expect(commander.actor).toBe('brana')
  // On the pages everybody can be looked at.
  desk.open('hero')
  desk.next(-1)
  expect(desk.selected).toBe('dagna')
})
test('a slot arms what has to be aimed, does the rest at once, and says what is in the way', async () => {
  const { session, commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const slot = (name: string) => ({ slot: desk.cells(desk.selected!).findIndex((c) => c?.front.name === name) })
  expect(desk.use(slot('Greatsword'))).toBe(true)
  expect(commander.armed).toMatchObject({ kind: 'attack', thrown: false })
  expect(commander.isArmed(desk.abilityAt(slot('Greatsword'))!)).toBe(true)
  desk.put(11, { kind: 'order', order: 'total-defense' })
  expect(desk.use({ slot: 11 })).toBe(true)
  await settled()
  expect(session.snapshot.log.some((l) => /Brana.*defen/i.test(l.text))).toBe(true)
  expect(desk.use(slot('Greatsword'))).toBe(false)
  expect(desk.complaint).toMatch(/^Greatsword: /)
})
test('acting later is aimed at somebody who acts later', async () => {
  const { session, commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.put(10, { kind: 'delay' })
  desk.use({ slot: 10 })
  expect(commander.targets()).toEqual(['pell', 'orc', 'dagna'])
  expect(commander.aimsAt('orc')).toBe(true)
  commander.clickOn('pell')
  await settled()
  expect(commander.actor).toBe('pell')
  expect(session.snapshot.state.encounter!.order.map((e) => e.creature)).toEqual(['pell', 'brana', 'orc', 'dagna'])
})
test('a bar nobody touched stays in place and takes in what is new; a changed one is kept until it is reset', async () => {
  const { session, desk, kept } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const before = desk.bar('brana')
  expect(before[0]).toEqual({ kind: 'attack', hand: 'main-hand', thrown: false })
  expect(desk.isOwn('brana')).toBe(false)
  desk.put(5, before[0] as Shortcut)
  expect([desk.bar('brana')[0], desk.bar('brana')[5]]).toEqual([before[5], before[0]])
  expect(desk.isOwn('brana')).toBe(true)
  expect(kept.at(-1)).toHaveProperty('brana')
  const read = readSave(session.save(), content)
  expect(read.ok && read.bars!['brana']![5]).toEqual(before[0])
  desk.reset()
  expect(desk.bar('brana')).toEqual(before)
})
const TWO: What = { kind: 'group', of: [{ kind: 'trip' }, { kind: 'disarm' }], last: 0 }
/** An own bar: a blow, a group of two, and room. */
const small = (): Bar => [{ kind: 'attack', hand: 'main-hand', thrown: false }, TWO, ...Array<null>(10).fill(null)]
async function own() {
  const all = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  all.session.bars = { brana: small() }
  return all
}
test('from the book onto the bar: the hand finds a free place, and what lay there is in the hand', async () => {
  const { desk } = await own()
  desk.change({ slot: 0 })
  expect([desk.page, desk.changing]).toEqual(['skills', true])
  desk.take({ kind: 'charge' })
  expect(desk.light).toEqual({ slot: 2 })
  desk.setLight({ slot: 0 })
  desk.layDown()
  expect(desk.bar('brana')[0]).toEqual({ kind: 'charge' })
  expect(desk.carried!.what).toMatchObject({ kind: 'attack' })
  desk.setLight({ slot: 3 })
  desk.layDown()
  expect([desk.bar('brana')[3], desk.carried]).toEqual([{ kind: 'attack', hand: 'main-hand', thrown: false }, null])
  // Every step can be taken back.
  desk.undo()
  desk.undo()
  expect(desk.bar('brana')).toEqual(small())
  desk.done()
  expect([desk.page, desk.light]).toEqual([null, { slot: 0 }])
})
test('putting together, a bundle of marks, and off the bar again', async () => {
  const { desk } = await own()
  desk.change({ slot: 0 })
  desk.layDown({ slot: 0 })
  desk.together({ slot: 1 })
  expect(desk.bar('brana')[0]).toBeNull()
  expect(desk.bar('brana')[1]).toMatchObject({ kind: 'group', of: [{ kind: 'trip' }, { kind: 'disarm' }, { kind: 'attack' }], last: 0 })
  const kit = desk.commander.kitOf('brana')
  const [a, b] = [kit.find((k) => k.shortcut.kind === 'charge')!, kit.find((k) => k.shortcut.kind === 'step')!]
  desk.markSkill(a.key)
  desk.markSkill(b.key)
  const bundle = desk.bundleOf(a.shortcut)
  expect(isGroup(bundle)).toBe(true)
  desk.take(bundle)
  desk.layDown()
  expect(desk.bar('brana')[0]).toMatchObject({ kind: 'group', of: [a.shortcut, b.shortcut] })
  desk.together({ slot: 1, i: 0 })
  expect(desk.bar('brana')[1]).toMatchObject({ of: [{ kind: 'disarm' }, { kind: 'attack' }] })
  desk.layDown({ slot: 1 })
  desk.dropOutside()
  expect(desk.bar('brana')[1]).toBeNull()
})
test('what a hero no longer has stays in its slot and says so', async () => {
  const { desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.put(3, { kind: 'potion', base: 'item.potion-of-cure-light-wounds' })
  desk.put(4, { kind: 'action', action: 'action.gone' })
  expect(desk.cells('brana')[4]!.front).toMatchObject({ name: 'Unknown', problem: 'not there now' })
})
test('opening the book at an ability, turning pages, closing', async () => {
  const { desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.openAt(desk.abilityAt({ slot: 0 })!)
  expect([desk.page, desk.chosen !== null]).toEqual(['skills', true])
  // Without a story the book has only the pages about the heroes, and the last one is followed by the first.
  turnPage({ desk, tale: null }, 1)
  expect(desk.page).toBe('spells')
  turnPage({ desk, tale: null }, 1)
  expect(desk.page).toBe('bestiary')
  turnPage({ desk, tale: null }, 1)
  expect(desk.page).toBe('hero')
  desk.close()
  desk.toggle()
  expect(desk.page).toBe('hero')
  desk.toggle()
  expect(desk.page).toBeNull()
})
test('a group opens at what was used last, and twice the button does it again', async () => {
  const { commander, desk } = await own()
  desk.enterBar()
  expect(desk.light).toEqual({ slot: 0 })
  desk.walkBar('right')
  // The empty places are left out: from the last one it goes on with the first.
  desk.walkBar('right')
  expect(desk.light).toEqual({ slot: 0 })
  desk.walkBar('left')
  desk.press()
  expect([desk.opened, desk.light]).toEqual([1, { slot: 1, i: 0 }])
  desk.walkBar('up')
  expect(desk.light).toEqual({ slot: 1, i: 1 })
  desk.press()
  expect([commander.armed, desk.light, desk.opened]).toEqual([{ kind: 'disarm' }, null, null])
  // Back from aiming one is where one came from.
  desk.unaim(true)
  expect([commander.armed, desk.light, desk.opened]).toEqual([null, { slot: 1, i: 1 }, 1])
  desk.press()
  commander.clickOn('orc')
  await settled()
  expect(desk.bar('brana')[1]).toMatchObject({ last: 1 })
  desk.enterBar()
  expect(desk.light).toEqual({ slot: 1 })
})
test('a number opens a group, and the same one again does what lies in front', async () => {
  const { commander, desk } = await own()
  desk.pressKey(1)
  expect([desk.opened, commander.armed]).toEqual([1, null])
  desk.pressKey(1)
  expect(commander.armed).toEqual({ kind: 'trip' })
  desk.pressKey(7)
  expect(desk.complaint).toMatch(/empty/)
})
test('the last skill once more, without a way through the bar', async () => {
  const { commander, desk } = await own()
  desk.again()
  // Nothing was done yet, so the bar opens.
  expect(desk.light).toEqual({ slot: 0 })
  desk.press()
  commander.clickOn('orc')
  await settled()
  expect(commander.armed).toBeNull()
  desk.again()
  expect(desk.light === null || desk.complaint !== null).toBe(true)
  expect(desk.last).toMatchObject({ shortcut: { kind: 'attack' } })
})
test('a bar saved before there were groups comes back with everything in it', async () => {
  const { session } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const old = [{ kind: 'attack', hand: 'main-hand', thrown: false }, ...Array(17).fill(null), { kind: 'trip' }, { kind: 'charge' }]
  const read = readSave(JSON.stringify({ ...JSON.parse(session.save()), bars: { brana: old } }), content)
  const bar = read.ok ? read.bars!['brana']! : []
  expect(bar).toHaveLength(12)
  expect(bar.filter(Boolean)).toEqual([old[0], { kind: 'trip' }, { kind: 'charge' }])
})

test('a stance is switched on for this round, or locked, and pressed once more it is off', async () => {
  const { commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.put(11, { kind: 'action', action: 'action.fight-defensively' })
  const at = { slot: 11 }
  const now = () => { const { on, locked = false } = desk.abilityAt(at)!; return [on, locked, desk.canLock(desk.abilityAt(at))] }
  expect(now()).toEqual([false, false, true])
  desk.enterBar(at)
  desk.press()
  await settled()
  // It costs nothing, so one is still in the bar.
  expect([now(), desk.light]).toEqual([[true, false, true], at])
  // Holding X means the last deed, and that would only switch it off again.
  expect(desk.last).toBeNull()
  expect(desk.lock()).toBe(true)
  await settled()
  expect(now()).toEqual([true, true, false])
  expect(desk.lock()).toBe(false)
  desk.press()
  await settled()
  expect(now()).toEqual([false, false, true])
  desk.pressKey(11, true)
  await settled()
  expect(now()).toEqual([true, true, false])
  // What is no stance cannot be locked: with Shift, too, a number only uses it.
  expect(desk.canLock(desk.abilityAt({ slot: 0 }))).toBe(false)
  desk.pressKey(0, true)
  expect(commander.armed).toMatchObject({ kind: 'attack' })
})
