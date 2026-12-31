// Preparing spells, and the book of those who write one. The numbers are those of the rulebook.
import { describe, expect, it } from 'vitest'
import { buildFaults, castable, checkBuild, emptySlots, listOf, openPicks, preparable, rest, saveGame, loadGame, spellbooks, whyNot, writtenIn, type SlotPlan } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { content, definitions, handlers, table } from './fixtures.ts'

const [bolt, scare, mend, blast] = ['action.bolt', 'action.scare', 'action.mend', 'action.blast']
const one = (...spells: string[]): SlotPlan[] => spells.map((spell) => ({ spell, level: 1 }))
// Intelligence 14: one more slot of the first level, so two in all.
const mage = (more: object = {}, book: object = { prepared: one(bolt, scare) }) => ({
  name: 'M', classes: [{ id: 'class.mage', level: 1 }], scores: { str: 10, dex: 10, con: 10, int: 14, wis: 10, cha: 10 }, spells: { 'class.mage': book }, ...more,
})
const BOOK = 'class.mage'
const plan = (t: Table, id: string, ...spells: string[]) => t.do({ type: 'prepare', actor: id, book: BOOK, spells: one(...spells) })
const slots = (t: Table, id: string) => t.state.creatures[id]!.spellbooks[BOOK]!.prepared.map((p) => `${p.spell.slice(7)}${p.used ? ' waits' : ''}`)
const left = (t: Table, id: string) => Object.fromEntries(t.look((w) => castable(w, id)).filter((o) => o.level > 0).map((o) => [o.spell.slice(7), o.left]))
const sleep = (t: Table, ...ids: string[]) => t.edit((w) => rest(w, ids))
/** As if it had been cast. */
const spend = (t: Table, id: string, spell: string) => t.edit((w) => {
  const book = w.creature(id).spellbooks[BOOK]!
  book.prepared.find((p) => p.spell === spell && !p.used)!.used = true
  book.fresh = false
})

describe('preparing spells', () => {
  it('counts at once before the first spell of the day', () => {
    const t = table()
    const m = t.hero(mage())
    plan(t, m, mend, mend)
    expect(slots(t, m)).toEqual(['mend', 'mend'])
    expect(left(t, m)).toEqual({ mend: 2 })
  })
  it('waits for the night once a spell has been cast', () => {
    const t = table()
    const m = t.hero(mage())
    spend(t, m, bolt)
    plan(t, m, bolt, mend)
    expect(slots(t, m)).toEqual(['bolt waits', 'mend waits'])
    expect(left(t, m)).toEqual({ bolt: 0, mend: 0 })
    sleep(t, m)
    expect(left(t, m)).toEqual({ bolt: 1, mend: 1 })
    // And now it is the morning again.
    plan(t, m, scare, scare)
    expect(left(t, m)).toEqual({ scare: 2 })
  })
  it('gives no slot twice, however often it is changed', () => {
    const t = table()
    const m = t.hero(mage())
    spend(t, m, bolt)
    plan(t, m)
    expect(t.look((w) => emptySlots(w, m, spellbooks(w, m)[0]!, 1))).toBe(0)
    plan(t, m, mend, mend)
    expect(left(t, m)).toEqual({ mend: 0 })
    plan(t, m, bolt, scare)
    expect(left(t, m)).toEqual({ bolt: 0, scare: 0 })
  })
  it('fills a slot that was left empty, at any time', () => {
    const t = table()
    const m = t.hero(mage({}, { prepared: one(bolt) }))
    spend(t, m, bolt)
    plan(t, m, bolt, mend)
    expect(slots(t, m)).toEqual(['bolt waits', 'mend'])
  })
  it('keeps the spell that is still there if one of two alike is taken out', () => {
    const t = table()
    const m = t.hero(mage({}, { prepared: one(bolt, bolt) }))
    spend(t, m, bolt)
    plan(t, m, bolt, scare)
    expect(slots(t, m)).toEqual(['bolt', 'scare waits'])
  })
  it('has its limits', () => {
    const t = table()
    const m = t.hero(mage())
    const no = (...spells: SlotPlan[]) => whyNot(t.state, { type: 'prepare', actor: m, book: BOOK, spells }, content)
    expect(no(...one(bolt, bolt, bolt))).toBe('there are only 2 slots of level 1')
    expect(no({ spell: blast, level: 1 })).toMatch(/Blast is not in the spellbook/)
    expect(no({ spell: 'action.nothing', level: 1 })).toMatch(/there is no spell/)
    expect(whyNot(t.state, { type: 'prepare', actor: m, book: 'class.soldier', spells: [] }, content)).toMatch(/has no spellbook/)
  })
  describe('cantrips', () => {
    const cantrip = (name: string, more = {}) => ({ id: `action.${name}`, name, target: { kind: 'self' }, spell: { lists: { mage: 0 }, school: 'evocation' }, ...more })
    const singer = { id: 'class.singer', name: 'Singer', hitDie: 6, bab: 'half', goodSaves: [], skills: [], skillPoints: 2, table: {}, casting: { list: 'mage', ability: 'cha', kind: 'spontaneous', arcane: true, slots: { 1: [0, 3] }, known: { 1: [4, 2] } } }
    const late = { ...singer, id: 'class.late', name: 'Late', casting: { ...singer.casting, kind: 'prepared', slots: { 1: [0, 1] }, known: undefined } }
    const c = contentOf(pack('test', [...definitions, cantrip('hum'), cantrip('glow'), cantrip('pray', { spell: { lists: { priest: 0 }, school: 'evocation' } }), singer, late], handlers))
    const zero = (t: Table, who: string) => t.look((w) => castable(w, who)).filter((o) => o.level === 0).map((o) => [o.spell, o.left])
    const all = [['action.glow', Infinity], ['action.hum', Infinity]]
    const [glow, hum] = ['action.glow', 'action.hum'].map((spell) => ({ spell, level: 0 })) as [SlotPlan, SlotPlan]

    it('are all there for whoever prepares spells, with nothing prepared', () => {
      const t = new Table(c)
      const m = t.hero(mage({}, { prepared: [] }))
      expect(zero(t, m)).toEqual(all)
      // Somebody without anything written down about their spells.
      expect(zero(t, t.hero(mage({ name: 'Bare', spells: {} })))).toEqual(all)
      expect(t.look((w) => openPicks(w, m)).spells.map((s) => s.level)).toEqual([1])
      expect(t.look((w) => preparable(w, m, spellbooks(w, m)[0]!)).map((s) => s.level)).not.toContain(0)
    })
    it('are all there for whoever knows only a few spells, and nobody asks for them', () => {
      const t = new Table(c)
      const m = t.hero(mage({ classes: [{ id: 'class.singer', level: 1 }], spells: { 'class.singer': { known: ['action.hum', bolt] } } }))
      expect(zero(t, m)).toEqual(all)
      expect(t.look((w) => openPicks(w, m)).spells).toEqual([{ book: 'class.singer', kind: 'known', level: 1, count: 1 }])
      expect(t.look((w) => buildFaults(w, m)).filter((f) => !f.missing)).toEqual([])
    })
    it('are not there for a class that has none', () => {
      const t = new Table(c)
      expect(zero(t, t.hero(mage({ classes: [{ id: 'class.late', level: 1 }], spells: {} })))).toEqual([])
    })
    it('take no slot, whatever older saves and lists say', () => {
      const t = new Table(c)
      const m = t.hero(mage({}, { prepared: [glow, glow, ...one(bolt)] }))
      expect(slots(t, m)).toEqual(['bolt'])
      t.edit((w) => { w.creature(m).spellbooks[BOOK]!.prepared.unshift({ ...glow, used: false }) })
      expect(zero(t, m)).toEqual(all)
      expect(t.look((w) => buildFaults(w, m)).filter((f) => !f.missing)).toEqual([])
      t.do({ type: 'prepare', actor: m, book: BOOK, spells: [glow, hum, ...one(bolt, bolt)] })
      expect(slots(t, m)).toEqual(['bolt', 'bolt'])
      expect(whyNot(t.state, { type: 'prepare', actor: m, book: BOOK, spells: [{ spell: 'action.glow', level: 1 }] }, c)).toMatch(/glow is always there and needs no slot/)
    })
    it('are never used up', () => {
      const t = new Table(c)
      const m = t.hero(mage({}, { prepared: one(bolt) }))
      for (let i = 0; i < 5; i++) t.do({ type: 'cast', actor: m, book: BOOK, spell: 'action.glow', level: 0 })
      expect(zero(t, m)).toEqual(all)
      expect(t.state.creatures[m]!.spellbooks[BOOK]!.fresh).toBe(true)
    })
  })
  it('puts a lower spell into a higher slot', () => {
    const t = table()
    const m = t.hero(mage({ classes: [{ id: 'class.mage', level: 3 }] }))
    expect(whyNot(t.state, { type: 'prepare', actor: m, book: BOOK, spells: [{ spell: bolt, level: 2 }] }, content)).toBeNull()
  })
  it('can be made possible at any time by a rule', () => {
    const c = contentOf(pack('test', [...definitions, { id: 'feature.quick-study', name: 'Quick Study', kind: 'feat', rules: [{ rule: 'prepares-anytime', set: true }] }], handlers))
    const t = new Table(c)
    const m = t.hero(mage({ feats: ['feature.quick-study'] }))
    spend(t, m, bolt)
    plan(t, m, mend, mend)
    // The used one stays used.
    expect(slots(t, m)).toEqual(['mend', 'mend waits'])
  })
  it('reads old saves', () => {
    const t = table()
    const m = t.hero(mage())
    const text = saveGame(t.state).replaceAll(',"copied":[]', '').replaceAll(',"fresh":true', '')
    expect(text).not.toContain('copied')
    const loaded = loadGame(text, content)
    if (!loaded.ok) throw new Error(loaded.problems.join())
    expect(loaded.state.creatures[m]!.spellbooks[BOOK]).toMatchObject({ copied: [], fresh: false })
  })
})

describe('a written spellbook', () => {
  const scroll = { id: 'item.scroll', each: 'spell', name: 'Scroll of {spell}', slot: 'none', aims: true, teaches: true, reader: { level: true }, price: '25 * spell.level * caster.level' }
  const scribe = structuredClone(definitions.find((d) => (d as { id: string }).id === 'class.mage')) as { casting: object }
  Object.assign(scribe.casting, { written: { first: 3, each: 2 } })
  // Two more spells of the first level and one of the third, so that there is something to choose from.
  const more = ['ward', 'fog', 'grease', 'charm', 'alarm', 'jump'].map((name) => ({ id: `action.${name}`, name, target: { kind: 'self' }, spell: { lists: { mage: 1 }, school: 'abjuration' } }))
  const written = contentOf(pack('test', [...definitions.filter((d) => (d as { id: string }).id !== 'class.mage'), scribe, ...more, { id: 'action.glow', name: 'glow', target: { kind: 'self' }, spell: { lists: { mage: 0 }, school: 'evocation' } }, scroll], handlers))
  const ward = 'action.ward'

  it('begins with 3 spells and the bonus of Intelligence, and grows by 2 with each level', () => {
    const t = new Table(written)
    const room = (level: number) => { const m = t.hero(mage({ classes: [{ id: 'class.mage', level }] }, { known: [bolt] })); return t.look((w) => openPicks(w, m)).spells.filter((s) => s.kind === 'known') }
    expect(room(1)).toEqual([{ book: BOOK, kind: 'known', level: 1, count: 4, upTo: true }])
    expect(room(2)).toEqual([{ book: BOOK, kind: 'known', level: 1, count: 6, upTo: true }])
  })
  it('offers what stands in it, not the whole list', () => {
    const t = new Table(written)
    const m = t.hero(mage({}, { known: [ward], prepared: one(bolt) }))
    t.look((w) => {
      const book = spellbooks(w, m)[0]!
      expect(preparable(w, m, book).map((s) => s.spell)).toEqual([bolt, ward])
      expect(listOf(w, book).length).toBe(10)
    })
    expect(whyNot(t.state, { type: 'prepare', actor: m, book: BOOK, spells: one(mend) }, written)).toBe('Mend is not in the spellbook')
  })
  it('forgets nothing that was prepared from it once', () => {
    const t = new Table(written)
    const m = t.hero(mage({}, { known: [ward], prepared: one(bolt) }))
    plan(t, m, ward, ward)
    expect(t.look((w) => writtenIn(w, m, spellbooks(w, m)[0]!)).sort()).toEqual([bolt, ward])
  })
  it('takes what the levels give, and no more', () => {
    const t = new Table(written)
    const m = t.hero(mage({}, { known: [ward, bolt, scare, mend] }))
    const learn = (...known: string[]) => ({ type: 'level-up' as const, actor: m, spells: { [BOOK]: { known } } })
    expect(whyNot(t.state, learn('action.fog', 'action.jump'), written)).toMatch(/6 spells in the spellbook, but only 5 allowed/)
    expect(whyNot(t.state, learn(blast), written)).toMatch(/still too difficult/)
    t.do(learn('action.fog'))
    expect(t.look((w) => openPicks(w, m)).spells.filter((s) => s.kind === 'known')).toEqual([])
    expect(whyNot(t.state, { type: 'level-up', actor: m, spells: { [BOOK]: { prepared: one('action.jump') } } }, written)).toBe('jump is not in the spellbook')
    expect(t.look((w) => checkBuild(w, m))).toEqual([])
  })
  it('takes the spell of a scroll, which is gone then, and which the levels do not count', () => {
    const t = new Table(written)
    const m = t.hero(mage({ equipment: [{ item: 'item.scroll-of-ward' }, { item: 'item.scroll-of-bolt' }, { item: 'item.scroll-of-blast' }] }, { known: [bolt] }))
    const [first, known, hard] = Object.keys(t.state.items) as [string, string, string]
    const copy = (item: string) => ({ type: 'copy-spell' as const, actor: m, book: BOOK, item })
    expect(whyNot(t.state, copy(known), written)).toBe('is in the book already')
    expect(whyNot(t.state, copy(hard), written)).toBe('is still too difficult')
    t.do(copy(first))
    expect(t.state.items[first]).toBeUndefined()
    expect(t.state.creatures[m]!.spellbooks[BOOK]!.copied).toEqual([ward])
    expect(t.look((w) => openPicks(w, m)).spells.find((s) => s.upTo)?.count).toBe(4)
    expect(t.look((w) => preparable(w, m, spellbooks(w, m)[0]!)).map((s) => s.spell)).toContain(ward)
  })
  it('is no book for those who have the whole list', () => {
    const c = contentOf(pack('test', [...definitions, scroll], handlers))
    const t = new Table(c)
    const m = t.hero(mage({ equipment: [{ item: 'item.scroll-of-mend' }] }))
    expect(whyNot(t.state, { type: 'copy-spell', actor: m, book: BOOK, item: Object.keys(t.state.items)[0]! }, c)).toBe('has no book to write into')
  })
})

describe('making things out of spells', () => {
  const c = contentOf(pack('test', [
    ...definitions, { id: 'item.scroll', each: 'spell', name: 'Scroll of {spell}', slot: 'none', price: '25 * spell.level * caster.level', madeWith: 'feature.pen' },
    { id: 'feature.pen', name: 'Pen', kind: 'feat', prerequisites: [{ value: 'casting', min: 1 }] }, { id: 'item.stone', name: 'Stone', slot: 'none', price: 1 },
  ], handlers))
  const make = (actor: string, spell: string, item = `item.scroll-of-${spell.slice(7)}`) => ({ type: 'make-item' as const, actor, book: BOOK, spell, level: 1, item })
  const setup = (more: object = { feats: ['feature.pen'] }, money = 2000) => {
    const t = new Table(c)
    const m = t.hero(mage(more))
    t.edit((w) => { w.state.party.push({ creature: m, as: 'active' }); w.state.containers['bag'] = { money } })
    return { t, m }
  }
  it('takes the prepared spell and half the price, and leaves the thing in the bag', () => {
    const { t, m } = setup()
    t.do(make(m, bolt))
    expect(left(t, m)).toEqual({ bolt: 0, scare: 1 })
    expect(t.state.containers['bag']!.money).toBe(750)
    expect(Object.values(t.state.items)).toMatchObject([{ base: 'item.scroll-of-bolt', where: { at: 'in', container: 'bag' } }])
    expect(t.happened('made')).toMatchObject([{ who: m, spell: bolt, base: 'item.scroll-of-bolt', paid: 1250 }])
    expect(whyNot(t.state, make(m, bolt), c)).toBe('no such spell left today')
  })
  it('says why not', () => {
    const { t, m } = setup()
    expect(whyNot(t.state, make(m, bolt, 'item.scroll-of-scare'), c)).toBe('holds another spell')
    expect(whyNot(t.state, make(m, bolt, 'item.stone'), c)).toBe('is nothing that is made out of a spell')
    expect(whyNot(t.state, make(m, mend), c)).toBe('does not have this spell ready')
    const poor = setup({ feats: ['feature.pen'] }, 1249)
    expect(whyNot(poor.t.state, make(poor.m, bolt), c)).toBe('costs more than the purse holds')
    const other = setup({})
    expect(whyNot(other.t.state, make(other.m, bolt), c)).toBe('needs Pen')
  })
})
