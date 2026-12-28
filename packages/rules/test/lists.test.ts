// Where things are worn, what hurts, what magic is made of, coins and light: a game adds to these lists, changes them, and leaves things out.
import { describe, expect, it } from 'vitest'
import { bagSize, checkContent, CORE, formatIssue, loadGame, saveGame, slotsTaking, BAG, addItem, type ContentPack } from '../src/index.ts'
import { dealDamage } from '../src/damage.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { content, definitions, handlers, soldier } from './fixtures.ts'

const own = [
  { id: 'slot.tail', name: 'Tail', side: 'below' },
  { id: 'slot.trinket', name: 'Trinket', takes: ['trinket', 'ring'] },
  { id: 'damage-type.rust', name: 'Rust', color: '#a0522d' },
  { id: 'damage-type.crushing', name: 'Crushing', physical: true },
  { id: 'school.tides', name: 'Tides', color: '#2a6f97' },
  { id: 'coin.scrip', name: 'Scrip', short: 'sc', worth: 25 },
  { id: 'mood.gloaming', name: 'Gloaming', light: { open: 'dim', roofed: 'dark' }, sky: '#334455', ground: '#221100', ambient: 0.5, sun: '#ffaa88', sunLevel: 0.6, sunFrom: [1, 8, 2], fog: '#101010' },
  { id: 'item.tail-ring', name: 'Tail Ring', slot: 'tail', features: ['feature.tough'] },
  { id: 'item.sack', name: 'Bottomless Sack', slot: 'none', room: 200 },
  { id: 'item.maul', name: 'Maul', slot: 'weapon', weapon: { training: 'simple', hands: 'two', damage: '1d10', types: ['crushing'], crit: [20, 2] } },
]
const base = pack('test', definitions, handlers)
const richer = contentOf(base, pack('game', own))
const problems = (more: object[], extra: Partial<ContentPack> = {}) => checkContent([CORE, base, pack('game', more, [], extra)]).issues.map(formatIssue)

describe('the lists of a game', () => {
  it('begin with those of the rulebook', () => {
    expect(content.slots.map((it) => it.id)).toHaveLength(11)
    expect(slotsTaking(content, 'ring')).toEqual(['ring-1', 'ring-2'])
    expect(slotsTaking(content, 'weapon')).toEqual(['main-hand', 'off-hand'])
    // Slashing, piercing and bludgeoning are what damage reduction works against.
    expect(content.ofKind('damage-type').filter((it) => it.physical).map((it) => it.name).sort()).toEqual(['Bludgeoning', 'Piercing', 'Slashing'])
    expect(content.coins.map((it) => [it.short, it.worth])).toEqual([['gp', 100], ['sp', 10], ['cp', 1]])
  })
  it('take slots of its own, and things go into them', () => {
    const t = new Table(richer)
    const mira = t.hero(soldier('Mira', { equipment: [{ item: 'item.tail-ring' }] }))
    const ring = Object.values(t.state.items).find((it) => it.base === 'item.tail-ring')!
    expect(ring.where).toEqual({ at: 'worn', creature: mira, slot: 'tail' })
    expect(slotsTaking(richer, 'ring')).toEqual(['ring-1', 'ring-2', 'trinket'])
  })
  it('take kinds of damage: energy is resisted, and what is physical is reduced', () => {
    const t = new Table(contentOf(base, pack('game', [...own, { id: 'feature.rustproof', name: 'Rustproof', kind: 'monster-ability', modifiers: [{ stat: 'resist.rust', value: 5 }], reductions: [{ amount: 3, bypass: ['magic'] }] }])))
    const mira = t.hero(soldier('Mira', { feats: ['feature.rustproof'] }))
    const brute = t.monster('creature.brute')
    const hurt = (type: string) => t.edit((w) => dealDamage(w, { source: brute, target: mira, parts: [{ amount: 6, type, label: 'a test' }] }))
    expect([hurt('rust'), hurt('crushing')]).toEqual([1, 3])
  })
  it('say what is not in them, and what may be meant', () => {
    const club = (types: string[], slot = 'weapon') => ({ id: 'item.club', name: 'Club', slot, weapon: { training: 'simple', hands: 'one', damage: '1d6', types, crit: [20, 2] } })
    expect(problems([club(['bludgeonning'])]).join()).toContain('did you mean "bludgeoning"')
    expect(problems([{ id: 'item.hat', name: 'Hat', slot: 'haed' }]).join()).toContain('did you mean "head"')
    expect(problems([{ id: 'action.x', name: 'X', target: { kind: 'self' }, damage: [{ dice: '1d6', type: 'fier' }] }]).join()).toContain('did you mean "fire"')
    expect(problems(own)).toEqual([])
  })
  it('can be emptied with one line', () => {
    const { content: bare, issues } = checkContent([CORE, pack('game', [{ id: 'coin.scrip', name: 'Scrip', short: 'sc', worth: 25 }], [], { without: ['coin.*', 'school.*', 'slot.feet'] })])
    expect(issues).toEqual([])
    expect([bare!.coins.map((it) => it.short), bare!.ofKind('school'), bare!.slots.length]).toEqual([['sc'], [], 10])
  })
})

it('a sack in the bag makes room for more, once for each', () => {
  const t = new Table(richer)
  const mira = t.hero(soldier('Mira'))
  t.edit((w) => { w.state.party.push({ creature: mira, as: 'active' }) })
  const before = t.look(bagSize)
  t.edit((w) => { addItem(w, { item: 'item.sack' }, { at: 'in', container: BAG }); addItem(w, { item: 'item.sack' }, { at: 'in', container: BAG }) })
  expect(t.look(bagSize)).toBe(before + 400)
})

it('what was worn in a slot that is gone lies in the bag or the backpack', () => {
  const t = new Table(richer)
  const mira = t.hero(soldier('Mira', { equipment: [{ item: 'item.ring', slot: 'trinket' }] }))
  const ring = Object.values(t.state.items).find((it) => it.base === 'item.ring')!
  expect(ring.where).toMatchObject({ slot: 'trinket' })
  const back = loadGame(saveGame(t.state), content)
  expect(back.ok && back.state.items[ring.id]!.where).toEqual({ at: 'carried', creature: mira })
})
