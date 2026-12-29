import { describe, expect, it } from 'vitest'
import { change, handsOf, keeperOf, loadGame, missingPieces, putInto, saveGame, setsOf, setWeaponSets, swapPiece, takeBack, withPiece, type HandSet } from '../src/index.ts'
import { content, soldier, table } from './fixtures.ts'

type T = ReturnType<typeof table>
const GEAR = [{ item: 'item.sword' }, { item: 'item.shield' }, { item: 'item.bow' }, { item: 'item.dagger' }]
const joins = (t: T, creature: string) => { t.state = change(t.state, content, (w) => { w.state.party.push({ creature, as: 'active' }); for (const i of Object.values(w.state.items)) if (i.where.at === 'carried' && i.where.creature === creature) i.where = { at: 'in', container: 'bag' }; w.touch() }).state }
function ready(more: object = {}) {
  const t = table()
  const mira = t.hero(soldier('Mira', { equipment: GEAR, ...more }))
  joins(t, mira)
  const id = (base: string) => Object.values(t.state.items).find((i) => i.base === `item.${base}`)!.id
  const [sword, shield, bow, dagger] = ['sword', 'shield', 'bow', 'dagger'].map(id) as [string, string, string, string]
  const [I, II]: HandSet[] = [{ 'main-hand': sword, 'off-hand': shield }, { 'main-hand': bow }]
  const set = (active: number, ...sets: HandSet[]) => ({ type: 'arrange' as const, actor: mira, sets, active })
  return { t, mira, sword, shield, bow, dagger, I: I!, II: II!, set, hands: () => t.look((w) => handsOf(w, mira)), sets: () => t.look((w) => setsOf(w, mira)), turn: () => t.state.encounter!.turns[mira]! }
}
const fight = ({ t, mira }: { t: T; mira: string }) => { const brute = t.monster('creature.brute'); t.fight({ [mira]: [5, 5], [brute]: [6, 5] }).turnOf(mira); return brute }

describe('sets for the hands', () => {
  it('begin with what somebody holds, and there are four', () => {
    const { sets, I } = ready()
    expect(sets()).toEqual({ list: [I, {}, {}, {}], active: 0 })
  })
  it('change as a whole, and the same thing can be in several of them', () => {
    const { t, mira, set, hands, I, II, sword, shield, dagger } = ready()
    const III = { 'main-hand': sword, 'off-hand': dagger }
    t.do(set(0, I, II, III))
    expect(hands()).toEqual(I)
    t.do(set(1, I, II, III))
    expect(hands()).toEqual(II)
    t.do(set(2, I, II, III))
    expect(hands()).toEqual(III)
    expect(keeperOf(t.state, sword)).toEqual({ creature: mira, sets: [0, 2] })
    expect(keeperOf(t.state, shield)).toEqual({ creature: mira, sets: [0] })
  })
  it('keep to the rules of hands', () => {
    const { t, set, sword, shield, bow, I, II } = ready({ equipment: [...GEAR, { item: 'item.mail' }] })
    const mail = Object.values(t.state.items).find((i) => i.base === 'item.mail')!.id
    expect(t.refused(set(0, { 'main-hand': bow, 'off-hand': shield }))).toBe('this needs both hands')
    expect(t.refused(set(0, { 'main-hand': sword, 'off-hand': sword }))).toBe('one thing cannot be in both hands')
    expect(t.refused(set(0, { 'main-hand': shield }))).toBe('does not go there')
    expect(t.refused(set(0, { armor: mail }))).toBe('only what is held belongs to a set')
    expect(t.refused(set(4, I, II))).toBe('there are only 4 sets in this game')
    expect(t.refused(set(0, { 'main-hand': 'nothing' }))).toBe('does not have this item')
  })
  it('are as many as the game says', () => {
    const { t, set, sets, I, II } = ready()
    t.do(set(1, I, II))
    t.state = change(t.state, content, (w) => setWeaponSets(w, 2)).state
    expect(sets().list).toHaveLength(2)
    expect(t.refused(set(2, I, II, {}))).toBe('there are only 2 sets in this game')
    t.state = change(t.state, content, (w) => setWeaponSets(w, 1)).state
    // The one that is left is what they hold.
    expect(sets()).toEqual({ list: [II], active: 0 })
    expect(keeperOf(t.state, I['main-hand']!)).toBeNull()
  })
  it('follow whatever else takes something in hand or puts it away', () => {
    const { t, mira, set, sets, I, II, shield, dagger } = ready()
    t.do(set(0, I, II))
    t.do({ type: 'equip', actor: mira, item: dagger, slot: 'main-hand' })
    expect(sets().list[0]).toEqual({ 'main-hand': dagger, 'off-hand': shield })
    t.do({ type: 'stow', actor: mira, item: shield })
    expect(sets().list.slice(0, 2)).toEqual([{ 'main-hand': dagger }, II])
  })
  it('let one thing belong to one person: the last who asks', () => {
    const { t, set, sets, I, II, bow } = ready()
    const otto = t.hero(soldier('Otto'))
    joins(t, otto)
    t.do(set(0, I, II))
    t.do({ type: 'arrange', actor: otto, sets: [t.look((w) => handsOf(w, otto)), { 'main-hand': bow }], active: 0 })
    expect(sets().list[1]).toEqual({})
    expect(keeperOf(t.state, bow)).toEqual({ creature: otto, sets: [1] })
    // What somebody holds nobody can take from them.
    expect(t.refused({ type: 'arrange', actor: otto, sets: [{ 'main-hand': I['main-hand']! }], active: 0 })).toBe('does not have this item')
  })
  it('come through a save', () => {
    const { t, set, sets, I, II } = ready()
    t.do(set(1, I, II))
    const before = sets()
    const loaded = loadGame(saveGame(t.state), content)
    if (!loaded.ok) throw new Error('not loaded')
    t.state = loaded.state
    expect(sets()).toEqual(before)
  })
  it('put a new thing in the place of an old one, wherever it goes', () => {
    const { t, sword, dagger, bow, shield } = ready()
    t.look((w) => {
      expect(swapPiece(w, { 'main-hand': sword, 'off-hand': shield }, sword, dagger)).toEqual({ 'main-hand': dagger, 'off-hand': shield })
      expect(swapPiece(w, { 'main-hand': sword, 'off-hand': shield }, sword, bow)).toEqual({ 'main-hand': bow })
      expect(swapPiece(w, { 'main-hand': sword, 'off-hand': shield }, shield, bow)).toEqual({ 'main-hand': sword, 'off-hand': shield })
      expect(withPiece(w, { 'main-hand': bow }, 'off-hand', shield)).toEqual({ 'off-hand': shield })
      expect(withPiece(w, { 'main-hand': sword }, 'off-hand', sword)).toEqual({ 'off-hand': sword })
    })
  })
})

describe('changing sets in a fight', () => {
  it('takes one move action for the whole set and provokes nothing', () => {
    const it = ready()
    const { t, set, turn, hands, I, II } = it
    t.do(set(0, I, II))
    fight(it)
    t.do(set(1, I, II))
    expect(hands()).toEqual(II)
    expect([turn().move, turn().standard]).toEqual([0, 1])
    expect(t.happened('attack')).toHaveLength(0)
  })
  it('costs nothing more as long as nothing else happens, and going back gives the action back', () => {
    const it = ready()
    const { t, set, turn, hands, I, II, dagger } = it
    fight(it)
    const III = { 'main-hand': dagger }
    t.do(set(1, I, II))
    t.do(set(2, I, II, III))
    expect([turn().move, turn().standard]).toEqual([0, 1])
    t.do(set(0, I, II, III))
    expect(hands()).toEqual(I)
    expect([turn().move, turn().standard, turn().arranged]).toEqual([1, 1, undefined])
  })
  it('is free for sets that are not in the hands', () => {
    const it = ready()
    const { t, set, turn, I, II } = it
    fight(it)
    t.do(set(0, I, II))
    expect([turn().move, turn().arranged]).toEqual([1, undefined])
  })
  it('uses the standard action if there is no move action left, and gives back that one', () => {
    const it = ready()
    const { t, mira, set, turn, I, II } = it
    fight(it)
    t.do({ type: 'search', actor: mira })
    t.do(set(1, I, II))
    expect([turn().move, turn().standard]).toEqual([0, 0])
    t.do(set(0, I, II))
    expect([turn().move, turn().standard]).toEqual([0, 1])
  })
  it('is settled once something else has been done', () => {
    const it = ready()
    const { t, mira, set, turn, I, II } = it
    fight(it)
    t.do(set(1, I, II))
    t.do({ type: 'search', actor: mira })
    expect([turn().move, turn().standard]).toEqual([0, 0])
    expect(t.refused(set(0, I, II))).toMatch(/action/)
  })
  it('is only possible in the own turn', () => {
    const it = ready()
    const { t, set, I, II } = it
    t.turnOf(fight(it))
    expect(t.refused(set(1, I, II))).toMatch(/turn/)
  })
})

describe('what is lost out of a set', () => {
  it('keeps its place, and is in the hand again when it is picked up', () => {
    const it = ready()
    const { t, mira, set, sets, hands, I, II, sword, shield } = it
    fight(it)
    t.do({ type: 'end-turn', actor: mira })
    t.turnOf(mira)
    t.state = change(t.state, content, (w) => { w.creature(mira).sets = { list: [I, II], active: 0 }; w.itemState(sword).where = { at: 'ground', point: { x: 5, y: 5, layer: 0 } }; w.touch() }).state
    expect(sets().list[0]).toEqual(I)
    expect(hands()).toEqual({ 'off-hand': shield })
    // Another set can still be changed without taking anything up.
    t.do(set(0, I, II, { 'main-hand': II['main-hand']! }))
    expect(t.state.encounter!.turns[mira]!.move).toBe(1)
    t.dice(2).do({ type: 'pick-up', actor: mira, item: sword }, 'yes')
    expect(hands()).toEqual(I)
  })
  it('is taken back once it lies in the bag again', () => {
    const { t, mira, set, hands, I, II, sword } = ready()
    t.do(set(0, I, II))
    t.state = change(t.state, content, (w) => { w.itemState(sword).where = { at: 'ground', point: null }; w.touch() }).state
    expect(t.look((w) => missingPieces(w, mira))).toEqual([])
    t.state = change(t.state, content, (w) => { putInto(w, 'bag', sword); takeBack(w, mira) }).state
    expect(hands()).toEqual(I)
  })
  it('is forgotten when the thing is gone for good', () => {
    const { t, set, sets, I, II, bow } = ready()
    t.do(set(0, I, II))
    t.state = change(t.state, content, (w) => { delete w.state.items[bow]; w.touch() }).state
    expect(sets().list[1]).toEqual({})
  })
})

describe('a tool in the hands', () => {
  const rower = (equipment: string[]) => {
    const t = table()
    const mira = t.hero(soldier('Mira', { equipment: equipment.map((it) => ({ item: `item.${it}` })) }))
    joins(t, mira)
    const names = (set: HandSet) => Object.fromEntries(Object.entries(set).map(([slot, id]) => [slot, t.state.items[id]!.base.slice('item.'.length)]))
    return { t, mira, hands: () => names(t.look((w) => handsOf(w, mira))), sets: () => { const { list, active } = t.look((w) => setsOf(w, mira)); return { list: list.map(names), active } } }
  }
  it('leaves the weapons ready in the next sets, the shield beside the one that goes with it', () => {
    const { sets } = rower(['oar', 'bow', 'shield', 'sword', 'mail'])
    expect(sets()).toEqual({ list: [{ 'main-hand': 'oar', 'off-hand': 'shield' }, { 'main-hand': 'bow' }, { 'main-hand': 'sword', 'off-hand': 'shield' }, {}], active: 0 })
  })
  it('is laid aside for the first weapon when a fight begins, and that takes no action', () => {
    const { t, mira, hands, sets } = rower(['oar', 'sword', 'shield'])
    fight({ t, mira })
    expect(hands()).toEqual({ 'main-hand': 'sword', 'off-hand': 'shield' })
    expect(sets().active).toBe(1)
    expect(t.state.encounter!.turns[mira]).toMatchObject({ standard: 1, move: 1 })
  })
  it('stays in the hands of somebody who has nothing better', () => {
    const { t, mira, hands } = rower(['oar'])
    fight({ t, mira })
    expect(hands()).toEqual({ 'main-hand': 'oar' })
  })
  it('changes nothing for whoever holds a weapon', () => {
    const { t, mira, hands, sets } = rower(['sword', 'oar', 'bow'])
    expect(sets().list.slice(1)).toEqual([{}, {}, {}])
    fight({ t, mira })
    expect(hands()).toEqual({ 'main-hand': 'sword' })
  })
})
