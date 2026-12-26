import { describe, expect, it } from 'vitest'
import { BAG } from '../src/index.ts'
import { soldier, table } from './fixtures.ts'

const GEAR = [{ item: 'item.sword' }, { item: 'item.shield' }, { item: 'item.mail' }, { item: 'item.ring' }, { item: 'item.spear' }]
const inventory = (t: ReturnType<typeof table>, id: string) => t.look((w) => Object.fromEntries(Object.values(w.state.items).filter((i) => ('creature' in i.where && i.where.creature === id) || (i.where.at === 'in' && i.where.container === BAG)).map((i) => [i.base, { id: i.id, at: i.where.at === 'worn' ? i.where.slot : null }])))

describe('dressing', () => {
  it('is free between fights, armor and rings included', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { equipment: GEAR }))
    const { 'item.mail': mail, 'item.ring': ring } = inventory(t, mira)
    expect([mail!.at, ring!.at]).toEqual(['armor', 'ring-1'])
    expect(t.stat(mira, 'ac')).toBe(10 + 5 + 2 + 1)
    t.do({ type: 'stow', actor: mira, item: mail!.id })
    expect(t.stat(mira, 'ac')).toBe(10 + 2 + 1)
    expect(t.refused({ type: 'stow', actor: mira, item: mail!.id })).toBe('is not worn')
    t.do({ type: 'equip', actor: mira, item: mail!.id, slot: 'armor' })
    expect(t.stat(mira, 'ac')).toBe(18)
    expect(t.refused({ type: 'equip', actor: mira, item: mail!.id, slot: 'armor' })).toBe('is there already')
    expect(t.refused({ type: 'equip', actor: mira, item: mail!.id, slot: 'head' })).toBe('does not go there')
    t.do({ type: 'equip', actor: mira, item: ring!.id, slot: 'ring-2' })
    expect(inventory(t, mira)['item.ring']!.at).toBe('ring-2')
  })
  it('puts away what is in the way of a weapon for two hands', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { equipment: GEAR }))
    t.do({ type: 'equip', actor: mira, item: inventory(t, mira)['item.spear']!.id, slot: 'main-hand' })
    const now = inventory(t, mira)
    expect([now['item.spear']!.at, now['item.sword']!.at, now['item.shield']!.at]).toEqual(['main-hand', null, null])
  })
  it('does not touch the things of others', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { equipment: GEAR })), otto = t.hero(soldier('Otto'))
    expect(t.refused({ type: 'stow', actor: otto, item: inventory(t, mira)['item.sword']!.id })).toBe('is not worn')
  })
  it('takes a move action in a fight and is only for the hands; sheathing a weapon provokes, a shield does not', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { equipment: GEAR })), brute = t.monster('creature.brute')
    t.fight({ [mira]: [5, 5], [brute]: [6, 5] }).turnOf(mira)
    const { 'item.mail': mail, 'item.sword': sword, 'item.shield': shield } = inventory(t, mira)
    expect(t.refused({ type: 'stow', actor: mira, item: mail!.id })).toBe('takes too long in a fight')
    t.do({ type: 'stow', actor: mira, item: shield!.id })
    expect(t.happened('attack')).toHaveLength(0)
    expect(t.state.encounter!.turns[mira]!.move).toBe(0)
    t.dice(2).do({ type: 'stow', actor: mira, item: sword!.id }, 'yes')
    expect(t.happened('attack')).toHaveLength(1)
    expect(inventory(t, mira)['item.sword']!.at).toBeNull()
    expect(t.refused({ type: 'equip', actor: mira, item: sword!.id, slot: 'main-hand' })).toMatch(/action/)
  })
})
