// The Path of the Absurd bends every rule there is. If a moment is never reached, or cannot be bent, this fails.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { award, climb, defineActionHandler, defineHandler, disarmTrap, hide, MOMENTS, openUnder, optionsFor, reveal, spellbooks, syncFeatures, turnAgainst, type Moment } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const heard = new Set<string>()
const all = Object.keys(MOMENTS) as Moment[]
const absurd = pack('absurd', [
  { id: 'path.absurd', name: 'Path of the Absurd', hitPoints: 5, table: { 1: ['feature.witness', 'feature.upside-down'], 2: ['feature.borrowed-book', 'feature.gluttony'], 3: ['feature.no-limits'] } },
  { id: 'feature.witness', name: 'Witness of Everything', kind: 'mythic-ability', on: Object.fromEntries(all.map((m) => [m, { as: 'anyone', handler: 'witness' }])) },
  { id: 'feature.upside-down', name: 'Upside Down', text: 'A natural 1 counts as a 20.', kind: 'mythic-ability', on: { 'roll.after': { handler: 'ones-are-twenties' } } },
  { id: 'feature.borrowed-book', name: 'Borrowed Book', text: 'Casts like a mage from a book that is not there.', kind: 'mythic-ability', on: { 'spellbooks.assembling': { handler: 'borrow-book' } } },
  { id: 'feature.gluttony', name: 'Gluttony', text: 'Eats the dead and grows. From 2 meals on it is large.', kind: 'mythic-ability', state: { meals: 0 }, actions: ['action.devour'],
    modifiers: [{ stat: 'hp', value: 'state.meals * 5' }, { stat: 'size-steps', value: 1, when: { 'at-least': ['state.meals', 2] } }], on: { 'corpse.used': { handler: 'grow' } } },
  { id: 'feature.no-limits', name: 'No Limits', kind: 'mythic-ability', rules: [{ rule: 'extra-standard-actions', add: 1 }, { rule: 'ignores-prerequisites', set: true }, { rule: 'level-cap', set: 40 }, { rule: 'opportunity-attacks', add: 'mythic.tier' }] },
  { id: 'feature.warded', name: 'Warded', kind: 'spell-effect', modifiers: [{ stat: 'spell-resistance', value: 30 }] },
  { id: 'action.devour', name: 'Devour', cost: 'swift', tags: ['targets-dead'], target: { kind: 'creature', range: 'touch' }, handler: 'devour' },
], [
  defineHandler({ name: 'witness', on: all, doc: 'Notes down which moments happen.', run(_ctx, _event, moment) { heard.add(moment) } }),
  defineHandler({ name: 'ones-are-twenties', on: 'roll.after', doc: 'Ones count as twenties.', run(_ctx, event) { if (event.natural === 1) event.countsAs = 20 } }),
  defineHandler({ name: 'grow', on: 'corpse.used', doc: 'One more meal.', run(ctx) { ctx.instance.state['meals'] = Number(ctx.instance.state['meals']) + 1 } }),
  defineHandler({ name: 'borrow-book', on: 'spellbooks.assembling', doc: 'Adds a mage book at tier strength.', run(ctx, event) {
    const casting = ctx.content.progression('class.mage').casting!
    event.books.push({ id: 'path.absurd', list: 'mage', casting: { ...casting, kind: 'spontaneous' }, level: 2, casterLevel: 2, slots: [3, 2], extra: [{ spell: 'action.blast', level: 1 }], conversions: [], forbidden: [] })
  } }),
  defineActionHandler({ name: 'devour', doc: 'Eats a corpse.', params: z.strictObject({}), run(ctx) {
    for (const corpse of ctx.targets) {
      ctx.emit('corpse.used', { user: ctx.self, corpse })
      ctx.leave(corpse)
    }
  } }),
])
const content = contentOf(pack('test', [...definitions, { id: 'leaning.mood', name: 'Mood', low: { name: 'Low' }, high: { name: 'High' } }, { id: 'ground.tar', name: 'Tar', touched: { fire: { becomes: 'nothing' } } }, { id: 'trap.bell', name: 'Bell', notice: { skill: 'spot', dc: 10 }, disarm: { skill: 'climb', dc: -30 } }, { id: 'ground.hole', name: 'Hole', deep: { feet: 10, climb: { skill: 'skill.climb', dc: 5 }, save: 0 }, gives: 'feature.down' }, { id: 'feature.down', name: 'Down', kind: 'condition', rules: [{ rule: 'can-move', set: false }], actions: ['action.scramble'] }, { id: 'action.scramble', name: 'Scramble', cost: 'move', tags: ['gets-loose'], target: { kind: 'self' } }], handlers), absurd)

describe('the Path of the Absurd', () => {
  it('meets every moment in one evening, and bends the rules on the way', () => {
    const t = new Table(content)
    const fool = t.hero(soldier('Fool', { feats: ['feature.reroll'], classes: [{ id: 'class.soldier', level: 1, choices: { trick: ['feature.trick-b'] } }, { id: 'path.absurd', level: 3 }], equipment: [{ item: 'item.sword' }, { item: 'item.dagger', slot: 'off-hand' }] }))
    const vex = t.hero({ name: 'Vex', classes: [{ id: 'class.mage', level: 5 }], scores: { str: 10, dex: 14, con: 12, int: 18, wis: 10, cha: 10 }, spells: { 'class.mage': { prepared: [{ spell: 'action.bolt', level: 1 }, { spell: 'action.scare', level: 1 }, { spell: 'action.scare', level: 1 }] } } })
    const [a, b, c] = [t.monster('creature.brute'), t.monster('creature.brute'), t.monster('creature.brute')]
    const at = (x: number, y: number) => ({ x, y, layer: 0 })
    t.edit((w) => { w.creature(fool).policies['reroll'] = 'no' })
    t.fight({ [fool]: [5, 5], [vex]: [4, 4], [a]: [6, 5], [b]: [5, 6], [c]: [8, 8] }).turnOf(fool)

    // A natural 1 counts as 20: a critical hit.
    t.dice(1, 1, 8, 8).do({ type: 'attack', actor: fool, target: a })
    expect(t.happened('attack')[0]).toMatchObject({ natural: 20, outcome: 'critical' })
    t.edit((w) => w.kill(a, fool))
    t.do({ type: 'use', actor: fool, action: 'action.devour', targets: [a] })
    expect(t.state.encounter!.positions[a]).toBeUndefined()
    t.edit((w) => { w.instanceOf('feature.gluttony', fool).state['meals'] = 2; w.touch() })
    expect(t.look((w) => w.stat(fool, 'reach').total)).toBe(10)
    t.edit((w) => { w.instanceOf('feature.gluttony', fool).state['meals'] = 0; w.touch() })

    t.turnOf(fool).dice(2).do({ type: 'full-attack', actor: fool, target: b, style: ['two-weapon'] })
    t.dice(18, 1).do({ type: 'full-attack', actor: fool, target: b })
    t.turnOf(fool).dice(20).do({ type: 'trip', actor: fool, target: b })
    t.turnOf(vex)
    expect(t.look((w) => spellbooks(w, fool).map((book) => book.id))).toEqual(['path.absurd'])
    t.dice(2).do({ type: 'cast', actor: vex, book: 'class.mage', spell: 'action.scare', level: 1, targets: [b], defensive: true })
    t.turnOf(vex).dice(15, 10).do({ type: 'cast', actor: vex, book: 'class.mage', spell: 'action.scare', level: 1, targets: [c], defensive: true })
    t.edit((w) => {
      w.applyFeature(c, 'feature.warded', { source: c })
      w.abilityDamage(c, 'str', 1, fool)
      w.applyFeature(c, 'feature.frozen', { source: fool, duration: { rounds: 1 } })
      w.removeFeature(c, 'feature.frozen', 'test')
      w.spend(fool, 'luck')
      w.damage({ target: c, source: fool, parts: [{ amount: 3, type: 'fire', label: 'x' }] })
      w.heal(c, 1, fool)
    })
    t.turnOf(vex).dice(15, 1).do({ type: 'cast', actor: vex, book: 'class.mage', spell: 'action.bolt', level: 1, targets: [c], defensive: true })
    expect(t.happened('resisted')).toHaveLength(1)
    t.turnOf(b).do({ type: 'ready', actor: b, trigger: 'enemy-approaches' })
    t.edit((w) => w.ground.lay('ground.tar', ['5,5']))
    t.turnOf(fool).do({ type: 'move', actor: fool, path: [at(4, 5)] })
    t.edit((w) => { w.ground.lay('ground.tar', ['4,5']); w.ground.touch({ type: 'fire', squares: ['4,5'] }) })
    t.edit((w) => { w.traps.lay({ id: 'bell', trap: 'trap.bell', squares: ['4,5'] }); w.traps.spring('bell', fool); w.traps.set('bell', 'armed'); disarmTrap(w, fool, 'bell') })
    // Into a hole and up again. A leg on each side of the world.
    t.edit((w) => { w.ground.lay('ground.hole', ['4,5']); openUnder(w, fool); for (let i = 0; i < 20; i++) climb(w, fool) })
    t.look((w) => optionsFor(w, fool))
    t.do({ type: 'end-turn', actor: fool })
    t.edit((w) => { w.damage({ target: b, source: fool, parts: [{ amount: 99, type: 'fire', label: 'x' }] }); w.damage({ target: c, source: fool, parts: [{ amount: 99, type: 'fire', label: 'x' }] }) })
    const actor = t.state.encounter!.order[t.state.encounter!.current]!.creature
    t.do({ type: 'end-turn', actor })
    t.do({ type: 'leave-combat' })
    t.do({ type: 'rest', creatures: [fool, vex] })
    t.edit((w) => { w.state.party.push({ creature: fool, as: 'active' }); award(w, { reason: 'story', each: 5000 }) })
    t.do({ type: 'level-up', actor: fool, into: t.state.creatures[fool]!.progressions.find((p) => p.id.startsWith('class.'))!.id })
    t.do({ type: 'check', actor: fool, skill: 'climb', dc: 5 })
    t.edit((w) => { hide(w, { id: 'coin', name: 'Coin', text: '', at: at(1, 1), side: 'heroes', skill: 'spot', dc: 15, range: 0 }); reveal(w, 'coin', fool) })
    t.edit((w) => { syncFeatures(w, fool); w.emit('choices.listing', { who: fool, choice: 'trick', options: [] }) })

    t.edit((w) => w.lean(fool, 'leaning.mood', 100))
    t.edit((w) => { w.state.party.push({ creature: vex, as: 'active' }); turnAgainst(w, vex) })

    expect(all.filter((m) => !heard.has(m))).toEqual([])
  })
})
