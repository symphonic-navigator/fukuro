// The skills of the rulebook, and what a game can make of them.
import { describe, expect, it } from 'vitest'
import { Table } from '@fukuro/rules/testing'
import { CONDENSED_SKILLS, rulesContent } from '../src/index.ts'
import { hero, heroNames, loadDefinitions, loadRules } from '../src/node.ts'

const content = loadRules()
const bare = (id: string) => id.slice('skill.'.length)

describe('the full list', () => {
  const skills = content.ofKind('skill')
  it('has the 35 skills, ten of them kinds of knowledge', () => {
    expect(skills).toHaveLength(35)
    expect(skills.filter((s) => s.tags.includes('knowledge'))).toHaveLength(10)
  })
  it('knows which need training, and in which armor gets in the way', () => {
    expect(skills.filter((s) => s.untrained === false).map((s) => bare(s.id)).sort()).toEqual(['disable-device', 'handle-animal', 'linguistics', 'profession', 'sleight-of-hand', 'spellcraft', 'use-magic-device'])
    expect(skills.filter((s) => s.untrained === 10).every((s) => s.tags.includes('knowledge'))).toBe(true)
    expect(skills.filter((s) => s.armor).map((s) => bare(s.id)).sort()).toEqual(['acrobatics', 'climb', 'disable-device', 'escape-artist', 'fly', 'ride', 'sleight-of-hand', 'stealth', 'swim'])
  })
  it('gives a halfling rogue of level 3 her numbers', () => {
    const t = new Table(content)
    const pell = t.hero(hero('rogue', 3))
    // 3 ranks, 3 for a class skill, 2 for keen senses.
    expect(t.stat(pell, 'skill.perception')).toBe(8)
    t.dice(12).do({ type: 'check', actor: pell, skill: 'perception', dc: 20 })
    expect(t.happened('check')[0]).toMatchObject({ total: 20, success: true })
    expect(t.refused({ type: 'check', actor: pell, skill: 'spellcraft', dc: 5 })).toBe('needs training in Spellcraft')
  })
  it('gives a troll the numbers of its stat block', () => {
    const t = new Table(content)
    const troll = t.monster('creature.troll')
    expect([t.stat(troll, 'skill.intimidate'), t.stat(troll, 'skill.perception')]).toEqual([9 - 2, 9 - 1])
  })
})

describe('the condensed list', () => {
  const short = rulesContent(loadDefinitions(), CONDENSED_SKILLS)
  it('has ten skills, and every old one is part of one of them or gone', () => {
    expect(short.ofKind('skill').map((s) => bare(s.id)).sort()).toEqual(['acrobatics', 'athletics', 'lore', 'perception', 'persuasion', 'sense-motive', 'sorcery', 'stealth', 'thievery', 'wilderness'])
    // Of the merged skill it has to be said again that whoever talks rolls for it.
    expect(short.skill('bluff')!.tags).toContain('talking')
    const gone = content.ofKind('skill').map((s) => bare(s.id)).filter((name) => !short.skill(name))
    expect(gone.sort()).toEqual(['appraise', 'craft', 'perform', 'profession'])
  })
  it('works with all heroes and monsters as they are', () => {
    const t = new Table(short)
    for (const kind of heroNames()) {
      const id = t.hero(hero(kind, 5))
      for (const skill of short.ofKind('skill')) expect(Number.isFinite(t.stat(id, skill.id))).toBe(true)
    }
    const brana = t.hero(hero('fighter', 1))
    expect(t.stat(brana, 'skill.athletics')).toBe(t.stat(brana, 'skill.climb'))
  })
  it('the better of two halves counts', () => {
    const t = new Table(short)
    const pell = t.hero({ ...hero('rogue', 3), equipment: [], skills: { 'escape-artist': 3, acrobatics: 1 } })
    // 3 ranks, dexterity 19, class skill, and 2 for sure feet.
    expect(t.stat(pell, 'skill.acrobatics')).toBe(3 + 4 + 3 + 2)
  })
})
