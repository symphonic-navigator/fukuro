// What somebody did before the game began, what a list is sorted by, and all levels of a class.
import { describe, expect, it } from 'vitest'
import { heroKinds, isOpen, lastingPicks, makeHero, outlook, type Making } from '@fukuro/rules'
import { sortOut } from '../../rules/src/aside.ts'
import { Table } from '@fukuro/rules/testing'
import { rulesContent } from '../src/index.ts'
import { loadDefinitions, loadRules } from '../src/node.ts'

const content = loadRules()
const fighter = heroKinds(content).find((k) => k.id === 'hero-kind.fighter')!
const wizard = heroKinds(content).find((k) => k.id === 'hero-kind.wizard')!
const human: Making = { name: 'Mira', ancestry: 'ancestry.human' }

describe('backgrounds', () => {
  const stat = (background: string | undefined, name: string) => {
    const t = new Table(content)
    return t.stat(t.hero(makeHero(content, fighter, { ...human, picks: { skills: {} }, ...(background ? { background: `background.${background}` } : {}) }).spec), name)
  }
  it('give what the traits of the rulebook give: 1 on a few skills, and a little on top', () => {
    for (const [background, name, more] of [['fisher', 'skill.swim', 1], ['farmhand', 'save.fort', 1], ['hunter', 'initiative', 1], ['altar-child', 'save.will', 1], ['street-child', 'save.ref', 1], ['scribe', 'skill.knowledge-arcana', 1], ['fisher', 'skill.climb', 0]] as const) {
      expect(stat(background, name) - stat(undefined, name), `${background}: ${name}`).toBe(more)
    }
  })
  it('all do something, and say it', () => {
    const all = content.ofKind('background')
    expect(all).toHaveLength(9)
    for (const it of all) for (const f of it.features) {
      const { kind, text, modifiers } = content.feature(f)
      expect([kind, modifiers.length >= 3], it.id).toEqual(['background', true])
      for (const { stat: on } of modifiers) if (on.startsWith('skill.')) expect(text, it.id).toContain(content.skill(on)!.name)
    }
  })
  it('one that is gone from the game takes nothing with it but its gift', () => {
    const t = new Table(content)
    const id = t.hero(makeHero(content, fighter, { ...human, background: 'background.fisher' }).spec)
    expect(t.state.creatures[id]!.background).toBe('background.fisher')
    const before = t.stat(id, 'skill.swim')
    const less = rulesContent(loadDefinitions().filter(({ data }) => !(data as { id: string }).id.endsWith('fisher')))
    const { state } = t
    for (const [key, it] of Object.entries(state.instances)) if (it.feature === 'feature.background-fisher') delete state.instances[key]
    expect(sortOut(state, less)).toMatchObject({ lost: [], gone: ['background.fisher'] })
    expect(new Table(less, state).stat(id, 'skill.swim')).toBe(before - 1)
  })
})
describe('lists to choose from', () => {
  it('every feat, spell and skill has its place and its sign', () => {
    const all = [...content.ofKind('feature').filter((f) => f.kind === 'feat'), ...content.ofKind('action').filter((a) => a.spell), ...content.ofKind('skill')]
    for (const it of all) expect([it.id, it.shelf !== undefined, it.glyph !== undefined]).toEqual([it.id, true, true])
  })
})
describe('all levels of a class', () => {
  const names = (cls: string, level: number, archetypes: string[] = []) => outlook(content, `class.${cls}`, archetypes).filter((s) => s.level === level && !s.out).map((s) => s.name)
  it('are those of the rulebook', () => {
    expect(names('fighter', 7)).toEqual(['Armor Training 2', 'Feat'])
    expect(names('fighter', 20)).toEqual(['Combat Feat', 'Weapon Mastery', 'Ability +1'])
    expect(names('rogue', 19)).toEqual(['Sneak Attack 10d6', 'Feat'])
    expect(names('cleric', 17)).toEqual(['Channel Energy 9d6', 'Spells of level 9', 'Feat'])
    expect(names('wizard', 5)).toEqual(['Magic Feat', 'Spells of level 3', 'Feat'])
    // Eleven combat feats, as in the table.
    expect(outlook(content, 'class.fighter').filter((s) => s.name === 'Combat Feat')).toHaveLength(11)
  })
  it('an archetype takes the place of what it replaces, up to the last level', () => {
    expect(names('fighter', 7, ['archetype.two-handed-fighter'])).toEqual(['Backswing', 'Feat'])
    expect(names('fighter', 9, ['archetype.two-handed-fighter'])).toEqual(['Two-Handed Training +2', 'Feat'])
    expect(names('fighter', 19, ['archetype.two-handed-fighter'])).toEqual(['Devastating Blow', 'Feat'])
  })
})
describe('making a hero step by step', () => {
  it('leaves everything open that nobody has said', () => {
    const { open, spec } = makeHero(content, wizard, { ...human, favored: null, picks: { feats: [], choices: { 'class.wizard': { school: [] } }, skills: {}, spells: { 'class.wizard': { known: [], prepared: [] } } } })
    const left = lastingPicks(open)
    // 3 spells and the bonus of Intelligence 18, no cantrips and nothing for the day.
    expect([left.feats, left.favored, left.choices.length, left.spells]).toEqual([2, 1, 1, [{ book: 'class.wizard', kind: 'known', level: 1, count: 7, upTo: true }]])
    expect(isOpen(left)).toBe(true)
    expect(spec.feats).toEqual([])
  })
  it('knows archetypes', () => {
    const { spec, faults } = makeHero(content, fighter, { ...human, archetypes: ['archetype.two-handed-fighter'] })
    expect([spec.classes[0]!.archetypes, faults]).toEqual([['archetype.two-handed-fighter'], []])
  })
})
