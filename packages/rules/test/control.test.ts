// Who is not their own master: whose side they are on, who steers them, how a fight ends, and those who are lost for good.
import { describe, expect, it } from 'vitest'
import { checkContent, CORE, loadGame, saveGame, turnAgainst } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const taken = (id: string, set: string, more: object = {}) => ({ id: `feature.${id}`, name: id, kind: 'condition', rules: [{ rule: 'control', set }], ...more })
const more = [
  taken('scared', 'flees'), taken('mad', 'berserk'), taken('owned', 'serves'), taken('charmed', 'befriended'),
  { id: 'feature.lamp', name: 'Lamp', kind: 'racial-trait', aura: { feature: 'feature.lit', affects: 'allies', radius: 50 } },
  { id: 'feature.lit', name: 'Lit', kind: 'spell-effect' },
]
const content = contentOf(pack('test', [...definitions, ...more], handlers))

/** Mira and Tom against two brutes. */
function setup() {
  const t = new Table(content)
  const [mira, tom] = [t.hero(soldier('Mira')), t.hero(soldier('Tom'))]
  const [one, two] = [t.monster('creature.brute', { name: 'One' }), t.monster('creature.brute', { name: 'Two' })]
  t.edit((w) => w.state.party.push({ creature: mira, as: 'active' }, { creature: tom, as: 'active' }))
  t.fight({ [mira]: [2, 2], [tom]: [3, 2], [one]: [10, 2], [two]: [11, 2] })
  t.turnOf(mira)
  const put = (who: string, feature: string, source: string) => t.edit((w) => w.applyFeature(who, `feature.${feature}`, { source, duration: { rounds: 3 } }))
  const kill = (...who: string[]) => t.edit((w) => { for (const id of who) w.kill(id, mira) })
  return { t, mira, tom, one, two, put, kill }
}
const state = (t: Table, id: string) => t.look((w) => ({ kind: w.controlOf(id)?.kind ?? null, side: w.sideOf(id), hand: w.handOf(id) }))

describe('who is their own master', () => {
  it('is everybody without a word', () => {
    const { t, mira, one } = setup()
    expect([state(t, mira), state(t, one)]).toEqual([{ kind: null, side: 'heroes', hand: 'player' }, { kind: null, side: 'monsters', hand: 'ai' }])
  })
  it('is nobody who flees: the computer steers them, and they stay on their side', () => {
    const { t, tom, one, put } = setup()
    put(tom, 'scared', one)
    expect(state(t, tom)).toEqual({ kind: 'flees', side: 'heroes', hand: 'ai' })
  })
  it('serves the side of whoever has taken it over, and is played by them', () => {
    const { t, mira, tom, one, two, put } = setup()
    put(tom, 'owned', one)
    put(two, 'owned', mira)
    expect(state(t, tom)).toEqual({ kind: 'serves', side: 'monsters', hand: 'ai' })
    expect(state(t, two)).toEqual({ kind: 'serves', side: 'heroes', hand: 'player' })
    expect(t.look((w) => [w.isAlly(tom, mira), w.isAlly(tom, one), w.isAlly(tom, two)])).toEqual([false, true, false])
  })
  it('is everybody\'s enemy in a blind rage', () => {
    const { t, mira, tom, one, put } = setup()
    put(tom, 'mad', tom)
    expect(t.look((w) => [w.isAlly(tom, mira), w.isAlly(mira, tom), w.isAlly(tom, one)])).toEqual([false, false, false])
    expect(state(t, tom).hand).toBe('ai')
  })
  it('sees a friend in who has charmed it, and only in them', () => {
    const { t, mira, tom, one, put } = setup()
    put(one, 'charmed', mira)
    expect(t.look((w) => [w.isAlly(one, mira), w.isAlly(one, tom), w.isAlly(mira, one)])).toEqual([true, false, false])
  })
  it('is what weighs most, if there is more than one', () => {
    const { t, tom, one, two, put } = setup()
    put(tom, 'charmed', two)
    put(tom, 'owned', one)
    put(tom, 'scared', one)
    expect(state(t, tom).kind).toBe('flees')
  })
  it('is everybody again as soon as it is over, with nothing to put back', () => {
    const { t, tom, one, put } = setup()
    put(tom, 'owned', one)
    t.edit((w) => w.removeFeature(tom, 'feature.owned', 'over'))
    expect(state(t, tom)).toEqual({ kind: null, side: 'heroes', hand: 'player' })
    expect(t.state.creatures[tom]).toMatchObject({ side: 'heroes', controller: 'player' })
  })
  it('counts for auras, too', () => {
    const { t, mira, tom, one, put } = setup()
    t.edit((w) => w.applyFeature(mira, 'feature.lamp', { source: mira }))
    expect(t.has(tom, 'feature.lit')).toBe(true)
    put(tom, 'owned', one)
    expect(t.has(tom, 'feature.lit')).toBe(false)
  })
  it('is told at the start of a turn', () => {
    const { t, mira, tom, one, put } = setup()
    put(tom, 'scared', one)
    t.do({ type: 'end-turn', actor: mira })
    expect(t.happened('not-free')).toEqual([{ type: 'not-free', who: tom, kind: 'flees', feature: 'feature.scared', by: one, seq: expect.any(Number) }])
  })
  it('does not take turns together with those who are', () => {
    const { t, mira, tom, one, put } = setup()
    const kept = t.state
    t.do({ type: 'switch', actor: mira, to: tom })
    t.state = kept
    put(tom, 'scared', one)
    expect(t.refused({ type: 'switch', actor: mira, to: tom })).toMatch(/does not act together/)
  })
  it('has to be one of the words there are', () => {
    const { issues } = checkContent([CORE, pack('test', [taken('odd', 'dances')])])
    expect(issues.map((i) => i.message).join()).toMatch(/one of own, flees/)
  })
  it('cannot come from an aura', () => {
    const { issues } = checkContent([CORE, pack('test', [taken('scared', 'flees'), { id: 'feature.dread', name: 'Dread', kind: 'monster-ability', aura: { feature: 'feature.scared', affects: 'enemies' } }])])
    expect(issues.map((i) => i.message).join()).toMatch(/aura cannot take over/)
  })
})

describe('the end of a fight', () => {
  it('comes when all who are left have been won over. They go, alive', () => {
    const { t, mira, one, two, put, kill } = setup()
    put(two, 'owned', mira)
    kill(one)
    t.do({ type: 'end-turn', actor: mira })
    expect(t.state.encounter).toMatchObject({ winner: 'heroes', outcome: 'victory', gone: [two] })
    expect(t.happened('left')).toMatchObject([{ who: two, how: 'let-go' }])
  })
  it('comes for the charmed, too', () => {
    const { t, mira, one, two, put, kill } = setup()
    put(two, 'charmed', mira)
    kill(one)
    t.do({ type: 'end-turn', actor: mira })
    expect(t.state.encounter).toMatchObject({ winner: 'heroes', gone: [two] })
  })
  it('does not come as long as a charmed hero stands', () => {
    const { t, mira, tom, one, put, kill } = setup()
    put(mira, 'charmed', one)
    kill(tom)
    t.do({ type: 'end-turn', actor: mira })
    expect(t.state.encounter!.winner).toBe(null)
  })
  it('is lost if the only hero left serves the enemy', () => {
    const { t, mira, tom, one, put } = setup()
    put(tom, 'owned', one)
    t.edit((w) => { w.state.encounter!.partyCanDie = true; w.kill(mira, one) })
    t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
    expect(t.state.encounter).toMatchObject({ winner: 'monsters' })
  })
  it('waits for a hero who has lost their mind', () => {
    const { t, mira, tom, one, two, put, kill } = setup()
    put(tom, 'mad', tom)
    kill(one, two)
    t.do({ type: 'end-turn', actor: mira })
    expect(t.state.encounter!.winner).toBe(null)
    t.edit((w) => w.removeFeature(tom, 'feature.mad', 'over'))
    t.do({ type: 'end-turn', actor: tom })
    expect(t.state.encounter!.winner).toBe('heroes')
  })
})

describe('a hero who is lost for good', () => {
  it('leaves the party in the middle of a fight, is its enemy, and can die', () => {
    const { t, mira, tom, one, two, kill } = setup()
    expect(t.edit((w) => turnAgainst(w, tom, { source: one, feature: 'feature.mad' }))).toBe(true)
    expect(t.happened('lost')).toMatchObject([{ who: tom, by: one, main: false }])
    expect(t.state.party.map((m) => m.creature)).toEqual([mira])
    expect(t.state.creatures[tom]).toMatchObject({ side: 'monsters', controller: 'ai', lost: true })
    expect(t.look((w) => [w.isAlly(tom, one), w.mayDie(tom)])).toEqual([false, true])
    kill(one, two)
    t.do({ type: 'end-turn', actor: mira })
    expect(t.state.encounter!.winner).toBe(null)
    kill(tom)
    t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
    expect(t.state.encounter!.winner).toBe('heroes')
  })
  it('keeps what they wear, and takes their pets along', () => {
    const { t, tom } = setup()
    const wolf = t.monster('creature.brute', { name: 'Wolf', side: 'heroes', controller: 'player', link: { to: tom, as: 'pet' } })
    t.edit((w) => turnAgainst(w, tom))
    expect(Object.values(t.state.items).some((i) => i.where.at === 'worn' && i.where.creature === tom)).toBe(true)
    expect(t.state.creatures[wolf]).toMatchObject({ side: 'monsters', controller: 'ai' })
  })
  it('is never the main hero: it is told, and nothing happens', () => {
    const { t, mira } = setup()
    const before = structuredClone(t.state)
    expect(t.edit((w) => turnAgainst(w, mira))).toBe(false)
    expect(t.happened('lost')).toMatchObject([{ who: mira, main: true }])
    expect([t.state.party, t.state.creatures]).toEqual([before.party, before.creatures])
  })
  it('stays lost in a save', () => {
    const { t, tom } = setup()
    t.edit((w) => turnAgainst(w, tom, { feature: 'feature.mad' }))
    const loaded = loadGame(saveGame(t.state, ''), content)
    expect(loaded.ok && loaded.state.creatures[tom]!.lost).toBe(true)
  })
})
