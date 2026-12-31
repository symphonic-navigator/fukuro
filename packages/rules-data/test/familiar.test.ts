// The familiar of a wizard at levels 1 to 5. The numbers are those of the Core Rulebook and the Bestiary.
import { describe, expect, it } from 'vitest'
import { petOf, previewAttack, rest, type AnyCommand, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { loadRules } from '../src/node.ts'

const content = loadRules()
const SCHOOL = { school: ['feature.universalist'] }
const wizard = (level: number, familiar: string | null, more: Partial<HeroSpec> = {}): HeroSpec => ({
  name: 'Odile', ancestry: 'ancestry.human', scores: { str: 10, dex: 12, con: 14, int: 16, wis: 10, cha: 10 },
  classes: [{ id: 'class.wizard', level, choices: { ...SCHOOL, 'arcane-bond': [familiar ? `feature.familiar-${familiar}` : 'feature.bonded-object'] } }], ...more,
})
const withFamiliar = (level: number, familiar: string, more: Partial<HeroSpec> = {}) => {
  const t = new Table(content)
  const id = t.hero(wizard(level, familiar, more))
  return { t, id, pet: petOf(t.state, id, 'familiar')!.id }
}
const alone = (level: number, more: Partial<HeroSpec> = {}) => { const t = new Table(content); return { t, id: t.hero(wizard(level, null, more)) } }

describe('What the master has of it', () => {
  it.each([['cat', 'skill.stealth', 3], ['hawk', 'skill.perception', 5], ['raven', 'skill.appraise', 3], ['viper', 'skill.bluff', 3], ['rat', 'save.fort', 2], ['weasel', 'save.ref', 2], ['toad', 'hp', 3]] as const)('%s: %s +%i', (familiar, stat, by) => {
    // The hawk: 3 of its own, and 2 because it is a familiar.
    const [a, b] = [withFamiliar(3, familiar), alone(3)]
    expect(a.t.stat(a.id, stat) - b.t.stat(b.id, stat)).toBe(by)
  })
  it('Alertness, as long as it lives', () => {
    const [{ t, id, pet }, b] = [withFamiliar(1, 'cat'), alone(1)]
    const more = () => ['skill.perception', 'skill.sense-motive', 'skill.stealth'].map((s) => t.stat(id, s) - b.t.stat(b.id, s))
    expect(more()).toEqual([2, 2, 3])
    t.edit((w) => { w.creature(pet).dead = true; w.touch() })
    expect(more()).toEqual([0, 0, 0])
  })
  it('it is back after a night, and goes with whoever takes an object instead', () => {
    const { t, id, pet } = withFamiliar(1, 'rat')
    t.edit((w) => { w.creature(pet).dead = true; w.touch(); rest(w, [id]) })
    expect(petOf(t.state, id, 'familiar')).toMatchObject({ dead: false, damage: 0 })
  })
})

describe('The familiar itself', () => {
  it.each([[1, 1, 6], [2, 1, 6], [3, 2, 7], [4, 2, 7], [5, 3, 8]] as const)('level %i: armor +%i, Intelligence %i, half the hit points, attack and saves of its master', (level, armor, int) => {
    const { t, id, pet } = withFamiliar(level, 'cat')
    const base = (who: string, s: string) => t.look((w) => w.value(`base.${s}`, undefined, {}, who))
    expect([t.stat(pet, 'ac'), t.stat(pet, 'score.int'), t.stat(pet, 'hp'), t.stat(pet, 'bab')]).toEqual([10 + 2 + 2 + armor, int, Math.floor(t.stat(id, 'hp') / 2), t.stat(id, 'bab')])
    expect(['fort', 'ref', 'will'].map((s) => base(pet, s))).toEqual([2, 2, Math.max(0, base(id, 'will'))])
  })
  it.each([['cat', { perception: 5, stealth: 14 }], ['hawk', { perception: 14 }], ['rat', { stealth: 18 }], ['raven', { perception: 5 }], ['toad', { perception: 5, stealth: 21 }], ['viper', { perception: 9, stealth: 15 }], ['weasel', { acrobatics: 10, stealth: 14 }]] as const)('%s: the skills of the Bestiary', (familiar, skills) => {
    const { t, pet } = withFamiliar(1, familiar)
    expect(Object.fromEntries(Object.keys(skills).map((s) => [s, t.stat(pet, `skill.${s}`)]))).toEqual(skills)
  })
  it('knows what its master has learned', () => {
    const { t, pet } = withFamiliar(3, 'raven', { skills: { 'knowledge-arcana': 3, stealth: 1 } })
    // Three ranks, and Intelligence 7. It is no class skill of a raven.
    expect(t.stat(pet, 'skill.knowledge-arcana')).toBe(3 - 2)
  })
  it('gets out of the way of nearly everything', () => {
    const { t, pet } = withFamiliar(1, 'weasel')
    expect(t.look((w) => [w.rule(pet, 'evasion'), w.rule(pet, 'improved-evasion')])).toEqual([true, true])
  })
  it('bites with Dexterity', () => {
    const { t, pet } = withFamiliar(1, 'viper')
    // Dexterity 17 and tiny.
    const orc = t.monster('creature.orc')
    t.fight({ [pet]: [1, 1], [orc]: [2, 1] }).turnOf(pet)
    expect(t.look((w) => previewAttack(w, { attacker: pet, target: orc, slot: { weapon: 'natural:0', label: '', penalty: 0, offHand: false } }).bonus)).toBe(2 + 3)
  })
})

describe('In a fight', () => {
  it('keeps out of it, until it is told to come along', () => {
    const { t, pet } = withFamiliar(1, 'cat')
    const out = () => t.look((w) => w.rule(pet, 'keeps-out'))
    expect(out()).toBe(true)
    t.do({ type: 'use', actor: pet, action: 'action.into-the-fray' })
    expect(out()).toBe(false)
    t.do({ type: 'use', actor: pet, action: 'action.into-the-fray' })
    expect(out()).toBe(true)
  })
  const touching = (level: number, spell = 'action.touch-of-fatigue') => {
    const { t, id, pet } = withFamiliar(level, 'cat', { spells: { 'class.wizard': { known: [spell], prepared: [{ level: 0, spell }] } } } as Partial<HeroSpec>)
    const orc = t.monster('creature.orc')
    t.fight({ [id]: [1, 1], [pet]: [6, 6], [orc]: [7, 6] }).turnOf(id)
    return { t, id, pet, orc, command: { type: 'cast', actor: id, book: 'class.wizard', spell, level: 0, targets: [orc!] } satisfies AnyCommand }
  }
  it('carries the touch of its master from level 3 on', () => {
    const [two, three] = [touching(2), touching(3)]
    expect(two.t.refused(two.command)).toContain('out of range')
    three.t.do(three.command)
    expect(three.t.happened('cast')).toHaveLength(1)
  })
  it('carries nothing while it cannot act', () => {
    const it = touching(3)
    it.t.edit((w) => { w.applyFeature(it.pet, 'feature.paralyzed', { source: it.pet, ends: [] }) })
    expect(it.t.refused(it.command)).toContain('out of range')
  })
})
