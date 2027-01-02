// What a feature comes to for one hero. The numbers are those of the Core Rulebook.
import { describe, expect, it } from 'vitest'
import { FEATURE_KINDS, leansOnHero, comesTo, comesToWords, type Feature, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { rulesContent } from '../src/index.ts'
import { loadDefinitions, loadRules } from '../src/node.ts'

const content = loadRules()
const TENS = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
/** A dwarf, so that no free score goes anywhere: Constitution and Wisdom +2, Charisma -2. */
const who = (cls: string, level: number, scores: Partial<typeof TENS> = {}, more: Partial<HeroSpec> = {}): HeroSpec => ({ name: 'X', ancestry: 'ancestry.dwarf', scores: { ...TENS, ...scores }, classes: [{ id: `class.${cls}`, level }], ...more })
function says(spec: HeroSpec, pick: string, rules = content): string | null {
  const t = new Table(rules)
  const id = t.hero(spec)
  return t.look((w) => comesToWords(comesTo(w, id, `feature.${pick}`)))
}

describe('what a feat comes to for somebody', () => {
  it('Combat Reflexes: as many attacks of opportunity more as the Dexterity bonus, and never fewer', () => {
    expect(says(who('fighter', 1, { dex: 15 }), 'combat-reflexes')).toBe('+2 attacks of opportunity per round, from Dexterity bonus +2')
    expect(says(who('fighter', 1, { dex: 12 }), 'combat-reflexes')).toBe('+1 attack of opportunity per round, from Dexterity bonus +1')
    expect(says(who('fighter', 1, { dex: 8 }), 'combat-reflexes')).toBe('+0 attacks of opportunity per round, from Dexterity bonus -1')
  })
  it('is the same whether they have it already or only look at it', () => {
    expect(says(who('fighter', 1, { dex: 15 }, { feats: ['feature.combat-reflexes'] }), 'combat-reflexes')).toBe(says(who('fighter', 1, { dex: 15 }), 'combat-reflexes'))
  })
  it('Toughness: 3 hit points, and one for each level beyond the third', () => {
    expect(says(who('fighter', 2), 'toughness')).toBe('+3 hit points, from level 2')
    expect(says(who('fighter', 5), 'toughness')).toBe('+5 hit points, from level 5')
  })
  it('Power Attack is told by what it switches on', () => {
    expect(says(who('fighter', 4, { str: 14 }), 'power-attack')).toBe('-2 on combat maneuvers, melee: -2 on attack rolls and +4 damage, melee and two-handed: +6 damage, melee and off-hand: +2 damage, from base attack bonus +4')
  })
  it('Weapon Finesse: one bonus in place of the other', () => {
    expect(says(who('rogue', 1, { str: 8, dex: 16 }), 'weapon-finesse')).toBe('Dexterity bonus +3 in place of Strength bonus -1')
  })
  it('Skill Focus counts ranks, as soon as it is said for what', () => {
    expect(says(who('rogue', 1), 'skill-focus')).toBeNull()
    expect(says(who('rogue', 2, {}, { skills: { stealth: 2 } }), 'skill-focus:skill.stealth')).toBe('+3 on Stealth, from 2 ranks')
  })
  it('says nothing where nothing depends on them', () => {
    expect(says(who('fighter', 1), 'dodge')).toBeNull()
    expect(says(who('fighter', 1), 'weapon-focus:item.longsword')).toBeNull()
  })
  it('Turn Undead: the DC by half the level of the cleric and Charisma', () => {
    // 10, half of 4, and Charisma 16 - 2 = 14.
    expect(says(who('cleric', 4, { cha: 16 }), 'turn-undead')).toBe('save DC 14, from level for channeling 4 and Charisma bonus +2')
  })
})

describe('what a class brings', () => {
  it('Sneak Attack: one die for each two levels', () => {
    expect(says(who('rogue', 1), 'sneak-attack')).toBe('1d6 damage, from Rogue level 1')
    expect(says(who('rogue', 5), 'sneak-attack')).toBe('3d6 damage, from Rogue level 5')
  })
  it('a domain: how often a day, and what its bolt does', () => {
    // Wisdom 14 + 2 = 16.
    expect(says(who('cleric', 4, { wis: 14 }), 'fire-domain')).toBe('Fire Bolt: 6 times a day, from Wisdom bonus +3; Fire Bolt: 1d6+2 damage, from Cleric level 4')
  })
  it('what an ability lends to a friend goes along', () => {
    expect(says(who('cleric', 4, { wis: 14 }), 'good-domain')).toContain('Touch of Good: +2 on attack rolls, +2 on all saves, +2 on skills and +2 on ability checks, from Cleric level 4')
  })
  it('Sun Domain: one point for each level of the cleric', () => {
    expect(says(who('cleric', 3), 'sun-domain')).toBe('+3 damage against the undead with channeled energy, from Cleric level 3')
  })
  it('songs are counted in rounds', () => {
    // 4, Charisma 16 - 2 = 14, and 2 for each of two levels beyond the first.
    expect(says(who('bard', 3, { cha: 16 }), 'bardic-performance')).toBe('10 rounds a day, from Bard level 3 and Charisma bonus +2')
  })
  it('what is not there yet is not promised', () => {
    const later = rulesContent([...loadDefinitions(), { source: 'scaly.yaml', data: { id: 'feature.scaly', name: 'Scaly', kind: 'class-feature', modifiers: [{ stat: 'resist.acid', value: 5, when: { 'at-least': ['class.sorcerer', 3] } }] } }])
    expect(says(who('sorcerer', 1), 'scaly', later) ?? '').not.toContain('resistance')
    expect(says(who('sorcerer', 3), 'scaly', later)).toContain('+5 resistance to acid')
  })
  it('leaves the game as it was', () => {
    const t = new Table(content)
    const id = t.hero(who('fighter', 1, { dex: 15 }))
    const before = JSON.stringify(t.state)
    t.look((w) => comesTo(w, id, 'feature.combat-reflexes'))
    expect(JSON.stringify(t.state)).toBe(before)
  })
})

describe('everything somebody can learn', () => {
  const KINDS: readonly (typeof FEATURE_KINDS)[number][] = ['feat', 'class-feature', 'racial-trait', 'background', 'choice']
  const all = content.ofKind('feature').filter((f: Feature) => KINDS.includes(f.kind) && leansOnHero(content, f.id))
  it('is told wherever a value leans on the hero', () => {
    expect(all.length).toBeGreaterThan(60)
    const t = new Table(content)
    // Of every class enough levels, so that each value is there.
    const id = t.hero({ name: 'X', ancestry: 'ancestry.human', scores: { ...TENS, dex: 14, int: 14, wis: 14, cha: 14 }, classes: [] })
    t.edit((w) => { w.creature(id).progressions = ['fighter', 'rogue', 'cleric', 'wizard', 'sorcerer', 'bard', 'ranger'].map((c) => ({ id: `class.${c}`, level: 5, archetypes: [], choices: {} })); w.touch() })
    const silent = all.filter((f) => { const pick = f.tags.includes('needs-skill') ? `${f.id}:skill.stealth` : f.id; return t.look((w) => comesTo(w, id, pick)).length === 0 })
    expect(silent.map((f) => f.id)).toEqual([])
  })
})
