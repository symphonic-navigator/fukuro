// The shared handlers that no content of our own uses yet, each on a small made-up feature.
import { describe, expect, it } from 'vitest'
import { buildContent, CORE, spellbooks } from '@fukuro/rules'
import { pack, Table } from '@fukuro/rules/testing'
import { rulesPack } from '../src/index.ts'
import { hero, loadDefinitions } from '../src/node.ts'

const feature = (id: string, more: object) => ({ id: `feature.${id}`, name: id, kind: 'spell-effect', ...more })
const content = buildContent([CORE, rulesPack(loadDefinitions()), pack('samples', [
  feature('fury', { modifiers: [{ stat: 'attack', value: 2 }], on: { 'feature.ending': { handler: 'then-apply', params: { feature: 'feature.weary', duration: { rounds: 2 } } } } }),
  feature('weary', { modifiers: [{ stat: 'attack', value: -2 }] }),
  feature('hum', { kind: 'stance', tags: ['tune'] }),
  feature('singer', { resources: { tune: { max: 2, per: 'rest' } }, on: { 'turn.started': { handler: 'upkeep', params: { tag: 'tune', uses: 'tune' } } } }),
  feature('ward-a', { tags: ['ward'], on: { 'feature.applying': { as: 'target', handler: 'limit-tag', params: { tag: 'ward' } } } }),
  feature('ward-b', { tags: ['ward'] }),
  feature('steady-eye', { on: { 'roll.before': { handler: 'set-roll', params: { purpose: 'attack', to: 12 } } } }),
  feature('second-try', { resources: { tries: { max: 1, per: 'rest' } }, reactions: ['reaction.second-try'] }),
  { id: 'reaction.second-try', name: 'Second try', cue: 'You roll badly', on: 'roll.after', cost: 'free', uses: 'tries', handler: 'reroll', params: { purpose: 'attack' } },
  feature('gift', { on: { 'spellbooks.assembling': { handler: 'book-spells', params: { spells: { 'action.cure-everything': 1, 'action.much-later': 9 } } } } }),
  feature('haunted', { on: { 'rest.before': { handler: 'change-night', params: { heals: 0.5, keeps: ['feature.injured'], ends: ['feature.haunted'], spells: false } } } }),
  { id: 'action.cure-everything', name: 'Cure everything', target: { kind: 'self' }, spell: { lists: {}, school: 'universal' } },
  { id: 'action.much-later', name: 'Much later', target: { kind: 'self' }, spell: { lists: {}, school: 'universal' } },
])])

const setup = (kind: string, ...features: string[]) => {
  const t = new Table(content)
  const a = t.hero(hero(kind, 1))
  const orc = t.monster('creature.orc')
  t.fight({ [a]: [2, 2], [orc]: [3, 2] })
  t.edit((w) => features.forEach((f) => w.applyFeature(a, `feature.${f}`, { source: a })))
  t.turnOf(a)
  return { t, a, orc, attack: (...answers: string[]) => { t.do({ type: 'attack', actor: a, target: orc }, ...answers); return t.happened('attack')[0]!.natural } }
}

describe('shared handlers', () => {
  it('then-apply: one feature follows another', () => {
    const { t, a } = setup('fighter', 'fury')
    t.edit((w) => w.removeFeature(a, 'feature.fury', 'over'))
    expect([t.has(a, 'feature.fury'), t.has(a, 'feature.weary')]).toEqual([false, true])
  })
  it('upkeep: a stance costs a use every round', () => {
    const { t, a, orc } = setup('fighter', 'singer', 'hum')
    const seen: boolean[] = []
    for (let i = 0; i < 3; i++) {
      t.edit((w) => { w.creature(orc).damage = 0 })
      t.turnOf(orc).do({ type: 'end-turn', actor: orc })
      seen.push(t.has(a, 'feature.hum'))
    }
    expect(seen).toEqual([true, true, false])
  })
  it('limit-tag: the first of a kind keeps the others out', () => {
    const { t, a } = setup('fighter', 'ward-a', 'ward-b')
    expect([t.has(a, 'feature.ward-a'), t.has(a, 'feature.ward-b')]).toEqual([true, false])
  })
  it('set-roll: the die obeys', () => {
    const { t, attack } = setup('fighter', 'steady-eye')
    t.dice(1, 1, 1)
    expect(attack()).toBe(12)
  })
  it('reroll: asks after a low roll, once per use', () => {
    const { t, a, attack } = setup('fighter', 'second-try')
    t.dice(3, 17, 1, 1)
    expect(attack('yes')).toBe(17)
    t.turnOf(a).dice(3)
    expect(attack()).toBe(3)
  })
  it('book-spells: more spells, as soon as there are slots', () => {
    const { t, a } = setup('wizard', 'gift')
    expect(t.look((w) => spellbooks(w, a)[0]!.extra.map((e) => e.spell))).toEqual(['action.cure-everything'])
  })
  it('change-night: a haunted sleep heals half, and only once', () => {
    const t = new Table(content)
    const a = t.hero(hero('cleric', 3))
    t.edit((w) => { w.creature(a).damage = 9; for (const f of ['feature.haunted', 'feature.injured']) w.applyFeature(a, f, { source: a }) })
    t.do({ type: 'rest', creatures: [a] })
    expect([t.state.creatures[a]!.damage, t.has(a, 'feature.injured'), t.has(a, 'feature.haunted')]).toEqual([5, true, false])
    t.do({ type: 'rest', creatures: [a] })
    expect([t.state.creatures[a]!.damage, t.has(a, 'feature.injured')]).toEqual([0, false])
  })
})
