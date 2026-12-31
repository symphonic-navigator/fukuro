// Clerics who channel negative energy. Numbers from the Core Rulebook.
import { describe, expect, it } from 'vitest'
import { actionsOf, buildFaults, castable, loadGame, openPicks, saveGame, spellbooks, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const cleric = (alignment: HeroSpec['alignment'], level = 3, choices: Record<string, string[]> = {}, more: Partial<HeroSpec> = {}): HeroSpec =>
  ({ name: 'C', ancestry: 'ancestry.human', alignment, scores: { str: 10, dex: 10, con: 10, int: 10, wis: 14, cha: 14 }, classes: [{ id: 'class.cleric', level, choices }], ...more })
const DARK = { energy: ['feature.negative-energy'] }
const channels = (t: Table, id: string) => t.look((w) => actionsOf(w, id)).filter((a) => a.startsWith('action.channel-'))
function field(spec: HeroSpec) {
  const t = new Table(content)
  const [a, orc, bones, friend] = [t.hero(spec), t.monster('creature.orc'), t.monster('creature.skeleton'), t.hero(hero('fighter', 1))]
  t.edit((w) => { w.creature(orc).damage = -100; w.creature(friend).damage = -100 })
  t.fight({ [a]: [2, 2], [orc]: [3, 2], [bones]: [2, 3], [friend]: [1, 2] }).turnOf(a)
  return { t, a, orc, bones, friend, lost: (id: string) => t.state.creatures[id]!.damage }
}

describe('which energy', () => {
  it('the good channel positive energy, the evil negative, and nobody has to say so', () => {
    for (const [alignment, energy] of [['LG', 'positive'], ['CE', 'negative'], ['N', 'positive']] as const) {
      const t = new Table(content)
      const id = t.hero(cleric(alignment))
      expect([alignment, t.has(id, `feature.${energy}-energy`)]).toEqual([alignment, true])
      expect(t.look((w) => buildFaults(w, id)).map((f) => f.text).join()).not.toMatch(/energy/)
    }
  })
  it('a neutral cleric may choose, a good one may not', () => {
    const t = new Table(content)
    const [neutral, good] = [t.hero(cleric('N', 3, DARK)), t.hero(cleric('NG', 3, DARK))]
    expect(channels(t, neutral)).toEqual(['action.channel-harm', 'action.channel-mending'])
    expect(t.look((w) => buildFaults(w, good)).map((f) => f.text).join()).toMatch(/not good/)
  })
  it('the choice stands open when a cleric is made', () => {
    const t = new Table(content)
    const id = t.hero(cleric('N', 1))
    expect(t.look((w) => openPicks(w, id)).choices).toContainEqual({ progression: 'class.cleric', choice: 'energy', count: 1, usual: true })
  })
  it('a save from before there was a choice keeps its powers', () => {
    const t = new Table(content)
    const id = t.hero(hero('cleric', 1))
    const old = JSON.parse(saveGame(t.state)) as { state: { contentFingerprint: string; instances: Record<string, unknown>; creatures: Record<string, { progressions: { choices: Record<string, unknown> }[] }> } }
    old.state.contentFingerprint = 'older'
    delete old.state.instances[`${id}/positive-energy`]
    delete old.state.creatures[id]!.progressions[0]!.choices['energy']
    const loaded = loadGame(JSON.stringify(old), content)
    if (!loaded.ok) throw new Error(loaded.problems.join())
    expect(Object.keys(loaded.state.instances)).toContain(`${id}/positive-energy`)
  })
})

describe('negative energy', () => {
  it('hurts the living within 30 feet, friends too: 1d6 for each two levels, DC 10 + half the level + Charisma', () => {
    const { t, a, orc, bones, friend, lost } = field(cleric('NE'))
    const before = [orc, friend, bones].map(lost)
    // 2d6 for everybody. The orc fails with 12 or less, the fighter saves.
    t.dice(5, 4, 2, 20).do({ type: 'use', actor: a, action: 'action.channel-harm' })
    expect([orc, friend, bones].map((id, i) => lost(id) - before[i]!)).toEqual([9, 4, 0])
    expect(t.happened('save')[0]!.dc).toBe(13)
    expect(t.look((w) => w.usesLeft(a, 'channel'))).toBe(4)
  })
  it('or mends the undead', () => {
    const { t, a, orc, bones, lost } = field(cleric('NE'))
    t.edit((w) => { w.creature(bones).damage = 3 })
    const before = lost(orc)
    t.dice(5, 4).do({ type: 'use', actor: a, action: 'action.channel-mending' })
    expect([lost(bones), lost(orc)]).toEqual([0, before])
  })
  it('Selective Channeling spares friends', () => {
    const { t, a } = field(cleric('NE', 3, {}, { feats: ['feature.selective-channeling'] }))
    expect(channels(t, a)).toEqual(['action.channel-harm-selective', 'action.channel-mending'])
  })
  it('turns prepared spells into inflict spells, never into cures', () => {
    const { t, a } = field(cleric('NE', 5))
    const turned = (id: string) => t.look((w) => spellbooks(w, id)[0]!.conversions.map((c) => c.spell))
    expect(turned(a)).toEqual(['action.inflict-light-wounds', 'action.inflict-moderate-wounds', 'action.inflict-serious-wounds'])
    expect(t.look((w) => castable(w, a)).some((s) => s.spell.includes('cure'))).toBe(false)
  })
})

describe('inflict spells', () => {
  const ready = (level: number, spell: string, of: number) => cleric('NE', level, {}, { spells: { 'class.cleric': { prepared: [{ spell: `action.${spell}`, level: of }] } } })
  it.each([['light', 1, 1, [4], 4 + 1], ['moderate', 3, 2, [4, 5], 9 + 3], ['serious', 5, 3, [4, 5, 6], 15 + 5]] as const)('%s wounds', (name, level, of, dice, amount) => {
    const { t, a, orc, lost } = field(ready(level, `inflict-${name}-wounds`, of))
    t.edit((w) => w.applyFeature(orc, 'feature.stunned', { source: a }))
    const before = lost(orc)
    // The touch, the save, the dice.
    t.dice(15, 1, ...dice).do({ type: 'cast', actor: a, book: 'class.cleric', spell: `action.inflict-${name}-wounds`, level: of, targets: [orc] })
    expect(lost(orc) - before).toBe(amount)
  })
  it('heal the undead', () => {
    const { t, a, bones, lost } = field(ready(1, 'inflict-light-wounds', 1))
    t.edit((w) => { w.creature(bones).damage = 3; w.applyFeature(bones, 'feature.stunned', { source: a }) })
    t.dice(15, 1, 4).do({ type: 'cast', actor: a, book: 'class.cleric', spell: 'action.inflict-light-wounds', level: 1, targets: [bones] })
    expect(lost(bones)).toBeLessThan(3)
  })
})
