// Slots that only some spells go into, and spells that take more than one. The numbers are those of a specialist in the rulebook.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { buildFaults, castable, defineHandler, emptySlots, rest, spellbooks, whyNot, type SlotPlan } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers } from './fixtures.ts'

const [bolt, scare, mend] = ['action.bolt', 'action.scare', 'action.mend'] // evocation, necromancy, conjuration
const BOOK = 'class.mage'
const c = contentOf(pack('test', [...definitions,
  { id: 'feature.own', name: 'Own', kind: 'feat', on: { 'spellbooks.assembling': { handler: 'one-more', params: { tag: 'evocation' } } } },
  { id: 'feature.against', name: 'Against', kind: 'feat', rules: [{ rule: 'slots-needed', set: 2, when: { tag: 'necromancy' } }] },
], [...handlers, defineHandler({ name: 'one-more', on: 'spellbooks.assembling', doc: 'One slot more of each level, for one kind of spells.', params: z.strictObject({ tag: z.string() }), run(ctx, event) {
  for (const book of event.books) {
    const slots = book.slots.map((_, level) => (level > 0 ? 1 : 0))
    book.slots = book.slots.map((n, level) => n + slots[level]!)
    book.reserved = [{ name: 'Evocation', tag: ctx.params.tag, slots }]
  }
} })]))
// Intelligence 14: two slots of the first level.
const mage = (feats: string[], prepared: SlotPlan[] = []) => ({ name: 'M', classes: [{ id: BOOK, level: 1 }], feats, scores: { str: 10, dex: 10, con: 10, int: 14, wis: 10, cha: 10 }, spells: { [BOOK]: { prepared } } })
const one = (...spells: string[]): SlotPlan[] => spells.map((spell) => ({ spell, level: 1 }))
const make = (feats: string[], prepared: SlotPlan[] = []) => { const t = new Table(c); return { t, m: t.hero(mage(feats, prepared)) } }
const no = (t: Table, m: string, ...spells: string[]) => whyNot(t.state, { type: 'prepare', actor: m, book: BOOK, spells: one(...spells) }, c)
const left = (t: Table, m: string) => Object.fromEntries(t.look((w) => castable(w, m)).filter((o) => o.level > 0).map((o) => [o.spell.slice(7), o.left]))
const empty = (t: Table, m: string) => t.look((w) => emptySlots(w, m, spellbooks(w, m)[0]!, 1))

describe('a slot for one kind of spells', () => {
  it('takes only those', () => {
    const { t, m } = make(['feature.own'])
    expect(no(t, m, mend, mend, bolt)).toBeNull()
    expect(no(t, m, bolt, bolt, bolt)).toBeNull()
    expect(no(t, m, mend, mend, mend)).toBe('one slot of level 1 is only for Evocation')
    expect(no(t, m, bolt, bolt, bolt, bolt)).toBe('there are only 3 slots of level 1')
  })
  it('lets an older plan be, and lets it be changed for the better', () => {
    const { t, m } = make(['feature.own'], one(mend, mend, mend))
    expect(no(t, m, mend, mend, mend)).toBeNull()
    expect(no(t, m, mend, mend)).toBeNull()
    expect(no(t, m, mend, scare, mend)).toBeNull()
  })
  it('is a fault of a build that breaks it', () => {
    const { t, m } = make(['feature.own'], one(mend, mend, mend))
    expect(t.look((w) => buildFaults(w, m)).map((f) => f.text)).toContain('One slot of level 1 is only for Evocation.')
  })
})
describe('a spell that takes two slots', () => {
  it('leaves less room for others', () => {
    const { t, m } = make(['feature.against'])
    expect(no(t, m, scare)).toBeNull()
    expect(no(t, m, scare, bolt)).toBe('there are only 2 slots of level 1')
    t.do({ type: 'prepare', actor: m, book: BOOK, spells: one(scare) })
    expect(empty(t, m)).toBe(0)
    expect(left(t, m)).toEqual({ scare: 1 })
  })
  it('is cast once, and both slots are gone until the night', () => {
    const { t, m } = make(['feature.against'], one(scare))
    t.edit((w) => { const book = w.creature(m).spellbooks[BOOK]!; book.prepared[0]!.used = true; book.fresh = false })
    t.do({ type: 'prepare', actor: m, book: BOOK, spells: [] })
    expect(empty(t, m)).toBe(0)
    t.do({ type: 'prepare', actor: m, book: BOOK, spells: one(bolt, mend) })
    expect(left(t, m)).toEqual({ bolt: 0, mend: 0 })
    t.edit((w) => rest(w, [m]))
    expect(left(t, m)).toEqual({ bolt: 1, mend: 1 })
  })
  it('waits for the night if only one slot is free', () => {
    const { t, m } = make(['feature.against'], one(bolt))
    t.edit((w) => { const book = w.creature(m).spellbooks[BOOK]!; book.prepared[0]!.used = true; book.fresh = false })
    t.do({ type: 'prepare', actor: m, book: BOOK, spells: one(scare) })
    expect(left(t, m)).toEqual({ scare: 0 })
    expect(empty(t, m)).toBe(0)
  })
  it('counts twice in a build', () => {
    const { t, m } = make(['feature.against'], one(scare, bolt))
    expect(t.look((w) => buildFaults(w, m)).map((f) => f.text)).toContain('3 slots of level 1 filled, but only 2 there.')
  })
})
