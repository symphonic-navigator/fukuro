import { turnPage } from '../src/game/book.ts'
import { begin, everything, isGroup, nameOfPage, prepare, SceneSchema, type Bar, type HeroBars, type SceneCreature, type Shortcut, type What } from '@fukuro/crpg'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { change, currentActor } from '@fukuro/rules'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk, STRIP } from '../src/game/desk.ts'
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
  const kept: Record<string, HeroBars>[] = []
  const desk = new Desk(commander, () => {}, (bars) => kept.push(bars))
  commander.subscribe(() => desk.follow())
  return { session, commander, desk, kept }
}
const PARTY: Omit<SceneCreature, 'key'>[] = [{ hero: hero('fighter', 3), at: [3, 3] }, { hero: hero('rogue', 3), at: [3, 5] }, { hero: hero('cleric', 3), at: [3, 7] }, { monster: 'creature.orc', at: [4, 3], controller: 'ai' }]

/** Where a skill lies in the bar of whoever is selected. */
function within(desk: Desk, what: Shortcut): { slot: number; i: number } {
  for (const [slot, it] of desk.bar(desk.selected!).entries()) {
    const i = everything(it).findIndex((s) => JSON.stringify(s) === JSON.stringify(what))
    if (i >= 0) return { slot, i }
  }
  throw new Error(`${JSON.stringify(what)} is not in the bar`)
}
const EMPTY = Array<null>(12).fill(null)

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
test('when a turn is over the bar goes on to the next hero at once, and waits while others act', async () => {
  const { session, commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  // What is seen whenever anything changes, also while the film still plays.
  const seen: { acts: string; selected: string | null; waits: boolean; busy: boolean }[] = []
  commander.subscribe(() => {
    const { state, busy } = session.snapshot
    seen.push({ acts: currentActor(state.encounter!)!, selected: desk.selected, waits: desk.waits(desk.selected!), busy })
  })
  expect([desk.waits('brana'), desk.waits('pell'), desk.waits('dagna')]).toEqual([false, false, true])
  await session.order({ type: 'end-turn', actor: 'brana' })
  const early = seen.filter((it) => it.acts === 'pell' && it.busy)
  expect(early.length).toBeGreaterThan(0)
  for (const it of early) expect(it).toMatchObject({ selected: 'pell', waits: false })
  seen.length = 0
  await session.order({ type: 'end-turn', actor: 'pell' })
  await settled()
  const orc = seen.filter((it) => it.acts === 'orc')
  expect(orc.length).toBeGreaterThan(0)
  for (const it of orc) expect(it).toMatchObject({ selected: 'pell', waits: true })
  expect([commander.actor, desk.selected, desk.waits('dagna')]).toEqual(['dagna', 'dagna', false])
})
test('whoever looks at another hero during a deed keeps looking at them', async () => {
  const { session, commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const deed = session.order({ type: 'total-defense', actor: 'brana' })
  desk.select('dagna')
  await deed
  expect([commander.actor, desk.selected, desk.waits('dagna'), desk.waits('brana')]).toEqual(['brana', 'dagna', true, false])
})
test('the only hero left is selected again in every round', async () => {
  const { session, commander, desk } = await table([PARTY[0]!, PARTY[3]!], ['brana', 'orc'])
  await session.order({ type: 'end-turn', actor: 'brana' })
  await settled()
  expect([commander.actor, desk.selected, desk.waits('brana')]).toEqual(['brana', 'brana', false])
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
  expect(desk.use(within(desk, { kind: 'order', order: 'total-defense' }))).toBe(true)
  await settled()
  expect(session.snapshot.log.some((l) => /Brana.*defen/i.test(l.text))).toBe(true)
  expect(desk.use(slot('Greatsword'))).toBe(false)
  expect(desk.complaint).toMatch(/^Greatsword: /)
})
test('acting later is aimed at somebody who acts later', async () => {
  const { session, commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.use(within(desk, { kind: 'delay' }))
  expect(commander.targets()).toEqual(['pell', 'orc', 'dagna'])
  expect(commander.aimsAt('orc')).toBe(true)
  commander.clickOn('pell')
  await settled()
  expect(commander.actor).toBe('pell')
  expect(session.snapshot.state.encounter!.order.map((e) => e.creature)).toEqual(['pell', 'brana', 'orc', 'dagna'])
})
const S = (name: string, level = 1): Shortcut => ({ kind: 'spell', book: 'class.cleric', spell: `action.${name}`, level })
const [BLESS, SHIELD, FAVOR] = [S('bless'), S('shield-of-faith'), S('divine-favor')]
const TWO: What = { kind: 'group', of: [BLESS, SHIELD], last: 0 }
/** An own page: a spell, a group of two, and room. */
const small = (): Bar => [FAVOR, TWO, ...Array<null>(10).fill(null)]
/** Dagna, who casts, acts first. Nothing new comes onto her page. */
async function own() {
  const all = await table(PARTY, ['dagna', 'brana', 'orc', 'pell'])
  all.session.bars = { dagna: { pages: [{ slots: small() }], known: null, fronts: {} } }
  return all
}
const above = (desk: Desk, id = 'dagna') => desk.bar(id).slice(12)

test('the lower row is the same for everybody and stays as it is', async () => {
  const { desk } = await own()
  for (const id of desk.party) expect(desk.bar(id)[0], id).toEqual({ kind: 'attack', hand: 'main-hand', thrown: false })
  expect(desk.bar('dagna')[1]).toEqual({ kind: 'charge' })
  const before = desk.bar('dagna')
  desk.change()
  desk.layDown({ slot: 0 })
  expect([desk.carried, desk.complaint]).toEqual([null, expect.stringMatching(/lower bar stays/)])
  desk.take(FAVOR)
  desk.layDown({ slot: 3 })
  desk.together({ slot: 3 })
  desk.put(4, FAVOR)
  expect(desk.bar('dagna')).toEqual(before)
})
test('everything a hero can do goes into the upper row, for everybody, and stays in the lower one as well', async () => {
  const { session, desk } = await table(PARTY, ['brana', 'dagna', 'orc', 'pell'])
  session.bars = { brana: { pages: [{ slots: [...EMPTY] }], known: null, fronts: {} } }
  expect(above(desk, 'brana')).toEqual(EMPTY)
  const low = desk.bar('brana').slice(0, 12)
  const all = desk.commander.kitOf('brana').map((a) => a.shortcut)
  desk.change()
  for (const what of all.slice(0, 12)) {
    desk.take(what)
    expect([desk.carried?.what, desk.complaint]).toEqual([what, null])
    desk.layDown()
  }
  expect(above(desk, 'brana')).toEqual(all.slice(0, 12))
  expect(desk.bar('brana').slice(0, 12)).toEqual(low)
  const read = readSave(session.save(), content)
  expect(read.ok && read.bars!['brana']!.pages![0]!.slots).toEqual(all.slice(0, 12))
  // From there it does the same as from below.
  desk.done()
  const charge = all.findIndex((s) => s.kind === 'charge')
  expect(desk.abilityAt({ slot: 12 + charge })).toEqual(desk.abilityAt({ slot: 1 }))
  expect(nameOfPage(desk.pages('brana')[0]!, desk.commander.kitOf('brana'), content)).toBe('Your own')
})
test('a bar nobody touched is all groups; a changed one is kept until it is reset', async () => {
  const { session, desk, kept } = await table(PARTY, ['dagna', 'brana', 'orc', 'pell'])
  const before = above(desk)
  expect(before.filter(Boolean).every(isGroup)).toBe(true)
  expect(desk.isOwn('dagna')).toBe(false)
  desk.put(23, FAVOR)
  expect(desk.bar('dagna')[23]).toEqual(FAVOR)
  expect(desk.isOwn('dagna')).toBe(true)
  expect(kept.at(-1)).toHaveProperty('dagna')
  const read = readSave(session.save(), content)
  expect(read.ok && read.bars!['dagna']!.pages![0]!.slots[11]).toEqual(FAVOR)
  desk.reset()
  expect(above(desk)).toEqual(before)
})
test('from the book onto the bar: the hand finds a free place, and what lay there is in the hand', async () => {
  const { desk } = await own()
  desk.change({ slot: 12 })
  expect([desk.page, desk.changing]).toEqual(['skills', true])
  desk.take(BLESS)
  expect(desk.light).toEqual({ slot: 14 })
  desk.setLight({ slot: 12 })
  desk.layDown()
  expect(desk.bar('dagna')[12]).toEqual(BLESS)
  expect(desk.carried!.what).toEqual(FAVOR)
  desk.setLight({ slot: 15 })
  desk.layDown()
  expect([desk.bar('dagna')[15], desk.carried]).toEqual([FAVOR, null])
  // Every step can be taken back.
  desk.undo()
  desk.undo()
  expect(above(desk)).toEqual(small())
  desk.done()
  expect([desk.page, desk.light]).toEqual([null, { slot: 12 }])
})
test('putting together, a bundle of marks, and off the bar again', async () => {
  const { desk } = await own()
  desk.change({ slot: 12 })
  desk.layDown({ slot: 12 })
  desk.together({ slot: 13 })
  expect(above(desk)).toEqual([null, { kind: 'group', of: [BLESS, SHIELD, FAVOR], last: 0 }, ...EMPTY.slice(2)])
  const kit = desk.commander.kitOf('dagna')
  const [a, b] = [FAVOR, SHIELD].map((s) => kit.find((k) => JSON.stringify(k.shortcut) === JSON.stringify(s))!)
  desk.markSkill(a!.key)
  desk.markSkill(b!.key)
  const bundle = desk.bundleOf(a!.shortcut)
  expect(isGroup(bundle)).toBe(true)
  desk.take(bundle)
  desk.layDown()
  expect(desk.bar('dagna')[12]).toMatchObject({ kind: 'group', of: [FAVOR, SHIELD] })
  desk.together({ slot: 13, i: 0 })
  expect(desk.bar('dagna')[13]).toMatchObject({ of: [SHIELD, FAVOR] })
  desk.layDown({ slot: 13 })
  desk.dropOutside()
  expect(desk.bar('dagna')[13]).toBeNull()
})
test('what a hero no longer has stays in its slot and says so', async () => {
  const { desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.put(20, { kind: 'spell', book: 'class.wizard', spell: 'action.gone', level: 3 })
  expect(desk.cells('brana')[20]!.front).toMatchObject({ name: 'Unknown', problem: 'not there now' })
})
test('opening the book at an ability, turning pages, closing', async () => {
  const { desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.openAt(desk.abilityAt({ slot: 0 })!)
  expect([desk.page, desk.chosen !== null]).toEqual(['skills', true])
  // The last page of a screen is followed by its first.
  turnPage({ desk, tale: null }, 1)
  expect(desk.page).toBe('feats')
  turnPage({ desk, tale: null }, 1)
  expect(desk.page).toBe('spells')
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
  expect(desk.light).toEqual({ slot: 12 })
  desk.walkBar('right')
  // The empty places are left out: from the last one it goes on with the first of the same row.
  desk.walkBar('right')
  expect(desk.light).toEqual({ slot: 12 })
  desk.walkBar('left')
  desk.press()
  expect([desk.opened, desk.light]).toEqual([13, { slot: 13, i: 0 }])
  desk.walkBar('up')
  expect(desk.light).toEqual({ slot: 13, i: 1 })
  desk.press()
  expect([commander.armed, desk.light, desk.opened]).toEqual([expect.objectContaining({ spell: 'action.shield-of-faith' }), null, null])
  // Back from aiming one is where one came from.
  desk.unaim(true)
  expect([commander.armed, desk.light, desk.opened]).toEqual([null, { slot: 13, i: 1 }, 13])
  desk.press()
  commander.clickOn('dagna')
  await settled()
  // She had it once. It is the choice all the same, and comes back with the next rest.
  expect(desk.bar('dagna')[13]).toMatchObject({ last: 1 })
  desk.enterBar()
  expect(desk.light).toEqual({ slot: 13 })
})
test('up and down go from row to row, and above them to what is switched on', async () => {
  const { desk } = await own()
  desk.enterBar({ slot: 0 })
  expect(desk.walkBar('down')).toBe(false)
  desk.walkBar('up')
  expect(desk.light).toEqual({ slot: 12 })
  expect(desk.walkBar('up')).toBe(false)
  desk.useAbility(desk.commander.kitOf('dagna').find((a) => a.action === 'action.fight-defensively')!, true)
  await settled()
  desk.enterBar({ slot: 12 })
  desk.walkBar('up')
  expect(desk.light).toEqual({ slot: STRIP })
  expect(desk.abilityAt(desk.light!)).toMatchObject({ on: true, locked: true })
  desk.press()
  await settled()
  expect([desk.onNow('dagna'), desk.light!.slot < STRIP]).toEqual([[], true])
})
test('a number opens a group, and the same one again does what lies in front', async () => {
  const { commander, desk } = await own()
  desk.pressKey(13)
  expect([desk.opened, commander.armed]).toEqual([13, null])
  desk.pressKey(13)
  expect([desk.opened, commander.armed]).toEqual([null, expect.objectContaining({ spell: 'action.bless' })])
  desk.unaim(true)
  desk.leaveBar()
  desk.pressKey(20)
  expect(desk.complaint).toMatch(/empty/)
  desk.pressKey(10)
  expect(desk.complaint).toMatch(/nothing for it/)
})
test('the last skill once more, without a way through the bar', async () => {
  const { commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  desk.again()
  // Nothing was done yet, so the bar opens.
  expect(desk.light).not.toBeNull()
  desk.press({ slot: 0 })
  commander.clickOn('orc')
  await settled()
  expect(commander.armed).toBeNull()
  desk.again()
  expect(desk.light === null || desk.complaint !== null).toBe(true)
  expect(desk.last).toMatchObject({ shortcut: { kind: 'attack' } })
})
test('held in a group: this one lies in front, and nothing is used', async () => {
  const { session, desk, kept } = await own()
  const was = session.snapshot.state
  expect(desk.prefer({ slot: 13, i: 1 })).toBe(true)
  expect(desk.cells('dagna')[13]!.front).toMatchObject({ shortcut: SHIELD })
  expect(session.snapshot.state).toBe(was)
  // Below as well, and it is kept.
  const disarm = within(desk, { kind: 'disarm' })
  desk.prefer(disarm)
  expect(desk.cells('dagna')[disarm.slot]!.front.shortcut).toEqual({ kind: 'disarm' })
  expect(kept.at(-1)!['dagna']!.fronts).toEqual({ [disarm.slot]: expect.stringContaining('disarm') })
  expect(desk.prefer({ slot: 12 })).toBe(false)
})
test('pages: a new one while changing, a look at another one, and those that are empty go', async () => {
  const { desk } = await own()
  desk.turnPage(1)
  expect(desk.pageOf('dagna')).toBe(0)
  desk.change()
  desk.turnPage(1)
  expect([desk.pages('dagna').length, desk.pageOf('dagna'), above(desk)]).toEqual([2, 1, EMPTY])
  desk.done()
  expect([desk.pages('dagna').length, desk.pageOf('dagna')]).toEqual([1, 0])
  desk.change()
  desk.turnPage(1)
  desk.put(12, BLESS)
  desk.done()
  expect([desk.pageOf('dagna'), above(desk)[0]]).toEqual([1, BLESS])
  desk.peek(1)
  expect(desk.pageOf('dagna')).toBe(0)
  desk.unpeek()
  expect(desk.pageOf('dagna')).toBe(1)
})
test('only one page comes up at a time', async () => {
  const { desk } = await own()
  desk.change()
  desk.markPage()
  desk.turnPage(1)
  desk.put(12, BLESS)
  desk.markPage()
  expect(desk.pages('dagna').map((p) => p.mark)).toEqual([undefined, 'fight'])
  desk.markPage()
  desk.markPage()
  expect(desk.pages('dagna').map((p) => p.mark)).toEqual([undefined, undefined])
})
test('something learned finds its group, and what was taken off does not come back', async () => {
  const { session, desk } = await own()
  session.bars = { dagna: { pages: [{ slots: [{ kind: 'group', of: [BLESS], last: 0, family: 'all' }, ...EMPTY.slice(1)] }], known: ['spell class.cleric action.bless'], fronts: {} } }
  const lies = above(desk).flatMap(everything).map((s) => (s.kind === 'spell' ? s.spell : s.kind))
  expect(lies).toEqual(expect.arrayContaining(['action.shield-of-faith', 'action.divine-favor']))
  const slot = desk.bar('dagna').findIndex((it) => everything(it).some((s) => s.kind === 'spell' && s.spell === 'action.divine-favor'))
  desk.change()
  desk.together({ slot })
  expect(above(desk).flatMap(everything)).not.toContainEqual(FAVOR)
  desk.done()
  expect(above(desk).flatMap(everything)).not.toContainEqual(FAVOR)
})
test('a bar saved before there were groups comes back with what now lies above', async () => {
  const { session } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const old = [{ kind: 'attack', hand: 'main-hand', thrown: false }, ...Array(17).fill(null), BLESS, { kind: 'charge' }]
  const read = readSave(JSON.stringify({ ...JSON.parse(session.save()), bars: { dagna: old } }), content)
  const pages = read.ok ? read.bars!['dagna']!.pages! : []
  expect(pages).toHaveLength(1)
  expect(pages[0]!.slots.filter(Boolean)).toEqual([BLESS])
})

test('a stance is switched on for this round, or locked, and pressed once more it is off', async () => {
  const { commander, desk } = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const at = { slot: 8 }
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
  desk.pressKey(8, true)
  await settled()
  expect(now()).toEqual([true, true, false])
  // What is no stance cannot be locked: a number that is held only uses it.
  expect(desk.canLock(desk.abilityAt({ slot: 0 }))).toBe(false)
  desk.pressKey(0, true)
  expect(commander.armed).toMatchObject({ kind: 'attack' })
})
test('casting defensively is a switch of whoever casts, each for themselves', async () => {
  const { commander, desk } = await own()
  desk.press({ slot: 9 })
  expect([commander.isCareful('dagna'), commander.defensive, desk.onNow('dagna').map((a) => a.name)]).toEqual([true, true, ['Cast Defensively']])
  expect(commander.isCareful('brana')).toBe(false)
  desk.press({ slot: 9 })
  expect(commander.defensive).toBe(false)
})

// ---- on the ground ----

const down = (id: string, all: Awaited<ReturnType<typeof table>>) => all.session.put(change(all.session.snapshot.state, content, (w) => { w.applyFeature(id, 'feature.prone', { source: id }) }).state)
const names = (desk: Desk) => desk.cells(desk.selected!).map((c) => c && (c.title ?? c.front.name))

test('on the ground one row of its own takes the place of both, with getting up first', async () => {
  const all = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const { desk, commander, session } = all
  const before = desk.bar('brana')
  down('brana', all)
  expect(names(desk).slice(0, 3)).toEqual(['Stand up', 'Crawl', 'Greatsword'])
  expect(desk.bar('brana').slice(12)).toEqual(EMPTY)
  // What needs feet is not offered.
  expect(desk.bar('brana').flatMap(everything).some((s) => s.kind === 'charge' || s.kind === 'withdraw')).toBe(false)
  // The others stand, and have what they always have.
  expect(desk.lies('pell')).toBe(false)
  const up = desk.abilityAt({ slot: 0 })!
  expect([up.cost, up.problem, commander.openingsOfUsing(up)]).toEqual(['move', null, ['orc']])
  desk.pressKey(0)
  await settled()
  while (session.snapshot.question) { await session.reply('no'); await settled() }
  expect(desk.lies('brana')).toBe(false)
  expect(desk.bar('brana')).toEqual(before)
  expect(session.snapshot.state.encounter!.turns['brana']).toMatchObject({ move: 0, standard: 1 })
})
test('nobody gets up unasked: a blow comes from the ground, and says so', async () => {
  const all = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const { desk, commander, session } = all
  commander.pointAt('orc')
  const standing = commander.hint()!.chance!
  down('brana', all)
  desk.pressKey(2)
  commander.pointAt('orc')
  // -4 on melee attacks, and each point is 5 %.
  expect(commander.hint()).toMatchObject({ chance: standing - 20, lines: expect.arrayContaining(['From the ground: −4 to hit']) })
  commander.clickOn('orc')
  await settled()
  expect(desk.lies('brana')).toBe(true)
  expect(session.snapshot.state.encounter!.turns['brana']).toMatchObject({ move: 1, standard: 0 })
})
test('the light begins at getting up, and goes over the places that are empty', async () => {
  const all = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const { desk } = all
  desk.enterBar({ slot: 15 })
  down('brana', all)
  expect(desk.light).toEqual({ slot: 0 })
  expect(desk.walkBar('up')).toBe(false)
  desk.walkBar('left')
  expect(desk.bar('brana')[desk.light!.slot]).not.toBeNull()
  expect(desk.light!.slot).toBeLessThan(9)
  desk.pressKey(11)
  expect(desk.complaint).toContain('Stand up first')
  desk.pressKey(14)
  expect(desk.complaint).toContain('Stand up first')
})
test('crawling is aimed at a square beside them', async () => {
  const all = await table(PARTY, ['brana', 'pell', 'orc', 'dagna'])
  const { desk, commander, session } = all
  down('brana', all)
  desk.pressKey(1)
  expect(commander.armed).toEqual({ kind: 'crawl' })
  const square = { point: { x: 2.5, y: 3.5 }, square: { x: 2, y: 3 }, actor: null, thing: null }
  commander.point(square)
  expect(commander.hint()).toMatchObject({ title: 'Crawl 5 feet', openings: ['orc'] })
  // The orc may strike, so the second press goes.
  commander.click(square)
  await new Promise((resolve) => setTimeout(resolve, 420))
  commander.click(square)
  await settled()
  while (session.snapshot.question) { await session.reply('no'); await settled() }
  expect(session.snapshot.state.encounter!.positions['brana']).toMatchObject({ x: 2, y: 3 })
  expect(desk.lies('brana')).toBe(true)
})
test('whoever casts finds their spells on the ground too, and the book keeps the usual rows', async () => {
  const all = await own()
  const { desk } = all
  const usual = desk.bar('dagna')
  down('dagna', all)
  const help = desk.cells('dagna')[5]!
  expect(help.title).toBe('Spells that help')
  expect(help.all.map((a) => a.name)).toEqual(expect.arrayContaining(['Bless', 'Shield of Faith']))
  expect(help.all.length).toBeLessThanOrEqual(12)
  desk.open('skills')
  expect(desk.bar('dagna')).toEqual(usual)
  desk.close()
  expect(desk.lies('dagna')).toBe(true)
})
test('what was chosen on the ground is remembered for the ground alone', async () => {
  const all = await own()
  const { desk } = all
  down('dagna', all)
  const i = desk.cells('dagna')[5]!.all.findIndex((a) => a.name === 'Bless')
  expect(desk.prefer({ slot: 5, i })).toBe(true)
  expect(desk.cells('dagna')[5]!.front.name).toBe('Bless')
  expect(Object.keys(all.session.bars['dagna']!.fronts)).toEqual(['ground 5'])
})
