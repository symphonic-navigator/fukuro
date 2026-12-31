import { change, currentActor, execute, type GameState } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { begin, fallen, handOver, needless, nextBar, offersOf, prepare, Rehearser, SceneSchema, seats, type Note, type Outlook } from '../src/index.ts'

const content = loadRules()
/** Four heroes in reach of an ogre, all of them acting together. */
function table(): GameState {
  const scene = SceneSchema.parse({
    name: 'T', size: [14, 10],
    creatures: [{ key: 'f', hero: hero('fighter', 3), at: [5, 4] }, { key: 'r', hero: hero('rogue', 3), at: [8, 6] }, { key: 'c', hero: hero('cleric', 3), at: [3, 3] }, { key: 'w', hero: hero('wizard', 3), at: [2, 6] }, { key: 'm', monster: 'creature.ogre', at: [6, 4] }].map((c) => ({ ...c, controller: 'player' })),
  })
  const begun = begin(scene, prepare(scene, content, { seed: 2 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  return change(begun.state, content, (w) => {
    const e = w.state.encounter!
    e.surprise = false
    e.acted = Object.keys(w.state.creatures)
    e.order.sort((a, b) => Number(a.creature === 'ogre') - Number(b.creature === 'ogre'))
    e.current = 0
  }).state
}
const start = table()
const ready = (() => { let s = start; while (currentActor(s.encounter!) === 'ogre') s = (execute(s, { type: 'end-turn', actor: 'ogre' }, content) as { state: GameState }).state; return s })()
const weaponOf = (who: string) => Object.values(ready.items).find((i) => i.where.at === 'worn' && i.where.creature === who && i.where.slot === 'main-hand')!.id
const strike = (actor: string, target = 'ogre') => ({ type: 'attack', actor, target, weapon: weaponOf(actor), thrown: false })
const notes = (...commands: object[]): Note[] => commands.map((command, id) => ({ id, command: command as Note['command'] }))
const trip = { type: 'trip', actor: 'brana', target: 'ogre' }
const rehearse = (...commands: object[]) => new Rehearser(content).rehearse(ready, notes(...commands))
const by = (list: Outlook[], id: number) => list.find((o) => o.note.id === id)!

test('they can all act together here', () => {
  for (const id of ['brana', 'pell', 'dagna', 'iselin']) expect(handOver(ready, id, content), id).not.toBeNull()
})
test('a trip helps whoever strikes afterwards, by the sides the rulebook says', () => {
  const { notes: found, beats, state } = rehearse(trip, strike('pell'))
  expect(found.map((o) => o.problem)).toEqual([null, null])
  // Melee attacks against someone prone have +4. Four sides of the die.
  expect(by(found, 1).links).toEqual([expect.objectContaining({ from: 0, sides: 4, opens: false, helps: true })])
  expect(found.map((o) => o.beat)).toEqual([0, 1])
  expect(beats).toBe(2)
  expect(Object.values(state.instances).some((i) => i.feature === 'feature.prone')).toBe(true)
})
test('deeds that have nothing to do with each other fall on the same beat', () => {
  const { notes: found } = rehearse(strike('brana'), { type: 'total-defense', actor: 'dagna' }, { type: 'total-defense', actor: 'iselin' })
  expect(found.map((o) => [o.problem, o.beat, o.links.length])).toEqual([[null, 0, 0], [null, 0, 0], [null, 0, 0]])
})
test('what comes too early says so, and moving it later makes the connection', () => {
  const early = new Rehearser(content).rehearse(ready, notes(strike('pell'), trip))
  expect(by(early.notes, 0).links).toEqual([])
  const [first, second] = notes(strike('pell'), trip)
  const late = new Rehearser(content).rehearse(ready, [second!, first!])
  expect(by(late.notes, 0).good).toBe(by(early.notes, 0).good + 4)
})
test('a deed that cannot be done keeps its reason, and the rest goes on', () => {
  // One standard action each.
  const { notes: found } = rehearse(strike('brana'), strike('brana'), strike('pell'))
  expect(found.filter((o) => o.problem !== null).map((o) => o.note.id)).toEqual([1])
  expect(by(found, 2).problem).toBeNull()
})
test('looking ahead changes nothing and tells nothing about the real dice', () => {
  const before = JSON.stringify(ready)
  const { state } = rehearse(trip, strike('pell'))
  expect(JSON.stringify(ready)).toBe(before)
  expect(state.dice).toEqual(ready.dice)
  const other = { ...ready, dice: { kind: 'seeded' as const, s: [9, 8, 7, 6] } }
  const again = new Rehearser(content).rehearse(other, notes(trip, strike('pell')))
  expect(again.notes).toEqual(rehearse(trip, strike('pell')).notes)
})
test('eight deeds are looked through in a blink', () => {
  const list = [trip, strike('pell'), strike('dagna'), { type: 'total-defense', actor: 'iselin' }]
  const begun = performance.now()
  rehearse(...list, ...list)
  expect(performance.now() - begun).toBeLessThan(1500)
})

/** Two before the ogres, two ogres, one after them, and it is the turn of the last one. */
const late = (() => {
  const scene = SceneSchema.parse({
    name: 'L', size: [14, 10],
    creatures: [{ key: 'f', hero: hero('fighter', 3), at: [5, 4] }, { key: 'r', hero: hero('rogue', 3), at: [8, 6] }, { key: 'c', hero: hero('cleric', 3), at: [5, 5] }, { key: 'm', monster: 'creature.ogre', at: [6, 4] }, { key: 'n', monster: 'creature.goblin', at: [12, 8] }].map((c) => ({ ...c, controller: c.key === 'm' || c.key === 'n' ? 'ai' : 'player' })),
  })
  const begun = begin(scene, prepare(scene, content, { seed: 2 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const places = ['brana', 'pell', 'ogre', 'goblin', 'dagna']
  let s = change(begun.state, content, (w) => {
    const e = w.state.encounter!
    e.surprise = false
    e.acted = Object.keys(w.state.creatures)
    e.order.sort((a, b) => places.indexOf(a.creature) - places.indexOf(b.creature))
    e.order.forEach((o, i) => { o.initiative = 20 - i })
    e.current = 0
  }).state
  while (currentActor(s.encounter!) !== 'dagna') s = (execute(s, { type: 'end-turn', actor: currentActor(s.encounter!)! }, content) as { state: GameState }).state
  return s
})()
const blow = (actor: string) => ({ type: 'attack', actor, target: 'ogre', weapon: Object.values(late.items).find((i) => i.where.at === 'worn' && i.where.creature === actor && i.where.slot === 'main-hand')!.id, thrown: false })
const inBar = (bar: number, id: number, command: object): Note => ({ id, bar, command: command as Note['command'] })

test('whoever follows without an enemy in between can be written in, beyond the end of the round', () => {
  expect(seats(late, content)).toEqual([{ who: 'dagna', bar: 0 }])
  const next = nextBar(late, content)
  expect(next.who).toBeNull()
  expect(seats(next.state!, content, 1)).toEqual([{ who: 'brana', bar: 1 }, { who: 'pell', bar: 1 }])
  expect(next.state!.encounter!.round).toBe(late.encounter!.round + 1)
  // After them it is the turn of the ogre, and it says so.
  expect(nextBar(next.state!, content)).toMatchObject({ state: null, who: 'ogre' })
})
test('a trip at the end of the round helps the first one of the next', () => {
  const found = new Rehearser(content).rehearse(late, [inBar(0, 0, { type: 'trip', actor: 'dagna', target: 'ogre' }), inBar(1, 1, blow('brana'))])
  expect(found.notes.map((o) => [o.problem, o.beat])).toEqual([[null, 0], [null, 1]])
  expect(found.notes[1]!.links).toEqual([expect.objectContaining({ from: 0, sides: 4, helps: true })])
  expect(found.state.encounter!.round).toBe(late.encounter!.round + 1)
})
test('the new round comes after everything of the old one, whatever was written first', () => {
  const found = new Rehearser(content).rehearse(late, [inBar(1, 1, blow('brana')), inBar(0, 0, { type: 'total-defense', actor: 'dagna' })])
  expect(found.notes.map((o) => [o.note.id, o.beat, o.problem])).toEqual([[0, 0, null], [1, 1, null]])
})
test('the new round brings new actions and ends what lasts until then', () => {
  const guard = { type: 'total-defense', actor: 'dagna' }
  const twice = new Rehearser(content).rehearse(late, [inBar(0, 0, guard), inBar(0, 1, guard)])
  expect(twice.notes[1]!.problem).not.toBeNull()
  // Brana has struck in this round already. Her next turn has a standard action again.
  expect(late.encounter!.turns['brana']).toBeDefined()
  const { state } = nextBar(late, content)
  expect(state!.encounter!.turns['brana']).toMatchObject({ standard: 1, move: 1 })
})
test('nobody is written in where an enemy acts first', () => {
  const found = new Rehearser(content).rehearse(late, [inBar(1, 0, blow('brana')), inBar(2, 1, blow('dagna'))])
  expect(found.notes.map((o) => o.problem)).toEqual([null, 'Ogre acts first'])
})
test('help finds its place in front of the one it helps', () => {
  const r = new Rehearser(content)
  const [strikeOf, tripOf] = notes(strike('pell'), trip)
  const put = r.place(ready, [strikeOf!], tripOf!)
  expect(put.notes.map((n) => n.id)).toEqual([1, 0])
  expect(put.before).toBe(0)
  // What helps nobody stays where it was written.
  const other = notes(strike('pell'), { type: 'total-defense', actor: 'iselin' })
  expect(r.place(ready, [other[0]!], other[1]!)).toMatchObject({ before: null })
})
test('the others say what they could do for a deed, the best first', () => {
  const offers = [trip, { type: 'total-defense', actor: 'iselin' }].map((command) => command as Note['command'])
  const found = new Rehearser(content).helpers(ready, notes(strike('pell')), 0, offers)
  expect(found).toEqual([expect.objectContaining({ command: trip, sides: 4, opens: false, at: 0 })])
  expect(found[0]!.good).toBeGreaterThan(0)
})

test('the game finds by itself what the others could do: what trips, hinders or stands behind', () => {
  const goal = strike('pell') as Note['command']
  const offers = ['brana', 'dagna', 'iselin'].flatMap((id) => offersOf(handOver(ready, id, content)!, content, id, goal))
  expect(offers).toContainEqual(trip)
  expect(offers.some((c) => c.type === 'cast')).toBe(true)
  const found = new Rehearser(content).helpers(ready, notes(goal), 0, offers)
  expect(found.map((f) => f.command)).toContainEqual(trip)
  expect(found.every((f) => f.opens || f.sides > 0 || f.harm > 0)).toBe(true)
})
test('nobody needs a deed against an enemy who has fallen, except those that are meant for them', () => {
  const list = [strike('brana'), { type: 'trip', actor: 'pell', target: 'ogre' }, { type: 'total-defense', actor: 'dagna' }, strike('iselin', 'brana')].map((command, id) => ({ note: { id, command: command as Note['command'] }, links: [] }))
  const nobody = new Set<string>()
  expect(needless(list, ready, content, nobody)).toEqual(new Set())
  // At -1 hit points the ogre is dying, and Brana as well. An ogre has more than one point of Constitution, so neither is dead.
  const after = change(ready, content, (w) => { for (const id of ['ogre', 'brana']) { w.state.creatures[id]!.damage = w.stat(id, 'hp').total + 1; w.checkDown(id, 'pell', null) } }).state
  expect(after.creatures['ogre']!.dead).toBe(false)
  expect(fallen(after, content)).toEqual(new Set(['ogre', 'brana']))
  expect(needless(list, after, content, nobody)).toEqual(new Set([0, 1]))
  // Whoever strikes at somebody who lay there before means it.
  expect(needless(list, after, content, fallen(after, content))).toEqual(new Set())
})
test('what needs no die is sure, until spell resistance has a say', () => {
  const missile = { type: 'cast', actor: 'iselin', book: 'class.wizard', spell: 'action.magic-missile', level: 1, targets: ['ogre'] }
  const outlook = (state: GameState) => new Rehearser(content).rehearse(state, notes(missile)).notes[0]!
  expect(outlook(ready)).toMatchObject({ problem: null, die: null, sure: true })
  const guarded = change(ready, content, (w) => { w.applyFeature('ogre', 'feature.spell-resistance-15', { source: 'ogre' }) }).state
  expect(outlook(guarded)).toMatchObject({ problem: null, die: null, sure: false })
  expect(by(rehearse(strike('brana')).notes, 0).sure).toBe(false)
})
test('whoever has ended their turn and could go on can still be written in, and the bar line still holds', () => {
  let s = change(late, content, (w) => { w.state.encounter!.goOn = true; w.state.encounter!.order = ['ogre', 'goblin', 'dagna', 'brana', 'pell'].map((creature, i) => ({ creature, initiative: 20 - i })); w.state.encounter!.current = 2 }).state
  // Dagna is done, Brana acts. The ogre comes first in the next round.
  s = (execute(s, { type: 'end-turn', actor: 'dagna' }, content) as { state: GameState }).state
  expect(seats(s, content).map((it) => it.who)).toEqual(['dagna', 'brana', 'pell'])
  expect(nextBar(s, content)).toMatchObject({ state: null, who: 'ogre' })
})
