// What is always on the screen in a fight: the party, the order of turns and the action bar. They know no more than a page of a game.
import { begin, prepare, SceneSchema, type SceneCreature } from '@fukuro/crpg'
import type { Hero } from '@fukuro/game'
import { change, currentActor } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test, vi } from 'vitest'
import { Combat } from '../src/game/combat.ts'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { Session } from '../src/game/session.ts'
import { bannerOf, barOf, bearingOn, facesOf, inTheWay, logOf, minimapOf, momentOf, newsOf, questOf, turnsOf } from '../src/gui/screen.ts'
import { scoreOf } from '../src/gui/score.ts'
import type { Studio } from '../src/studio.ts'

const content = loadRules()
const quiet = { setActors() {}, async play() {}, skip() {} }
/** Everybody is played by hand, and Brana has the turn. */
async function fight() {
  const them = [{ hero: hero('fighter', 3), at: [3, 3] }, { hero: hero('cleric', 3), at: [6, 6] }, { monster: 'creature.orc', at: [4, 3], controller: 'ai' }] as Omit<SceneCreature, 'key'>[]
  const scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: them.map((c, i) => ({ controller: 'player', ...c, key: `k${i}` })) })
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const { state } = change(begun.state, content, (w) => { w.state.encounter!.acted = Object.keys(w.state.creatures) })
  const session = new Session(content, quiet, { scene, ids: prepared.ids, state })
  await session.start()
  while (currentActor(session.snapshot.state.encounter!) !== 'brana') await session.order({ type: 'end-turn', actor: currentActor(session.snapshot.state.encounter!)! })
  const commander = new Commander(session)
  const desk = new Desk(commander)
  desk.select('brana')
  const seen: string[] = []
  const studio = { recap: { fight: null, open: false, dark: false, holds: false, offered: false, now: null }, desk, session, commander, tale: null, backstage: { combat: new Combat([], { run: () => undefined } as never) }, overture: { now: null }, shownWhy: null, inspect: (id: string) => seen.push(`inspect ${id}`), stage: { focus: (id: string) => seen.push(`focus ${id}`) }, lookClosely: (id: string) => seen.push(`look ${id}`) } as unknown as Studio
  const one = (id: string) => ({ id, name: session.snapshot.shown.creatures[id]!.name, hp: 1, maxHp: 1, health: 1, effects: [], dead: false }) as unknown as Hero
  return { studio, session, desk, commander, seen, one, faces: () => facesOf(studio, desk.party.map(one)), turns: () => turnsOf(studio), bar: () => barOf(studio, one(desk.selected!)) }
}
const plain = (data: unknown) => expect(JSON.parse(JSON.stringify(data))).toEqual(data)

test('all of it is plain data', async () => {
  const { faces, turns, bar, studio } = await fight()
  for (const { data } of [faces(), turns(), bar(), questOf(studio)]) plain(data)
  expect(questOf(studio).data).toEqual({ quest: null, followed: false })
})
test('the faces say what is left of a turn, and a press selects, or aims at them', async () => {
  const { faces, desk, commander } = await fight()
  const [brana, dagna] = faces().data.people
  expect(faces().data.fight).toBe(true)
  expect(brana).toMatchObject({ id: 'brana', selected: true, leads: false, left: [{ cost: 'standard', spent: false }, { cost: 'move', spent: false }, { cost: 'swift', spent: false }] })
  expect(dagna).toMatchObject({ selected: false, left: null, plight: null })
  faces().orders.press(dagna!.id)
  expect(desk.selected).toBe(dagna!.id)
  faces().orders.press('orc')
  expect(desk.selected).toBe(dagna!.id)
  expect(commander.actor).toBe('brana')
})
test('somebody who has ended their turn says so, and what is left of it; a press leads back', async () => {
  const { faces, turns, desk, session, commander } = await fight()
  session.put({ ...session.real.state, encounter: { ...session.real.state.encounter!, goOn: true, order: ['brana', 'dagna', 'orc'].map((creature, i) => ({ creature, initiative: 20 - i })), current: 0 } })
  await session.order({ type: 'total-defense', actor: 'brana' })
  await session.order({ type: 'end-turn', actor: 'brana' })
  desk.follow()
  expect(commander.actor).toBe('dagna')
  const of = (id: string) => faces().data.people.find((p) => p.id === id)!
  expect(of('brana')).toMatchObject({ ended: true, ready: true, left: [{ cost: 'standard', spent: true }, { cost: 'move', spent: false }, { cost: 'swift', spent: false }], note: 'Has ended the turn, and can still go on with it' })
  expect(of('dagna')).toMatchObject({ ended: false })
  expect(turns().data.blocks.find((b) => b.length === 2)!.map((p) => [p.id, p.ended])).toEqual([['brana', true], ['dagna', false]])
  desk.next(1)
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(commander.actor).toBe('brana')
  expect(of('brana')).toMatchObject({ ended: false })
})
test('the order of turns: everybody once, a press on an enemy shows who they are', async () => {
  const { turns, seen } = await fight()
  const { blocks } = turns().data
  expect(blocks.flat().map((it) => it.id).sort()).toEqual(['brana', 'dagna', 'orc'])
  expect(blocks.flat().filter((it) => it.current).map((it) => it.id)).toEqual(['brana'])
  expect(blocks.flat().find((it) => it.id === 'orc')).toMatchObject({ mine: false, up: true, health: 1 })
  turns().orders.press('orc')
  turns().orders.look('orc')
  expect(seen).toEqual(['inspect orc', 'focus orc', 'look orc'])
})
test('why there is a fight makes room for chances and names, as soon as somebody chooses a skill', async () => {
  const { studio, turns, bar, desk } = await fight()
  Object.assign(studio, { shownWhy: { title: 'Brana strikes first', line: 'Nobody has seen her.' } })
  expect(turns().data.why).toMatchObject({ title: 'Brana strikes first' })
  const { id } = bar().data.places.find((it) => it?.group === null)!
  bar().orders.press(id)
  expect(turns().data.why).toBeNull()
  bar().orders.cancel()
  desk.dim()
  expect(turns().data.why).not.toBeNull()
  desk.lookAt({ slot: 0 })
  expect(turns().data.why).toBeNull()
})
test('the bar has twelve places; a press arms, and says what is being aimed', async () => {
  const { bar, commander, turns } = await fight()
  expect(bar().data).toMatchObject({ mine: true, fight: true, aiming: null, turn: null, computer: false })
  expect(bar().data.places).toHaveLength(12)
  const sword = bar().data.places.find((it) => it?.group === null && commander.kitOf('brana').find((a) => a.name === it.name)?.shortcut.kind === 'attack')!
  bar().orders.press(sword.id)
  expect(bar().data.places.find((it) => it?.id === sword.id)!.aimed).toBe(true)
  expect(bar().data.aiming).toEqual({ words: sword.name, ready: false })
  bar().orders.cancel()
  expect(bar().data.aiming).toBeNull()
})
test('a group opens, and what lies in it has places of its own', async () => {
  const { bar } = await fight()
  const group = bar().data.places.find((it) => it?.group)!
  bar().orders.press(group.id)
  const open = bar().data.places.find((it) => it?.id === group.id)!
  expect(open.open).toBe(true)
  expect(open.group!.map((it) => it.id)).toEqual(open.group!.map((_, i) => `${group.id}:${i}`))
})
test('whoever does not act sees who does', async () => {
  const { bar, desk } = await fight()
  desk.select('dagna')
  expect(bar().data).toMatchObject({ mine: false, actions: null, turn: 'Brana acts' })
})
test('the log is plain data, each line stays the same thing, and everybody has their own number', async () => {
  const { studio, session } = await fight()
  const { state } = session.snapshot
  session.record([{ seq: 0, type: 'round', round: 2, surprise: false }, { seq: 1, type: 'dropped', who: 'orc', by: 'brana' }], state)
  const first = logOf(studio).data.lines
  plain(first)
  expect(first).toMatchObject([{ kind: 'round', text: 'Round 2' }, { tone: 'good', text: 'Orc goes down.' }])
  session.write({ tone: 'plain', text: 'A bell rings.', details: [] })
  const lines = logOf(studio).data.lines
  expect(lines[0]).toBe(first[0])
  expect(lines.at(-1)).toMatchObject({ text: 'A bell rings.' })
  expect(new Set(lines.map((it) => it.id)).size).toBe(lines.length)
})
test('what happens is told and stays in the log, a refusal is only told', async () => {
  const { studio, session, desk } = await fight()
  session.announce('item', 'Received', 'Cellar key')
  desk.complain('Not possible: too far away.')
  const { data, orders } = newsOf(studio)
  plain(data)
  plain(momentOf(studio).data)
  const words = () => momentOf(studio).data.moments.map((it) => [it.kind, it.text])
  expect(data.messages).toMatchObject([{ kind: 'item', title: 'Received', text: 'Cellar key', going: false }])
  expect(words()).toEqual([['bad', 'Not possible: too far away.']])
  expect(logOf(studio).data.lines).toMatchObject([{ kind: 'message', text: 'Received: Cellar key' }])
  // While a page of the book lies over everything, what has happened waits. A refusal belongs to the page.
  desk.open('hero')
  expect(newsOf(studio).data.messages).toEqual([])
  expect(words()).toHaveLength(1)
  desk.close()
  orders.dismiss(data.messages[0]!.id)
  expect(newsOf(studio).data.messages[0]!.going).toBe(true)
})
test('what a fight has brought waits until the words at its end are gone', async () => {
  const { studio, session } = await fight()
  const { combat } = studio.backstage
  session.announce('item', 'Left behind', 'Rope')
  const seen = () => newsOf(studio).data.messages.map((it) => it.text)
  const { id } = combat.pop('won', 'Victory')
  expect(seen()).toEqual([])
  combat.clear(id)
  expect(seen()).toEqual(['Rope'])
})
test('what somebody notices stands in the picture with its text, says whether it is a trap, and can be put away', async () => {
  const { studio, session, desk } = await fight()
  Object.assign(studio, { tray: { lanes: [] } })
  const state = structuredClone(session.snapshot.state)
  const secret = { name: 'Fresh earth', text: 'Somebody has buried something here.', at: { x: 4, y: 4, layer: 0 } }
  Object.assign(state.secrets, { earth: secret })
  const check = { skill: 'perception', natural: 15, bonus: 3, total: 18, dc: 8, parts: [] }
  const found = (who: string, by: typeof check | null) => session.record([{ seq: 0, type: 'found', who, secret: 'earth', name: secret.name, at: secret.at, check: by }], state)
  const seen = () => momentOf(studio).data.moments.map(({ kind, title, text, sub, going }) => [kind, title, text, sub, going])
  // What an enemy notices is not told.
  found('orc', check)
  expect(seen()).toEqual([])
  found('brana', check)
  expect(seen()).toEqual([['found', 'Brana notices', 'Fresh earth', 'Somebody has buried something here.', false]])
  expect(newsOf(studio).data.messages).toEqual([])
  // Nobody sees it while a page lies over the world.
  desk.open('hero')
  expect([seen(), inTheWay(studio)]).toEqual([[], null])
  desk.close()
  inTheWay(studio)!()
  expect(seen()[0]!.at(-1)).toBe(true)
  expect(inTheWay(studio)).toBeNull()
})
test('the words at the end of a fight can be put away, those at a beginning that stays cannot', async () => {
  const { studio } = await fight()
  const { combat } = studio.backstage
  let drawn = 0
  Object.assign(studio, { tray: { lanes: [] }, refreshPicture: () => { drawn++ } })
  bannerOf(studio).orders.dismiss(combat.pop('won', 'Victory').id)
  expect([combat.banner, drawn]).toEqual([null, 1])
  combat.pop('won', 'Victory')
  inTheWay(studio)!()
  expect(combat.banner).toBeNull()
  const { id } = combat.pop('begin', 'Combat', '', 2, { stays: true })
  bannerOf(studio).orders.dismiss(id)
  expect([combat.banner?.id, inTheWay(studio)]).toEqual([id, null])
})
test('in a small window, what has happened comes one after the other, and not while dice lie there', async () => {
  const { studio, session } = await fight()
  vi.stubGlobal('document', { documentElement: { dataset: { room: 'snug' } } })
  Object.assign(studio, { tray: { lanes: [] } })
  session.announce('item', 'Received', 'Cellar key')
  session.announce('experience', 'Experience', '+20')
  const seen = () => newsOf(studio).data.messages.map((it) => it.text)
  expect(seen()).toEqual(['Cellar key'])
  session.messages.forget(session.messages.all[0]!.id)
  expect(seen()).toEqual(['+20'])
  Object.assign(studio, { tray: { lanes: [[{}]] } })
  expect(seen()).toEqual([])
  vi.unstubAllGlobals()
})
test('on the score a deed that always works says so, and one that armor or a die can stop does not', async () => {
  const { studio, session, commander } = await fight()
  session.score.begin()
  commander.clickOn('orc')
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(scoreOf(studio).data.notes[0]).toMatchObject({ die: 'own', sure: false })
})
test('the score is plain data: cards, ropes in percent, and orders by the number of the note', async () => {
  const { studio, session, commander, desk } = await fight()
  const { score } = session
  score.begin()
  const page = () => scoreOf(studio)
  expect(page().data).toMatchObject({ notes: [], ropes: [], lines: [], chance: null, playing: false, onBreak: 'ask', endTurns: false, broken: null })
  // Either somebody can gather, or it says why not.
  expect(page().data.gather === null).toBe(page().data.apart !== null)
  commander.clickOn('orc')
  await new Promise((resolve) => setTimeout(resolve, 20))
  const [strike] = page().data.notes
  expect(strike).toMatchObject({ who: 'brana', title: 'Greatsword', target: 'Orc', beat: 0, die: 'own', fate: 'open', problem: null })
  // Every good side of the die is five percent, and with one die that is all of it.
  expect(page().data).toMatchObject({ fresh: strike!.id, picked: null, chance: strike!.good * 5 })
  plain(page().data)
  page().orders.pick(strike!.id)
  expect(page().data).toMatchObject({ fresh: null, picked: strike!.id })
  page().orders.ask(strike!.id)
  for (const it of page().data.offers ?? []) expect(it.worth).toMatch(/^(\+\d+%?|possible)$/)
  page().orders.remove(strike!.id)
  expect(page().data.notes).toEqual([])
  page().orders.close()
  expect(score.open).toBe(false)
  expect(desk.party).toContain('brana')
})

test('the small map: up is north, or away from the camera, and the way to the quest turns with it', () => {
  const set: unknown[] = []
  // They look east, and the quest goes on in the north.
  const tale = { scene: { name: 'T' }, leader: 'brana', standing: () => ({ x: 0, y: 0, height: 0, facing: 90 }), pointer: { left: 20, toward: [0, -1] } }
  const open = (minimap: string, rotation: number, more = {}) => minimapOf({ settings: { minimap }, stage: { camera: { shown: () => ({ rotation }) } }, tale: { ...tale, ...more }, set: (it: unknown) => set.push(it) } as unknown as Studio)
  const quarter = Math.PI / 2
  const north = open('north', 90)
  plain(north.data)
  expect(north.data).toEqual({ name: 'T', turns: false })
  const near = ({ turn, facing, way }: ReturnType<typeof north.orders.bearings>) => [turn, facing, way].map((it) => (it === null ? null : Math.round((Math.atan2(Math.sin(it), Math.cos(it)) / quarter) * 100) / 100 + 0))
  expect(near(north.orders.bearings())).toEqual([0, 1, 0])
  // The camera stands in the east and looks west: north is on the right, and who looks east looks down.
  expect(near(open('view', 90).orders.bearings()).map((it) => Math.abs(it!))).toEqual([1, 2, 1])
  expect(near(open('view', 90).orders.bearings())[2]).toBe(1)
  // Nobody knows the way, or they are there.
  expect(open('view', 0, { pointer: null }).orders.bearings().way).toBeNull()
  expect(open('view', 0, { pointer: { left: 3, toward: [0, -1] } }).orders.bearings().way).toBeNull()
  north.orders.turn()
  open('view', 0).orders.turn()
  expect(set).toEqual([{ minimap: 'view' }, { minimap: 'north' }])
  expect(bearingOn(1, 0, 0)).toBeCloseTo(quarter)
})
