import { change, currentActor, execute, look, together, type AnyCommand, type GameState } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { apart, begin, gather, gathering, prepare, SceneSchema, type Gathering } from '../src/index.ts'

const content = loadRules()
/** The order of turns as it is written here. Whoever is first has the turn. */
function table(...order: string[]): GameState {
  const cast = [{ key: 'f', hero: hero('fighter', 3), at: [5, 4] }, { key: 'r', hero: hero('rogue', 3), at: [8, 6] }, { key: 'c', hero: hero('cleric', 3), at: [3, 3] }]
  const foes = [{ key: 'm', monster: 'creature.ogre', at: [10, 1], controller: 'ai' }, { key: 'n', monster: 'creature.orc', at: [10, 8], controller: 'ai' }]
  const scene = SceneSchema.parse({ name: 'T', size: [14, 10], creatures: [...cast.map((c) => ({ ...c, controller: 'player' })), ...foes] })
  const begun = begin(scene, prepare(scene, content, { seed: 2 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  let { state } = change(begun.state, content, (w) => {
    const e = w.state.encounter!
    e.surprise = false
    e.acted = Object.keys(w.state.creatures)
    e.order = [order.at(-1)!, ...order.slice(0, -1)].map((creature, i) => ({ ...e.order.find((o) => o.creature === creature)!, initiative: 30 - i }))
    e.current = 0
    e.waiting = []
  })
  // The last one ends their turn, and the round begins anew with the first.
  state = change(state, content, (w) => { const e = w.state.encounter!; e.order.push(e.order.shift()!); e.order.forEach((o, i) => { o.initiative = 30 - i }); e.current = e.order.length - 1 }).state
  return end(state)
}
const run = (state: GameState, command: AnyCommand): GameState => { const r = execute(state, command, content); if (r.status !== 'done') throw new Error(JSON.stringify(r)); return r.state }
const actor = (s: GameState) => currentActor(s.encounter!)!
const end = (s: GameState) => run(s, { type: 'end-turn', actor: actor(s) })
const isOurs = (id: string) => ['brana', 'pell', 'dagna'].includes(id)
/** Plays the plan: heroes do what it says, enemies end their turn. */
function follow(state: GameState, plan: Gathering): { state: GameState; end: 'together' | 'over' | null } {
  for (let i = 0; i < 20; i++) {
    if (!isOurs(actor(state))) { state = end(state); continue }
    const next = gather(state, content, plan)
    if (next === null || typeof next === 'string') return { state, end: next }
    state = run(state, next)
  }
  throw new Error('goes on for ever')
}
const group = (s: GameState) => look(s, content, (w) => together(w)).sort()

test('between two enemies: both wait for the last one, and act together from then on', () => {
  const start = table('brana', 'ogre', 'pell', 'orc', 'dagna')
  expect(actor(start)).toBe('brana')
  const plan = gathering(start, content)!
  expect(plan).toEqual({ at: 'dagna', waits: ['brana', 'pell'], first: ['ogre', 'orc'], late: [] })
  const { state, end: how } = follow(start, plan)
  expect(how).toBe('together')
  expect(state.encounter!.round).toBe(start.encounter!.round)
  expect(group(state)).toEqual(['brana', 'dagna', 'pell'])
  // Whoever acts later gives nothing away: a whole turn is left.
  let last = state
  for (const id of ['pell', 'brana']) {
    last = run(last, { type: 'switch', actor: actor(last), to: id })
    expect(last.encounter!.turns[id]).toMatchObject({ standard: 1, move: 1, swift: 1 })
  }
  // In the next round the enemies come first, and the three are still together.
  for (const _ of ['dagna', 'brana', 'pell', 'ogre', 'orc']) last = end(last)
  expect(group(last)).toEqual(['brana', 'dagna', 'pell'])
  expect(gathering(last, content)).toBeNull()
})
test('whoever has acted cannot wait any more, and is named', () => {
  const start = table('brana', 'ogre', 'pell', 'orc', 'dagna')
  const later = end(end(start))
  expect(actor(later)).toBe('pell')
  expect(gathering(later, content)).toEqual({ at: 'dagna', waits: ['pell'], first: ['orc'], late: ['brana'] })
  const spent = run(start, { type: 'total-defense', actor: 'brana' })
  expect(gathering(spent, content)).toEqual({ at: 'dagna', waits: ['pell'], first: ['ogre', 'orc'], late: ['brana'] })
  // Their turn goes on, and nobody ends it for them.
  expect(gather(spent, content, { at: 'dagna', waits: ['pell'] })).toBeNull()
})
test('those right in front of the last one need not wait', () => {
  const start = table('brana', 'ogre', 'pell', 'dagna', 'orc')
  const plan = gathering(start, content)!
  expect(plan).toEqual({ at: 'dagna', waits: ['brana'], first: ['ogre'], late: [] })
  const { state } = follow(start, plan)
  expect(actor(state)).toBe('pell')
  expect(group(state)).toEqual(['brana', 'dagna', 'pell'])
})
test('nothing to gather: nobody in between, or nobody comes later', () => {
  expect(gathering(table('brana', 'pell', 'dagna', 'ogre', 'orc'), content)).toBeNull()
  expect(gathering(end(table('brana', 'ogre', 'orc', 'pell', 'dagna')), content)).toBeNull()
})
test('if the last one falls meanwhile, nobody waits for them any longer', () => {
  const start = table('brana', 'ogre', 'pell', 'orc', 'dagna')
  const plan = gathering(start, content)!
  let state = end(run(start, gather(start, content, plan) as AnyCommand))
  expect(actor(state)).toBe('pell')
  state = change(state, content, (w) => { w.applyFeature('dagna', 'feature.paralyzed', { source: 'orc', duration: { rounds: 5 } }) }).state
  expect(gather(state, content, plan)).toBe('over')
})

test('if nobody can gather, it says why', () => {
  // The enemies come first, so all three act together, also after the first of them is done.
  const block = table('brana', 'pell', 'dagna', 'ogre', 'orc')
  expect(apart(block, content)).toEqual({ is: 'together' })
  expect(apart(end(block), content)).toEqual({ is: 'together' })
  // Somebody has acted before an enemy, and nobody of ours comes later: only the next round can bring them together.
  const last = end(end(table('brana', 'ogre', 'pell', 'orc')))
  expect(actor(last)).toBe('pell')
  expect(apart(last, content)).toEqual({ is: 'last', at: 'pell' })
  // Whoever could wait has acted already.
  const spent = run(table('brana', 'ogre', 'pell', 'orc'), { type: 'total-defense', actor: 'brana' })
  expect(apart(spent, content)).toEqual({ is: 'begun', who: ['brana'] })
  // It is possible, so there is nothing to explain.
  expect(apart(table('brana', 'ogre', 'pell', 'orc'), content)).toBeNull()
})
test('a hero alone has nobody to gather', () => {
  const { state } = change(table('brana', 'ogre', 'pell', 'orc'), content, (w) => { for (const id of ['pell', 'dagna']) w.applyFeature(id, 'feature.paralyzed', { source: 'orc', duration: { rounds: 5 } }) })
  expect(apart(state, content)).toEqual({ is: 'alone' })
})
test('an ended turn that has done something cannot be put off, one that has not still can', () => {
  const start = change(table('brana', 'pell', 'ogre', 'dagna', 'orc'), content, (w) => { w.state.encounter!.goOn = true }).state
  const idle = end(start)
  expect(group(idle)).toEqual(['brana', 'pell'])
  expect(gather(run(idle, { type: 'switch', actor: 'pell', to: 'brana' }), content, { at: 'dagna', waits: ['brana'] })).toEqual({ type: 'delay', actor: 'brana', after: 'dagna' })
  const spent = end(run(start, { type: 'total-defense', actor: 'brana' }))
  expect(gather(spent, content, { at: 'dagna', waits: ['brana'] })).toBeNull()
})
