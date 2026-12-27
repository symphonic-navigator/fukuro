import { turnPage } from '../src/game/book.ts'
import { begin, prepare, SceneSchema, type Bar, type SceneCreature } from '@fukuro/crpg'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { change, currentActor } from '@fukuro/rules'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk, WHEEL_SIZE } from '../src/game/desk.ts'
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
  expect(desk.use(0)).toBe(false)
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
  const slot = (name: string) => desk.slots(desk.selected!).findIndex((a) => a?.name === name)
  expect(desk.use(slot('Greatsword'))).toBe(true)
  expect(commander.armed).toMatchObject({ kind: 'attack', thrown: false })
  expect(commander.isArmed(desk.slots('brana')[slot('Greatsword')]!)).toBe(true)
  desk.put(19, { kind: 'order', order: 'total-defense' })
  expect(desk.use(19)).toBe(true)
  await settled()
  expect(session.snapshot.log.some((l) => /Brana.*defen/i.test(l.text))).toBe(true)
  expect(desk.use(slot('Greatsword'))).toBe(false)
  expect(desk.complaint).toMatch(/^Greatsword: /)
})
test('acting later is aimed at somebody who acts later', async () => {
  const { session, commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.put(18, { kind: 'delay' })
  desk.use(18)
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
  desk.put(5, before[0]!, 0)
  expect([desk.bar('brana')[0], desk.bar('brana')[5]]).toEqual([before[5], before[0]])
  expect(desk.isOwn('brana')).toBe(true)
  expect(kept.at(-1)).toHaveProperty('brana')
  const read = readSave(session.save(), content)
  expect(read.ok && read.bars!['brana']![5]).toEqual(before[0])
  desk.reset()
  expect(desk.bar('brana')).toEqual(before)
})
test('taking and laying down: from the book into a slot, from slot to slot, and back', async () => {
  const { desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const [first, second] = desk.bar('brana')
  desk.take({ kind: 'trip' })
  expect(desk.lay(0)).toBe(true)
  expect(desk.bar('brana')[0]).toEqual({ kind: 'trip' })
  desk.take(second!, 1)
  desk.lay(null)
  expect(desk.bar('brana')[1]).toEqual(second)
  expect(desk.add({ kind: 'trip' })).toBe(false)
  desk.clear(0)
  expect(desk.add(first!)).toBe(true)
  expect(desk.bar('brana')[0]).toEqual(first)
})
test('what a hero no longer has stays in its slot and says so', async () => {
  const { desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.put(3, { kind: 'potion', base: 'item.potion-of-cure-light-wounds' })
  desk.put(4, { kind: 'action', action: 'action.gone' })
  expect(desk.slots('brana')[4]).toMatchObject({ name: 'Unknown', problem: 'not there now' })
})
test('opening the book at an ability, turning pages, closing', async () => {
  const { desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.openAt(desk.slots('brana')[0]!)
  expect([desk.page, desk.chosen !== null]).toEqual(['skills', true])
  // Without a story the book has the three pages about the heroes, and the last one is followed by the first.
  turnPage({ desk, tale: null }, 1)
  expect(desk.page).toBe('hero')
  desk.close()
  desk.toggle()
  expect(desk.page).toBe('hero')
  desk.toggle()
  expect(desk.page).toBeNull()
})
test('the shoulder buttons get a skill ready, and one more press back lets go of all', async () => {
  const { commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const usable = desk.slots('brana').slice(0, WHEEL_SIZE).flatMap((a, i) => (a && a.problem === null ? [i] : []))
  expect(usable.length).toBeGreaterThan(1)
  desk.turnSkill(1)
  const first = desk.slots('brana')[usable[0]!]!
  // What has to be aimed is in the hand at once, anything else waits for A.
  expect(commander.isArmed(first) || desk.ready === usable[0]).toBe(true)
  desk.turnSkill(-1)
  expect([commander.armed, desk.ready]).toEqual([null, null])
  desk.turnSkill(-1)
  const last = usable.at(-1)!
  expect(commander.isArmed(desk.slots('brana')[last]!) || desk.ready === last).toBe(true)
  // Nobody turns the skills of somebody whose turn it is not.
  desk.unready()
  commander.arm(null)
  desk.select('dagna')
  desk.turnSkill(1)
  expect([commander.armed, desk.ready]).toEqual([null, null])
})
