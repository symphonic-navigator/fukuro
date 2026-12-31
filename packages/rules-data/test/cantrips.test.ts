// Cantrips and orisons beyond the first six. The numbers are those of the rulebook.
import { describe, expect, it } from 'vitest'
import { castable, chargeHurdle, mainWeapon, partnersIn, previewAttack, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
/** A caster at (2,2), an enemy that can take a lot, and a fighter out of the way. */
function scene(who: string | HeroSpec, enemy = 'creature.orc', at: [number, number] = [4, 2]) {
  const t = new Table(content)
  const [a, b, friend] = [t.hero(typeof who === 'string' ? hero(who, 1) : who), t.monster(enemy), t.hero({ ...hero('fighter', 1), name: 'F' })]
  t.edit((w) => { w.creature(b).damage = -200 })
  t.fight({ [a]: [2, 2], [b]: at, [friend]: [2, 3] }).turnOf(a)
  const cast = (spell: string, targets?: string[], place?: [number, number]) => t.do({ type: 'cast', actor: a, book: Object.keys(t.state.creatures[a]!.spellbooks)[0]!, spell: `action.${spell}`, level: 0, ...(targets ? { targets } : {}), ...(place ? { at: { x: place[0], y: place[1], layer: 0 } } : {}) })
  const left = (id: string, feature: string) => Object.values(t.state.instances).find((i) => i.feature === `feature.${feature}` && i.bearer.id === id)?.ends
  return { t, a, b, friend, cast, left }
}

describe('who has them', () => {
  const of = (kind: string) => { const { t, a } = scene(kind); return t.look((w) => castable(w, a)).filter((o) => o.level === 0).map((o) => o.spell.slice(7)).sort() }
  const ARCANE = ['acid-splash', 'daze', 'disrupt-undead', 'flare', 'jolt', 'light', 'ray-of-frost', 'resistance', 'sotto-voce', 'touch-of-fatigue']
  it('wizards and sorcerers', () => { expect(of('wizard')).toEqual(ARCANE); expect(of('sorcerer')).toEqual(ARCANE) })
  it('bards', () => { expect(of('bard')).toEqual(['daze', 'flare', 'light', 'lullaby', 'resistance', 'unwitting-ally']) })
  it('clerics', () => { expect(of('cleric')).toEqual(['enhanced-diplomacy', 'guidance', 'light', 'resistance', 'sotto-voce', 'stabilize', 'vigor', 'virtue']) })
})

describe('those that hurt', () => {
  it.each([['acid-splash', 'acid'], ['jolt', 'electricity']])('%s: a ranged touch, 1d3 %s', (spell, type) => {
    const { t, b, cast } = scene('wizard')
    t.dice(15, 3)
    cast(spell, [b])
    expect(t.happened('damage')).toMatchObject([{ target: b, amount: 3, parts: [{ type }] }])
  })
  it('Acid Splash asks nothing of spell resistance, Jolt does', () => {
    expect(['acid-splash', 'jolt'].map((s) => content.action(`action.${s}`).spell!.resistance)).toEqual([false, true])
  })
  it('Disrupt Undead: 1d6 for the undead, and nobody else', () => {
    const { t, b, cast } = scene('wizard', 'creature.zombie')
    t.dice(15, 6)
    cast('disrupt-undead', [b])
    expect(t.happened('damage')).toMatchObject([{ target: b, amount: 6 }])
    const orc = scene('wizard')
    expect(() => orc.cast('disrupt-undead', [orc.b])).toThrow()
  })
})

describe('those that hinder', () => {
  it('Flare: dazzled for a minute, -1 on attacks and Perception. A save, or being blind already, helps', () => {
    const { t, a, b, cast, left } = scene('bard')
    const before = [t.stat(b, 'attack'), t.stat(b, 'skill.perception')]
    t.dice(20)
    cast('flare', [b])
    expect(t.has(b, 'feature.dazzled')).toBe(false)
    t.turnOf(a).dice(1)
    cast('flare', [b])
    expect([t.stat(b, 'attack'), t.stat(b, 'skill.perception')]).toEqual(before.map((n) => n! - 1))
    expect(left(b, 'dazzled')).toEqual([{ on: 'rounds', left: 10, creature: a }])
    const blind = scene('bard')
    blind.t.edit((w) => w.applyFeature(blind.b, 'feature.blinded', { source: blind.a }))
    blind.t.dice(1)
    blind.cast('flare', [blind.b])
    expect(blind.t.has(blind.b, 'feature.dazzled')).toBe(false)
  })
  it('Touch of Fatigue: -2 Strength and Dexterity and no charging, for a round per level', () => {
    const { t, a, b, cast, left } = scene('wizard', 'creature.orc', [3, 2])
    const before = [t.stat(b, 'score.str'), t.stat(b, 'score.dex')]
    t.dice(15, 1)
    cast('touch-of-fatigue', [b])
    expect([t.stat(b, 'score.str'), t.stat(b, 'score.dex')]).toEqual(before.map((n) => n! - 2))
    expect(left(b, 'fatigued')).toEqual([{ on: 'rounds', left: 1, creature: a }])
    t.turnOf(b)
    expect(t.look((w) => chargeHurdle(w, b))).toBe('cannot charge now')
  })
  it('Touch of Fatigue does nothing to the tired and to the undead', () => {
    const { t, a, b, cast, left } = scene('wizard', 'creature.orc', [3, 2])
    t.edit((w) => w.applyFeature(b, 'feature.fatigued', { source: b, duration: 'rest' }))
    t.dice(15, 1)
    cast('touch-of-fatigue', [b])
    expect(left(b, 'fatigued')).toEqual([{ on: 'rest' }])
    const dead = scene('wizard', 'creature.zombie', [3, 2])
    dead.t.dice(15, 1)
    dead.cast('touch-of-fatigue', [dead.b])
    expect(dead.t.has(dead.b, 'feature.fatigued')).toBe(false)
    expect(a).toBeTruthy()
  })
  it('Sotto Voce: shaken for a round, but only humanoids with up to 4 hit dice', () => {
    const { t, a, b, cast, left } = scene('cleric')
    t.dice(1)
    cast('sotto-voce', [b])
    expect(left(b, 'shaken')).toEqual([{ on: 'rounds', left: 1, creature: a }])
    const troll = scene('cleric', 'creature.troll')
    expect(() => troll.cast('sotto-voce', [troll.b])).toThrow(/only affect/)
  })
  it('Lullaby: drowsy ears, -5 on Perception, and -2 on Will against sleep alone', () => {
    const { t, a, b, cast, left } = scene('bard', 'creature.orc', [8, 2])
    const read = () => [t.stat(b, 'skill.perception'), t.stat(b, 'save.will', { tags: ['sleep'] }), t.stat(b, 'save.will')]
    const before = read()
    t.dice(1)
    cast('lullaby', undefined, [8, 3])
    expect(read()).toEqual([before[0]! - 5, before[1]! - 2, before[2]])
    // Level 1: the round after the song has stopped still counts, so that Sleep can follow it.
    expect(left(b, 'drowsy')).toEqual([{ on: 'rounds', left: 2, creature: a }])
  })
  it('Unwitting Ally: an enemy flanks with us, and not with its own friends', () => {
    const { t, a, b, friend, cast } = scene('bard', 'creature.orc', [6, 2])
    const other = t.monster('creature.orc')
    // friend, other, b in one line: b stands behind its own friend.
    t.edit((w) => { Object.assign(w.state.encounter!.positions, { [friend]: { x: 4, y: 2, layer: 0 }, [other]: { x: 5, y: 2, layer: 0 } }) })
    const flanks = (x: string, y: string) => t.look((w) => previewAttack(w, { attacker: x, target: y, slot: { weapon: mainWeapon(w, x), label: 'x', penalty: 0, offHand: false } }).tags.includes('flanking'))
    expect(flanks(friend, other)).toBe(false)
    t.dice(1)
    cast('unwitting-ally', [b])
    expect(flanks(friend, other)).toBe(true)
    expect(t.look((w) => partnersIn(w, friend, other))).toEqual([b])
    t.edit((w) => { w.state.encounter!.positions[other] = { x: 4, y: 3, layer: 0 }; w.state.encounter!.positions[friend] = { x: 5, y: 3, layer: 0 }; w.state.encounter!.positions[b] = { x: 6, y: 3, layer: 0 } })
    expect([flanks(b, friend), flanks(other, friend)]).toEqual([false, false])
    t.edit((w) => w.removeFeature(b, 'feature.unwitting-ally', 'over'))
    expect([flanks(b, friend), flanks(other, friend)]).toEqual([true, true])
    expect(a).toBeTruthy()
  })
})

describe('those that help', () => {
  const extra = (t: Table, id: string) => t.state.creatures[id]!.temporary
  it('Virtue: one temporary hit point for a minute, and no more with a second one', () => {
    const { t, a, friend, cast, left } = scene('cleric')
    cast('virtue', [friend])
    expect([extra(t, friend), left(friend, 'virtue')]).toEqual([1, [{ on: 'rounds', left: 10, creature: a }]])
    t.turnOf(a)
    cast('virtue', [friend])
    expect(extra(t, friend)).toBe(1)
    t.edit((w) => w.removeFeature(friend, 'feature.virtue', 'over'))
    expect(extra(t, friend)).toBe(0)
  })
  it('Virtue ends with its hit point, and can then be given again', () => {
    const { t, a, b, friend, cast } = scene('cleric')
    cast('virtue', [friend])
    const hp = t.hp(friend)
    t.edit((w) => w.damage({ target: friend, source: b, parts: [{ amount: 3, type: 'fire', label: 'x' }] }))
    expect([t.hp(friend), t.has(friend, 'feature.virtue')]).toEqual([hp - 2, false])
    t.turnOf(a)
    cast('virtue', [friend])
    expect(extra(t, friend)).toBe(1)
  })
  it('Virtue takes nothing away that came from somewhere else', () => {
    const { t, friend, cast } = scene('cleric')
    t.edit((w) => w.temporaryHp(friend, 5))
    cast('virtue', [friend])
    t.edit((w) => w.removeFeature(friend, 'feature.virtue', 'over'))
    expect(extra(t, friend)).toBe(5)
  })
  it('Vigor: +1 on one damage roll in melee', () => {
    const { t, b, friend, cast } = scene('cleric', 'creature.orc', [3, 3])
    const damage = (ranged = false) => t.stat(friend, 'damage.weapon', { tags: [ranged ? 'ranged' : 'melee'] })
    const before = [damage(), damage(true)]
    cast('vigor', [friend])
    expect([damage(), damage(true)]).toEqual([before[0]! + 1, before[1]])
    t.turnOf(friend).dice(2).do({ type: 'attack', actor: friend, target: b })
    expect(t.has(friend, 'feature.vigor')).toBe(true)
    t.turnOf(friend).dice(18, 1, 1).do({ type: 'attack', actor: friend, target: b })
    expect(t.happened('damage')).toHaveLength(1)
    expect(t.has(friend, 'feature.vigor')).toBe(false)
  })
  it('Enhanced Diplomacy: +2 on one Diplomacy or Intimidate check', () => {
    const { t, friend, cast } = scene('cleric')
    const read = () => ['diplomacy', 'intimidate', 'bluff'].map((s) => t.stat(friend, `skill.${s}`))
    const before = read()
    cast('enhanced-diplomacy', [friend])
    expect(read()).toEqual([before[0]! + 2, before[1]! + 2, before[2]])
    t.dice(10, 10).edit((w) => { w.skillCheck(friend, 'skill.bluff', 10) })
    expect(t.has(friend, 'feature.enhanced-diplomacy')).toBe(true)
    t.edit((w) => { w.skillCheck(friend, 'skill.diplomacy', 10) })
    expect(t.has(friend, 'feature.enhanced-diplomacy')).toBe(false)
  })
})
