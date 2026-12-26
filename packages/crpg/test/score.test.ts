import { change, currentActor, execute, type GameState } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { begin, handOver, prepare, Rehearser, SceneSchema, type Note, type Outlook } from '../src/index.ts'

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
