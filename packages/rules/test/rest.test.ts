// What a night gives back, and how a game changes it: for everybody, or for one creature.
import { describe, expect, it } from 'vitest'
import { defineHandler, rest, type Night, type RestOptions } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const content = contentOf(pack('nights', [
  ...definitions,
  { id: 'feature.curse', name: 'Curse', kind: 'condition', tags: ['lasting'] },
  { id: 'feature.bruise', name: 'Bruise', kind: 'condition' },
  { id: 'feature.sleepless', name: 'Sleepless', kind: 'condition', on: { 'rest.before': { handler: 'half-a-night' } } },
  { id: 'feature.dreamer', name: 'Dreamer', kind: 'feat', on: { rest: { handler: 'dream' } } },
  { id: 'feature.dream', name: 'Dream', kind: 'spell-effect' },
], [
  ...handlers,
  defineHandler({ name: 'half-a-night', on: 'rest.before', doc: 'Heals half.', run(ctx, night) { night.hp = Math.floor(night.hp / 2); night.ends = night.ends.filter((f) => f !== 'feature.bruise') } }),
  defineHandler({ name: 'dream', on: 'rest', doc: 'A dream stays.', run(ctx) { ctx.applyFeature(ctx.self, 'feature.dream', { source: ctx.self, duration: 'rest' }) } }),
]))
const wounded = (...feats: string[]) => {
  const t = new Table(content)
  const mira = t.hero(soldier('Mira', { classes: [{ id: 'class.soldier', level: 3, choices: { trick: ['feature.trick-a'] } }], feats }))
  t.edit((w) => {
    const c = w.creature(mira)
    Object.assign(c, { damage: 14, temporary: 3, abilityDamage: { str: 5, dex: 2 }, negativeLevels: 1 })
    for (const feature of ['feature.shaky', 'feature.curse', 'feature.bruise']) w.applyFeature(mira, feature, { source: mira })
  })
  const c = () => t.state.creatures[mira]!
  return { t, mira, c, night: (options?: RestOptions) => t.edit((w) => rest(w, [mira], options)) }
}

describe('a night', () => {
  it('heals everything: wounds, ability damage, lost levels and conditions, but no curse', () => {
    const { t, mira, c } = wounded()
    const before = t.state.clock
    t.do({ type: 'rest', creatures: [mira] })
    expect([c().damage, c().temporary, c().negativeLevels, c().abilityDamage]).toEqual([0, 0, 0, {}])
    expect(['feature.shaky', 'feature.bruise', 'feature.curse'].map((f) => t.has(mira, f))).toEqual([false, false, true])
    // Eight hours, ten rounds a minute.
    expect(t.state.clock - before).toBe(4800)
  })
  it('gives nothing back to whoever has not eaten, but the time goes by and what ails them stays', () => {
    const { t, mira, c, night } = wounded()
    const before = t.state.clock
    night({ hungry: [mira] })
    expect([c().damage, c().negativeLevels, c().abilityDamage]).toEqual([14, 1, { str: 5, dex: 2 }])
    expect(['feature.shaky', 'feature.bruise', 'feature.curse'].map((f) => t.has(mira, f))).toEqual([true, true, true])
    expect(t.state.clock - before).toBe(4800)
  })
  it('gets somebody up who lies there dying, and wakes nobody who is dead', () => {
    const { t, mira, c, night } = wounded()
    t.edit((w) => { Object.assign(w.creature(mira), { damage: 0, temporary: 0 }); w.damage({ target: mira, source: mira, parts: [{ amount: w.stat(mira, 'hp').total + 2, type: 'fire', label: 'x' }] }) })
    expect(t.has(mira, 'feature.dying')).toBe(true)
    night()
    expect([t.has(mira, 'feature.dying'), c().damage]).toEqual([false, 0])
    t.edit((w) => { w.creature(mira).dead = true; w.creature(mira).damage = 50 })
    night()
    expect([c().dead, c().damage]).toEqual([true, 50])
  })
  it('gives the strength back to somebody who has collapsed', () => {
    const { t, mira, night } = wounded()
    t.edit((w) => w.abilityDamage(mira, 'str', 16, mira))
    expect(t.has(mira, 'feature.collapsed')).toBe(true)
    night()
    expect(t.has(mira, 'feature.collapsed')).toBe(false)
  })
  it('by the rulebook heals 1 hit point per level and 1 point of each ability', () => {
    const { t, mira, c } = wounded()
    t.edit((w) => { w.creature(mira).negativeLevels = 0 })
    t.do({ type: 'rest', creatures: [mira], heals: 'rulebook' })
    expect([c().damage, c().abilityDamage]).toEqual([14 - 3, { str: 4, dex: 1 }])
    expect(t.has(mira, 'feature.shaky')).toBe(true)
  })
})

describe('a night that is cut short', () => {
  it('gives back as much as the hours are worth, rounded down, and what ails them stays until they have slept enough', () => {
    const { t, mira, c, night } = wounded('feature.dreamer')
    t.edit((w) => w.applyFeature(mira, 'feature.trick-b', { source: mira, duration: 'rest' }))
    const before = t.state.clock
    night({ hours: 4, of: 8 })
    expect([c().damage, c().negativeLevels, c().abilityDamage]).toEqual([7, 1, { str: 3 }])
    expect(['feature.shaky', 'feature.bruise', 'feature.curse', 'feature.trick-b'].map((f) => t.has(mira, f))).toEqual([true, true, true, true])
    // It is not the morning yet.
    expect(t.has(mira, 'feature.dream')).toBe(false)
    expect(t.state.clock - before).toBe(2400)
    night({ hours: 2, of: 8 })
    expect(c().damage).toBe(6)
  })
  it('gives nothing back to whoever has not eaten', () => {
    const { mira, c, night } = wounded()
    night({ hours: 4, of: 8, hungry: [mira] })
    expect([c().damage, c().abilityDamage]).toEqual([14, { str: 5, dex: 2 }])
  })
  it('brings back a share of the spells, the lowest first, and of the daily uses', () => {
    const { t, mira, c, night } = wounded('feature.reroll')
    t.edit((w) => {
      w.creature(mira).spellbooks['class.a'] = { known: [], prepared: [{ spell: 'x', level: 2, used: true }, { spell: 'y', level: 1, used: true }, { spell: 'z', level: 1, used: false }], spent: [], copied: [], fresh: false }
      w.creature(mira).spellbooks['class.b'] = { known: [], prepared: [], spent: [0, 3, 1], copied: [], fresh: false }
      w.creature(mira).resources = { luck: 3 }
    })
    t.edit((w) => { w.creature(mira).damage = 0 })
    night({ hours: 4, of: 8 })
    const { 'class.a': a, 'class.b': b } = c().spellbooks
    expect(a!.prepared.map((p) => p.used)).toEqual([true, false, false])
    expect([b!.spent, a!.fresh]).toEqual([[0, 1, 1], false])
    expect(c().resources).toEqual({ luck: 2 })
  })
})

describe('hooks around a night', () => {
  it('a feature changes the night of whoever has it, before anything heals', () => {
    const { t, mira, c, night } = wounded()
    t.edit((w) => w.applyFeature(mira, 'feature.sleepless', { source: mira }))
    night()
    expect(c().damage).toBe(7)
    expect(['feature.shaky', 'feature.bruise', 'feature.sleepless'].map((f) => t.has(mira, f))).toEqual([false, true, false])
  })
  it('a feature does something after it', () => {
    const { t, mira, night } = wounded('feature.dreamer')
    night()
    expect(t.has(mira, 'feature.dream')).toBe(true)
  })
  it('the game has a word for each creature, before and after', () => {
    const { t, mira, c, night } = wounded()
    const seen: unknown[] = []
    night({
      before: (w, who, plan: Night) => { seen.push([who, plan.hp, plan.ability, plan.levels, w.creature(who).damage]); plan.ability = 1; plan.levels = 0; plan.ends.push('feature.curse') },
      after: (w, who) => { seen.push(w.creature(who).damage); w.temporaryHp(who, 5) },
    })
    expect(seen).toEqual([[mira, 14, 5, 1, 14], 0])
    expect([c().abilityDamage, c().negativeLevels, c().temporary, t.has(mira, 'feature.curse')]).toEqual([{ str: 4, dex: 1 }, 1, 5, false])
  })
  it('spells and daily uses can stay away', () => {
    const t = new Table(content)
    const lena = t.hero(soldier('Lena', { feats: ['feature.reroll'] }))
    const used = () => t.state.creatures[lena]!.resources
    t.edit((w) => w.spend(lena, 'luck'))
    const spent = used()
    t.edit((w) => rest(w, [lena], { before: (_, __, plan) => { plan.uses = false } }))
    expect(used()).toEqual(spent)
    t.edit((w) => rest(w, [lena]))
    expect(used()).toEqual({})
  })
  it('what would end with the night stays if a hook says so', () => {
    const { t, mira, night } = wounded()
    t.edit((w) => w.applyFeature(mira, 'feature.dream', { source: mira, duration: 'rest' }))
    night({ before: (_, __, plan) => { plan.ends = plan.ends.filter((f) => f !== 'feature.dream') } })
    expect(t.has(mira, 'feature.dream')).toBe(true)
    night()
    expect(t.has(mira, 'feature.dream')).toBe(false)
  })
})
