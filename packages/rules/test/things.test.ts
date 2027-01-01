// Things in a fight that can be used and broken, areas that hurt them, and work that takes rounds.
import { describe, expect, it } from 'vitest'
import { actionsOf, addItem, checkContent, CORE, FixtureSchema, optionsFor, pendingWork, type Fixture } from '../src/index.ts'
import { contentOf, openField, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const more = [
  { id: 'action.bang', name: 'Bang', target: { kind: 'burst', range: 0, size: 10 }, save: { type: 'ref', dc: 15, effect: 'half' }, damage: [{ dice: '1d6', times: 3, type: 'fire' }] },
  { id: 'action.stone', name: 'Stone', cost: '1-round', target: { kind: 'burst', range: 200, size: 5 }, damage: [{ dice: '1d6', times: 4, type: 'bludgeoning' }] },
  { id: 'action.rite', name: 'Rite', cost: '1-round', rounds: 3, target: { kind: 'self' }, apply: [{ feature: 'feature.tough', duration: 'permanent' }] },
  { id: 'feature.priest', name: 'Priest', kind: 'monster-ability', actions: ['action.rite'] },
  { id: 'feature.belt', name: 'Belt', kind: 'item-property', when: { 'at-least': ['level', 2] }, actions: ['action.rite'] },
  { id: 'feature.paws', name: 'Paws', kind: 'racial-trait', rules: [{ rule: 'uses-things', set: false }] },
]
const content = contentOf(pack('test', [...definitions, ...more], handlers))
const thing = (data: object): Fixture => FixtureSchema.parse(data)
/** By the rulebook: an unattended thing of medium size has 10, -5 for its Dexterity of 0 and -2 more. Wood has hardness 5. */
const barrel = (at: string, extra: object = {}) => thing({ name: 'Barrel', squares: [at], breaks: { ac: 3, hp: 5, hardness: 5, action: 'action.bang' }, ...extra })
const lever = (extra: object = {}) => thing({ name: 'Lever', squares: ['5,5'], state: 'up', use: { cost: 'move', next: { up: 'down', down: 'up' }, ...extra } })

function stage(things: Record<string, Fixture>, at: [number, number] = [4, 5], foe: [number, number] = [12, 12]) {
  const t = new Table(content)
  const hero = t.hero(soldier('Ada', { equipment: [{ item: 'item.sword' }] }))
  t.edit((w) => addItem(w, { item: 'item.bow' }, { at: 'carried', creature: hero }))
  const brute = t.monster('creature.brute')
  t.fight({ [hero]: at, [brute]: foe }, { ...openField(), obstacles: Object.values(things).flatMap((f) => f.squares) })
  t.state.encounter!.fixtures = things
  t.turnOf(hero)
  return { t, hero, brute }
}
const stateOf = (t: Table, id: string) => t.state.encounter!.fixtures[id]!.state

it('an ability that comes with a condition is there only while the condition holds', () => {
  for (const [level, has] of [[1, false], [2, true]] as const) {
    const t = new Table(content)
    const hero = t.hero(soldier('Ada', { classes: [{ id: 'class.soldier', level }] }))
    t.edit((w) => w.applyFeature(hero, 'feature.belt', { source: hero }))
    expect(t.look((w) => actionsOf(w, hero)).includes('action.rite')).toBe(has)
  }
})
describe('using a thing', () => {
  it('a lever next to you moves for a move action, and back again', () => {
    const { t, hero } = stage({ lever: lever() })
    t.do({ type: 'operate', actor: hero, thing: 'lever' })
    expect(stateOf(t, 'lever')).toBe('down')
    expect(t.happened('operated')[0]).toMatchObject({ who: hero, thing: 'lever', from: 'up', to: 'down' })
    expect(t.state.encounter!.turns[hero]).toMatchObject({ move: 0, standard: 1 })
    t.do({ type: 'operate', actor: hero, thing: 'lever' })
    expect(stateOf(t, 'lever')).toBe('up')
  })
  it('only from the next square, only with hands, and only by those who know of it', () => {
    expect(stage({ lever: lever() }, [2, 2]).t.refused({ type: 'operate', actor: 'creature-1', thing: 'lever' })).toMatch(/turn|too far/)
    const far = stage({ lever: lever() }, [2, 2])
    expect(far.t.refused({ type: 'operate', actor: far.hero, thing: 'lever' })).toBe('too far away')
    const paws = stage({ lever: lever() })
    paws.t.edit((w) => w.applyFeature(paws.hero, 'feature.paws', { source: paws.hero }))
    expect(paws.t.refused({ type: 'operate', actor: paws.hero, thing: 'lever' })).toBe('has no hands for it')
    const secret = stage({ lever: { ...lever(), sides: ['enemies'] } })
    expect(secret.t.refused({ type: 'operate', actor: secret.hero, thing: 'lever' })).toBe('there is no such thing here')
    expect(secret.t.look((w) => optionsFor(w, secret.hero).things)).toEqual([])
  })
  it('it can do what an action says, at the place it is made for', () => {
    const { t, brute, hero } = stage({ lever: lever({ action: 'action.bang', at: { x: 12, y: 12, layer: 0 }, next: { up: 'down' } }) })
    // 3d6 = 9, and the save against 15 fails.
    t.dice(3, 3, 3, 2).do({ type: 'operate', actor: hero, thing: 'lever' })
    expect(t.happened('damage')).toEqual([expect.objectContaining({ target: brute, source: hero, amount: 9 })])
    expect(t.refused({ type: 'operate', actor: hero, thing: 'lever' })).toBe('there is nothing left to do with it')
  })
  it('so many uses and no more', () => {
    const { t, hero } = stage({ horn: thing({ name: 'Horn', squares: ['5,5'], use: { cost: 'move', uses: 1 } }) })
    t.do({ type: 'operate', actor: hero, thing: 'horn' })
    expect(t.refused({ type: 'operate', actor: hero, thing: 'horn' })).toBe('there is nothing left to do with it')
  })
  it('a catapult lets everybody see for a round where the stone will come down', () => {
    const { t, hero, brute } = stage({ catapult: thing({ name: 'Catapult', squares: ['5,5'], use: { cost: '1-round', action: 'action.stone' } }) })
    t.do({ type: 'operate', actor: hero, thing: 'catapult', at: { x: 12, y: 12, layer: 0 } })
    expect(t.happened('damage')).toEqual([])
    const [coming] = t.look((w) => pendingWork(w))
    expect(coming).toMatchObject({ who: hero, action: 'action.stone', left: 1, of: 1 })
    expect(coming!.squares).toContain('12,12')
    t.do({ type: 'end-turn', actor: hero })
    t.do({ type: 'end-turn', actor: brute })
    expect(t.happened('damage')).toEqual([expect.objectContaining({ target: brute, source: hero })])
    expect(t.look((w) => pendingWork(w))).toEqual([])
    // The crew has its turn, and may load again.
    expect(t.state.encounter!.turns[hero]).toMatchObject({ standard: 1, move: 1 })
  })
})

describe('breaking a thing', () => {
  it('has the armor class of a thing, and hardness takes its part', () => {
    const { t, hero } = stage({ barrel: barrel('5,5') })
    // The bonus is +4 (level 1, Strength 16): a 2 hits AC 3. 1d8 = 6, +3, less 5 = 4 of 5 points.
    t.dice(2, 6).do({ type: 'smash', actor: hero, thing: 'barrel' })
    expect(t.happened('smashed')[0]).toMatchObject({ who: hero, thing: 'barrel', bonus: 4, ac: 3, hit: true, amount: 4, left: 1, broken: false })
    expect(stateOf(t, 'barrel')).toBe('ready')
  })
  it('a barrel that breaks does what is in it, to everybody near, and is no obstacle any more', () => {
    const { t, hero, brute } = stage({ barrel: barrel('5,5') }, [4, 5], [6, 5])
    t.dice(10, 8, 3, 3, 3, 1, 1).do({ type: 'smash', actor: hero, thing: 'barrel' })
    expect(stateOf(t, 'barrel')).toBe('broken')
    expect(t.happened('broken')[0]).toMatchObject({ thing: 'barrel', by: hero })
    expect(t.happened('damage').map((e) => [e.target, e.amount])).toEqual([[hero, 9], [brute, 9]])
    expect(t.state.encounter!.map.obstacles).toEqual([])
    expect(t.refused({ type: 'smash', actor: hero, thing: 'barrel' })).toMatch(/broken|standard/)
  })
  it('one barrel sets off the next, and it ends', () => {
    const { t, hero } = stage({ a: barrel('5,5', { breaks: { ac: 3, hp: 1, hardness: 0, action: 'action.bang' } }), b: barrel('6,5', { breaks: { ac: 3, hp: 1, hardness: 0, action: 'action.bang' } }), far: barrel('15,5') })
    t.dice(10).do({ type: 'smash', actor: hero, thing: 'a' })
    expect(t.happened('broken').map((e) => e.thing)).toEqual(['a', 'b'])
    expect(stateOf(t, 'far')).toBe('ready')
  })
  it('fire does half to a thing, unless that is what it is afraid of', () => {
    const cold = stage({ barrel: barrel('5,5', { breaks: { ac: 3, hp: 5, hardness: 5, action: 'action.bang' } }), bomb: barrel('6,5', { breaks: { ac: 3, hp: 1, hardness: 0, action: 'action.bang' } }) }, [6, 6])
    // 9 fire from the bomb: half is 4, less hardness is nothing.
    cold.t.dice(10, 5, 3, 3, 3).do({ type: 'smash', actor: cold.hero, thing: 'bomb' })
    expect(stateOf(cold.t, 'barrel')).toBe('ready')
    const oil = stage({ barrel: barrel('5,5', { breaks: { ac: 3, hp: 5, hardness: 0, weak: ['fire'], action: 'action.bang' } }), bomb: barrel('6,5', { breaks: { ac: 3, hp: 1, hardness: 0, action: 'action.bang' } }) }, [6, 6])
    oil.t.dice(10, 5, 3, 3, 3).do({ type: 'smash', actor: oil.hero, thing: 'bomb' })
    expect(stateOf(oil.t, 'barrel')).toBe('broken')
  })
  it('an arrow reaches it from afar', () => {
    const { t, hero } = stage({ barrel: barrel('9,5') }, [4, 5])
    expect(t.refused({ type: 'smash', actor: hero, thing: 'barrel' })).toBe('out of reach')
    const bow = Object.values(t.state.items).find((i) => i.base === 'item.bow')!.id
    t.do({ type: 'stow', actor: hero, item: Object.values(t.state.items).find((i) => i.base === 'item.sword')!.id })
    t.turnOf(hero).do({ type: 'equip', actor: hero, item: bow, slot: 'main-hand' })
    t.turnOf(hero)
    expect(t.look((w) => optionsFor(w, hero).things)).toEqual([expect.objectContaining({ thing: 'barrel', smash: null, chance: 95 })])
    t.dice(10, 6).do({ type: 'smash', actor: hero, thing: 'barrel' })
    expect(t.happened('smashed')[0]).toMatchObject({ ranged: true, hit: true })
  })
})

describe('work that takes rounds', () => {
  const rite = () => {
    const s = stage({}, [4, 5], [5, 5])
    s.t.edit((w) => w.applyFeature(s.brute, 'feature.priest', { source: s.brute }))
    s.t.turnOf(s.brute).do({ type: 'use', actor: s.brute, action: 'action.rite' })
    return s
  }
  const round = (s: ReturnType<typeof rite>) => {
    s.t.do({ type: 'end-turn', actor: s.brute })
    s.t.do({ type: 'end-turn', actor: s.hero })
  }
  it('uses up whole turns, everybody sees how far it is, and at the end it works', () => {
    const s = rite()
    expect(s.t.look((w) => pendingWork(w))).toEqual([expect.objectContaining({ who: s.brute, action: 'action.rite', left: 3, of: 3 })])
    round(s)
    expect(s.t.look((w) => pendingWork(w))[0]).toMatchObject({ left: 2, of: 3 })
    expect(s.t.state.encounter!.turns[s.brute]).toMatchObject({ standard: 0, move: 0 })
    round(s)
    expect(s.t.has(s.brute, 'feature.tough')).toBe(false)
    round(s)
    expect(s.t.has(s.brute, 'feature.tough')).toBe(true)
    expect(s.t.state.encounter!.finished).toEqual([{ who: s.brute, what: 'action.rite', round: s.t.state.encounter!.round }])
    expect(s.t.state.encounter!.turns[s.brute]).toMatchObject({ standard: 1, move: 1 })
  })
  it('a wound may break it: concentration against 10 and the damage', () => {
    const s = rite()
    s.t.do({ type: 'end-turn', actor: s.brute })
    // A hit for 4: a 1 on the die is not enough.
    s.t.dice(15, 1, 1).do({ type: 'attack', actor: s.hero, target: s.brute })
    expect(s.t.look((w) => pendingWork(w))).toEqual([])
    expect(s.t.state.encounter!.finished).toEqual([])
  })
  it('it can be let go of, which gives the turn back', () => {
    const s = rite()
    round(s)
    s.t.do({ type: 'let-go', actor: s.brute })
    expect(s.t.look((w) => pendingWork(w))).toEqual([])
    expect(s.t.state.encounter!.turns[s.brute]).toMatchObject({ standard: 1, move: 1 })
  })
})

describe('the ground gives way', () => {
  it('whoever stood on a bridge that is gone falls, and one in a new wall is pushed out', () => {
    const { t, hero, brute } = stage({}, [4, 5], [6, 5])
    const map = t.state.encounter!.map
    const above = { ...map, heights: { '4,5,1': 20 } }
    t.state.encounter!.map = above
    t.state.encounter!.positions[hero] = { x: 4, y: 5, layer: 1 }
    t.do({ type: 'change-map', map: { ...map, walls: ['6,5'] } })
    expect(t.state.encounter!.positions[hero]).toEqual({ x: 4, y: 5, layer: 0 })
    expect(t.happened('damage')).toEqual([expect.objectContaining({ target: hero })])
    expect(t.state.encounter!.positions[brute]).not.toEqual({ x: 6, y: 5, layer: 0 })
  })
})

it('a fight goes on while others are still to come', () => {
  const { t, hero, brute } = stage({}, [4, 5], [5, 5])
  const late = t.monster('creature.brute')
  t.state.encounter!.coming = [late]
  t.edit((w) => { w.creature(brute).damage = 99; w.checkDown(brute, hero, null) })
  t.do({ type: 'end-turn', actor: hero })
  expect(t.state.encounter!.winner).toBe(null)
  t.do({ type: 'join-combat', creatures: { [late]: { x: 8, y: 8, layer: 0 } } })
  expect(t.state.encounter!.coming).toEqual([])
})

it('a fight ends once those who were still to come are called off', () => {
  const { t, hero, brute } = stage({}, [4, 5], [5, 5])
  const [late, later] = [t.monster('creature.brute'), t.monster('creature.brute')]
  t.state.encounter!.coming = [late, later]
  t.edit((w) => { w.creature(brute).damage = 99; w.checkDown(brute, hero, null) })
  t.do({ type: 'call-off', creatures: [late] })
  expect(t.state.encounter).toMatchObject({ winner: null, coming: [later] })
  t.do({ type: 'call-off', creatures: [later] })
  expect(t.state.encounter).toMatchObject({ outcome: 'victory', coming: [] })
  expect(t.state.encounter!.winner).not.toBe(null)
})

it('goods need a price, and are no keys', () => {
  const faults = (item: object) => checkContent([CORE, pack('test', [...definitions, { id: 'item.fur', name: 'Fur', slot: 'none', goods: true, ...item }], handlers)]).issues.map((i) => [i.id, i.path])
  expect(faults({ price: 3 })).toEqual([])
  expect(faults({})).toEqual([['item.fur', 'price']])
  expect(faults({ price: 3, fits: 'one' })).toEqual([['item.fur', 'goods']])
})

it('a note has words on it, and is only there to be read', () => {
  const faults = (item: object) => checkContent([CORE, pack('test', [...definitions, { id: 'item.letter', name: 'Letter', slot: 'none', note: true, ...item }], handlers)]).issues.map((i) => [i.id, i.path])
  expect(faults({ text: 'Come alone.' })).toEqual([])
  expect(faults({})).toEqual([['item.letter', 'text']])
  expect(faults({ text: 'Come alone.', goods: true, price: 1 })).toEqual([['item.letter', 'note']])
})
