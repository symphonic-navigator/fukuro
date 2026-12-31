// What a thing lends once a day it lends once a day, also when it goes from one to the other.
import { describe, expect, it } from 'vitest'
import { bookState, castable, equip, refresh, rest, spellbooks, unequip, type HeroSpec, type World } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { rulesContent } from '../src/index.ts'
import { loadDefinitions } from '../src/node.ts'

const thing = (name: string, slot: string, feature: object) => [
  { id: `feature.${name}`, name, text: 'T.', kind: 'item-property', ...feature },
  { id: `item.${name}`, name, slot, features: [`feature.${name}`], price: 1, weight: 1 },
]
const said = [
  { id: 'action.cinch', name: 'Cinch', cost: 'swift', target: { kind: 'self' }, uses: 'cinch', heal: { dice: '1d8', bonus: 1 } },
  ...thing('cinch', 'belt', { when: { 'at-least': ['class.fighter', 1] }, resources: { cinch: { max: 1, per: 'rest' } }, actions: ['action.cinch'] }),
  ...thing('beads', 'neck', { modifiers: [{ stat: 'resource.channel', value: 1 }] }),
  ...thing('charm', 'neck', { modifiers: [{ stat: 'score.cha', value: 2, type: 'enhancement' }] }),
  ...thing('circle', 'ring', { modifiers: [{ stat: 'slots.1', value: 1, when: { tag: ['class.wizard', 'class.sorcerer'] } }] }),
]
const content = rulesContent([...loadDefinitions(), ...said.map((data) => ({ data, source: 'test' }))])
const book = (w: World, who: string) => spellbooks(w, who)[0]!
const spec = (name: string, cls: string, choices: Record<string, string[]> = {}): HeroSpec =>
  ({ name, ancestry: 'ancestry.halfling', scores: { str: 10, dex: 10, con: 10, int: 14, wis: 14, cha: 12 }, classes: [{ id: `class.${cls}`, level: 1, choices }] })
function two(cls: string, item: string, slot: string, choices: Record<string, string[]> = {}) {
  const t = new Table(content)
  const [a, b, other] = [t.hero({ ...spec('A', cls, choices), equipment: [{ item: `item.${item}` }] }), t.hero(spec('B', cls, choices)), t.hero(spec('C', cls === 'fighter' ? 'rogue' : 'fighter'))]
  const id = Object.values(t.state.items).find((i) => i.base === `item.${item}`)!.id
  return {
    t, a, b, other, id,
    to: (who: string) => t.edit((w) => { unequip(w, id); equip(w, who, id, slot) }),
    off: () => t.edit((w) => unequip(w, id)),
    left: (who: string, name: string) => t.look((w) => w.usesLeft(who, name)),
    spend: (who: string, name: string, n = 1) => { for (let i = 0; i < n; i++) t.edit((w) => { expect(w.spend(who, name)).toBe(true) }) },
    night: (ids: string[], options = {}) => t.edit((w) => rest(w, ids, options)),
  }
}

describe('a thing with a use of its own', () => {
  it('is used up for the next one as well, and for the first one again', () => {
    const { t, a, b, to, spend, left } = two('fighter', 'cinch', 'belt')
    expect(left(a, 'cinch')).toBe(1)
    spend(a, 'cinch')
    to(b)
    expect(left(b, 'cinch')).toBe(0)
    expect(t.state.creatures[a]!.resources).toEqual({})
    to(a)
    expect(left(a, 'cinch')).toBe(0)
  })
  it('is still there for the next one if nobody used it', () => {
    const { b, to, left } = two('fighter', 'cinch', 'belt')
    to(b)
    expect(left(b, 'cinch')).toBe(1)
  })
  it('does not come back after a fight, or by way of somebody who cannot use it', () => {
    const { t, a, b, other, to, off, spend, left } = two('fighter', 'cinch', 'belt')
    spend(a, 'cinch')
    off()
    t.edit((w) => { refresh(w, a, 'combat') })
    to(other)
    to(b)
    expect(left(b, 'cinch')).toBe(0)
  })
  it('is there again after a night, worn or in the bag', () => {
    const { t, a, b, to, off, spend, left, night } = two('fighter', 'cinch', 'belt')
    spend(a, 'cinch')
    to(b)
    night([a, b])
    expect(left(b, 'cinch')).toBe(1)
    spend(b, 'cinch')
    off()
    night([a, b])
    expect(t.state.items[Object.keys(t.state.items).find((i) => t.state.items[i]!.base === 'item.cinch')!]).not.toHaveProperty('owed')
    to(a)
    expect(left(a, 'cinch')).toBe(1)
  })
  it('stays used up while whoever wears it does not rest', () => {
    const { a, b, to, spend, left, night } = two('fighter', 'cinch', 'belt')
    spend(a, 'cinch')
    to(b)
    night([a])
    expect(left(b, 'cinch')).toBe(0)
    to(a)
    expect(left(a, 'cinch')).toBe(0)
  })
})

describe('one more use of something they have anyway', () => {

  it.each(['beads', 'charm'])('%s: one for all together, and nobody loses one of their own', (item) => {
    const { a, b, to, off, spend, left } = two('cleric', item, 'neck')
    const own = left(b, 'channel')
    expect(left(a, 'channel')).toBe(own + 1)
    spend(a, 'channel', own + 1)
    to(b)
    expect(left(b, 'channel')).toBe(own)
    off()
    expect([left(a, 'channel'), left(b, 'channel')]).toEqual([0, own])
    to(b)
    spend(b, 'channel', own)
    off()
    expect(left(b, 'channel')).toBe(0)
    to(a)
    expect(left(a, 'channel')).toBe(0)
  })
  it('counts as used only after their own ones', () => {
    const { a, b, to, spend, left } = two('cleric', 'beads', 'neck')
    const own = left(b, 'channel')
    spend(a, 'channel', own)
    to(b)
    expect([left(a, 'channel'), left(b, 'channel')]).toEqual([0, own + 1])
  })
})

describe('one more spell', () => {
  it('for those who cast freely', () => {
    const { t, a, b, to, off } = two('sorcerer', 'circle', 'ring-1', { bloodline: ['feature.fey-bloodline'] })
    const open = (who: string) => t.look((w) => book(w, who).slots[1]! - (w.creature(who).spellbooks['class.sorcerer']?.spent[1] ?? 0))
    const own = open(b)
    expect(open(a)).toBe(own + 1)
    t.edit((w) => { bookState(w.creature(a), 'class.sorcerer').spent = [0, own + 1] })
    to(b)
    expect(open(b)).toBe(own)
    off()
    expect([open(a), open(b)]).toEqual([0, own])
    to(a)
    expect(open(a)).toBe(0)
  })
  it('for those who prepare', () => {
    const { t, a, b, to } = two('wizard', 'circle', 'ring-1')
    const ready = (who: string) => t.look((w) => castable(w, who).filter((o) => o.level === 1).reduce((n, o) => n + o.left, 0))
    const slots = t.look((w) => book(w, a).slots[1]!)
    const fill = (who: string, n: number, used: boolean) => t.edit((w) => { bookState(w.creature(who), 'class.wizard').prepared = Array.from({ length: n }, () => ({ spell: 'action.magic-missile', level: 1, used })) })
    fill(a, slots, true)
    fill(b, slots, false)
    expect(ready(b)).toBe(slots - 1)
    to(b)
    expect(ready(b)).toBe(slots - 1)
    t.edit((w) => rest(w, [a, b]))
    expect(ready(b)).toBe(slots)
  })
})
