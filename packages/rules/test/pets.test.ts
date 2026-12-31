// Companions that come with a feature. The numbers of the animal are those of the rulebook's table for companions.
import { describe, expect, it } from 'vitest'
import { change, checkContent, followMaster, lastingPicks, levelProblem, levelUp, newGame, openPicks, petOf, rest, syncFeatures } from '../src/index.ts'
import { CORE } from '../src/core.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const beast = (id: string, more: object = {}) => ({
  id: `creature.${id}`, name: id, cr: 0, type: 'animal', alignment: 'N', size: 'medium', speed: 50, scores: { str: 13, dex: 15, con: 15, int: 2, wis: 12, cha: 6 },
  hitDice: 0, hitDie: 8, bab: 0, saves: { fort: 0, ref: 0, will: 0 }, naturalArmor: 2, attacks: [{ name: 'Bite', damage: '1d6', types: ['piercing'] }], ...more,
})
const more = [
  ...definitions,
  { id: 'feature.quick', name: 'Quick', kind: 'feat', modifiers: [{ stat: 'initiative', value: 4 }] },
  { id: 'feature.mean', name: 'Mean', kind: 'feat', prerequisites: [{ value: 'bab', min: 2 }] },
  { id: 'feature.hardy', name: 'Hardy', kind: 'feat', modifiers: [{ stat: 'hp', value: 3 }] },
  { id: 'feature.dodgy', name: 'Dodgy', kind: 'class-feature', rules: [{ rule: 'evasion', set: true }] },
  beast('hound', { wishes: { feats: ['feature.mean', 'feature.quick', 'feature.hardy'], skills: ['climb'], raise: ['str'] } }), beast('horse'),
  beast('cat', { hitDice: 1, bab: 0, saves: { fort: 2, ref: 2, will: 0 }, scores: { str: 3, dex: 15, con: 10, int: 2, wis: 12, cha: 7 } }),
  {
    id: 'class.beast', name: 'Beast', companion: true, hitDie: 8, bab: 'three-quarters', goodSaves: ['fort', 'ref'], skills: ['climb'], skillPoints: 2, dice: [2, 3, 3, 4, 5, 6, 6],
    bases: { 'natural-armor': 'own + 2 * floor(level / 3)', 'score.str': 'own + floor(level / 3)', 'score.dex': 'own + floor(level / 3)' }, table: { 3: ['feature.dodgy'] },
  },
  {
    id: 'class.spirit', name: 'Spirit', companion: true, table: {},
    bases: { hp: 'floor(master.stat.hp / 2)', bab: 'master.bab', 'save.will': 'max(own, master.base.will)', ranks: 'max(own, master.ranks)', 'score.int': '5 + ceil(level / 2)', 'natural-armor': 'own + ceil(level / 2)' },
  },
  { id: 'feature.hound', name: 'Hound', kind: 'feat', brings: { as: 'animal', creature: 'creature.hound', class: 'class.beast', level: 'stat.companion.animal' } },
  { id: 'feature.horse', name: 'Horse', kind: 'feat', brings: { as: 'animal', creature: 'creature.horse', class: 'class.beast', level: 'stat.companion.animal' } },
  { id: 'feature.animal-friend', name: 'Friend of animals', kind: 'feat', modifiers: [{ stat: 'companion.animal', value: 'class.soldier - 3' }] },
  { id: 'feature.second-class', name: 'Another class', kind: 'feat', modifiers: [{ stat: 'companion.animal', value: 2 }] },
  { id: 'feature.shoves', name: 'Shoves', kind: 'choice', modifiers: [{ stat: 'cmb', value: 2 }] },
  { id: 'class.clever-beast', name: 'Clever beast', companion: true, hitDie: 8, bab: 'three-quarters', table: {}, choices: { trick: { name: 'Trick', at: [3, 5], from: ['feature.hardy', 'feature.shoves', 'feature.dodgy', 'feature.quick'] } } },
  { id: 'feature.clever-hound', name: 'Clever hound', kind: 'feat', brings: { as: 'animal', creature: 'creature.hound', class: 'class.clever-beast', level: 'level' } },
  { id: 'feature.cat', name: 'Cat', kind: 'feat', brings: { as: 'spirit', creature: 'creature.cat', class: 'class.spirit', level: 'level', returns: 'never' }, modifiers: [{ stat: 'save.fort', value: 2, when: { companion: 'spirit' } }] },
]
const content = contentOf(pack('beasts', more, handlers))
const master = (level: number, ...feats: string[]) => {
  const t = new Table(content)
  const id = t.hero(soldier('Mira', { classes: [{ id: 'class.soldier', level }], feats }))
  const pet = (by = 'animal') => petOf(t.state, id, by)
  const again = (edit: (c: (typeof t.state.creatures)[string]) => void) => t.edit((w) => { edit(w.creature(id)); w.touch(); syncFeatures(w, id) })
  return { t, id, pet, again }
}
const friend = (level: number, ...feats: string[]) => master(level, 'feature.animal-friend', 'feature.hound', ...feats)

describe('a companion that comes with a feature', () => {
  it('is there from the level on that brings it, and belongs to its master', () => {
    expect(friend(3).pet()).toBeUndefined()
    const { t, id, pet } = friend(4)
    expect(pet()).toMatchObject({ id: `${id}-animal`, name: 'hound', side: 'heroes', controller: 'player', link: { to: id, as: 'pet', by: 'animal' } })
    expect(Object.keys(t.state.creatures)).toHaveLength(2)
  })
  // Level: hit dice, base attack, Fortitude, Reflex, Will, natural armor, bonus to Strength and Dexterity.
  it.each([[1, 2, 1, 3, 3, 0, 0, 0], [2, 3, 2, 3, 3, 1, 0, 0], [3, 3, 2, 3, 3, 1, 2, 1], [4, 4, 3, 4, 4, 1, 2, 1], [5, 5, 3, 4, 4, 1, 2, 1], [6, 6, 4, 5, 5, 2, 4, 2]])('has the numbers of the table at level %i', (level, dice, bab, fort, ref, will, armor, more) => {
    const { t, pet } = friend(level + 3)
    const { id } = pet()!
    const base = (type: string) => t.look((w) => w.value(`base.${type}`, undefined, {}, id))
    expect([t.stat(id, 'level'), t.stat(id, 'bab'), base('fort'), base('ref'), base('will')]).toEqual([dice, bab, fort, ref, will])
    expect(t.look((w) => w.stat(id, 'ac').parts.find((p) => p.type === 'natural-armor')!.value)).toBe(2 + armor)
    // One score goes up with four hit dice.
    expect([t.stat(id, 'score.str'), t.stat(id, 'score.dex')]).toEqual([13 + more + (dice >= 4 ? 1 : 0), 15 + more])
    // 4.5 for every die, rounded down, and Constitution.
    const tough = pet()!.feats.includes('feature.hardy') ? 3 : 0
    expect(t.stat(id, 'hp')).toBe(Math.floor(dice * 4.5) + 2 * dice + tough)
    expect(t.look((w) => w.rule(id, 'evasion'))).toBe(level >= 3)
    expect(pet()!.skills).toEqual({ climb: dice })
  })
  it('picks its feats by itself, the first that fits first, one for every second die', () => {
    expect([4, 5, 8].map((level) => friend(level).pet()!.feats)).toEqual([['feature.quick'], ['feature.mean', 'feature.quick'], ['feature.mean', 'feature.quick', 'feature.hardy']])
  })
  it('grows with its master and keeps its name and its wounds', () => {
    const { t, pet, again } = friend(4)
    t.edit((w) => { Object.assign(w.creature(pet()!.id), { name: 'Rex', damage: 5 }) })
    again((c) => { c.progressions[0]!.level = 7 })
    expect(pet()).toMatchObject({ name: 'Rex', damage: 5, progressions: [{ level: 4 }], raised: ['str'], scores: { str: 14 } })
    again((c) => { c.progressions[0]!.level = 5 })
    expect(pet()).toMatchObject({ progressions: [{ level: 2 }], raised: [], scores: { str: 13 } })
  })
  it('counts the levels of several classes together', () => expect(friend(4, 'feature.second-class').pet()!.progressions[0]!.level).toBe(3))
  it('makes way for another one, and goes with its feature', () => {
    const { t, id, pet, again } = friend(4)
    again((c) => { c.feats = ['feature.animal-friend', 'feature.horse'] })
    expect(pet()!.definition).toBe('creature.horse')
    again((c) => { c.feats = [] })
    expect([Object.keys(t.state.creatures), Object.values(t.state.instances).filter((i) => i.bearer.id !== id)]).toEqual([[id], []])
  })
  it('goes over to the other side with its master', () => {
    const { t, id, pet } = friend(4)
    t.edit((w) => { Object.assign(w.creature(id), { side: 'monsters', controller: 'ai' }); followMaster(w, id) })
    expect(pet()).toMatchObject({ side: 'monsters', controller: 'ai' })
  })
  it('is no class for heroes', () => expect(friend(4).t.look((w) => levelProblem(w, 'mira', { into: 'class.beast' }))).toBe('Beast is only for companions'))
})

describe('a companion for which the player chooses', () => {
  const clever = (level: number) => {
    const all = master(level, 'feature.clever-hound')
    const { t, pet } = all
    const open = () => t.look((w) => lastingPicks(openPicks(w, pet()!.id)))
    const pick = (...features: string[]) => ({ choices: { 'class.clever-beast': { trick: features } } })
    const choose = (...features: string[]) => t.edit((w) => levelUp(w, pet()!.id, pick(...features)))
    const wrong = (...features: string[]) => t.look((w) => levelProblem(w, pet()!.id, pick(...features)))
    const levelOf = (n: number) => all.again((c) => { c.progressions[0]!.level = n })
    return { ...all, open, choose, wrong, levelOf }
  }
  it('is asked about at the levels its class says, and about nothing else', () => {
    expect([1, 2, 3, 4, 5].map((n) => clever(n).open().choices.reduce((sum, it) => sum + it.count, 0))).toEqual([0, 0, 1, 1, 2])
    expect(clever(5).open()).toMatchObject({ raises: 0, feats: 0, skills: 0, favored: 0, spells: [] })
  })
  it('picks one feat less by itself for each of them, whether it is chosen yet or not', () => {
    // Hit dice 1, 3 and 5 bring a feat. The third and the fifth are up to the player.
    expect([1, 3, 5].map((n) => clever(n).pet()!.feats)).toEqual([['feature.quick'], ['feature.mean'], ['feature.mean']])
  })
  it('keeps what was chosen while it grows', () => {
    const { t, pet, open, choose, wrong, levelOf } = clever(3)
    expect(wrong('feature.mean')).not.toBeNull()
    expect(wrong('feature.shoves')).toBeNull()
    choose('feature.shoves')
    expect([t.has(pet()!.id, 'feature.shoves'), open().choices]).toEqual([true, []])
    levelOf(5)
    expect([t.has(pet()!.id, 'feature.shoves'), open().choices]).toMatchObject([true, [{ choice: 'trick', count: 1 }]])
    expect(wrong('feature.shoves')).toMatch(/already/)
    choose('feature.hardy')
    expect(pet()!.progressions[0]!.choices).toEqual({ trick: ['feature.shoves', 'feature.hardy'] })
  })
  it('loses with a level what came with it, the last first', () => {
    const { t, pet, choose, levelOf } = clever(5)
    choose('feature.shoves', 'feature.hardy')
    levelOf(4)
    expect(pet()!.progressions[0]!.choices).toEqual({ trick: ['feature.shoves'] })
    expect(t.has(pet()!.id, 'feature.hardy')).toBe(false)
    levelOf(2)
    expect(pet()!.progressions[0]!.choices).toEqual({})
  })
  it('does not pick by itself what the player has chosen', () => {
    const { t, pet, choose, levelOf } = clever(3)
    choose('feature.quick')
    levelOf(1)
    levelOf(3)
    expect(pet()!.feats).toEqual(['feature.mean'])
    choose('feature.quick')
    levelOf(7)
    // Hit die 7 brings one more of its own.
    expect([pet()!.feats, t.has(pet()!.id, 'feature.quick')]).toEqual([['feature.mean', 'feature.hardy'], true])
  })
})

describe('a companion that asks its master', () => {
  it('sets its numbers by those of the master', () => {
    const { t, id, pet } = master(5, 'feature.cat')
    const cat = pet('spirit')!.id
    t.edit((w) => { w.creature(id).skills = { climb: 5 }; w.touch() })
    expect(t.stat(cat, 'hp')).toBe(Math.floor(t.stat(id, 'hp') / 2))
    expect([t.stat(cat, 'bab'), t.stat(cat, 'score.int')]).toEqual([t.stat(id, 'bab'), 8])
    expect(t.look((w) => w.stat(cat, 'skill.climb').parts.find((p) => p.label === 'ranks')!.value)).toBe(5)
    expect(t.look((w) => w.value('base.fort', undefined, {}, cat))).toBeGreaterThanOrEqual(2)
  })
  it('gives its master something only while it lives', () => {
    const { t, id, pet } = master(5, 'feature.cat')
    const before = t.stat(id, 'save.fort')
    t.edit((w) => { w.creature(pet('spirit')!.id).dead = true; w.touch() })
    expect(t.stat(id, 'save.fort')).toBe(before - 2)
  })
})

describe('a companion that has died', () => {
  const night = (feats: string[], by: string, fall = false, hours = 8) => {
    const { t, id, pet } = master(5, ...feats)
    t.edit((w) => { Object.assign(w.creature(pet(by)!.id), { name: 'Rex', dead: true, damage: 40 }); if (fall) w.creature(id).dead = true; w.touch() })
    t.edit((w) => rest(w, [id, pet(by)!.id], { hours, of: 8 }))
    return { t, id, pet: pet(by)! }
  }
  it('is back after a night, whole, and with its name', () => {
    const { t, id, pet } = night(['feature.animal-friend', 'feature.hound'], 'animal')
    expect(pet).toMatchObject({ name: 'Rex', dead: false, damage: 0 })
    expect(t.happened('returned')).toMatchObject([{ who: pet.id, to: id }])
  })
  it('does not come back in a night that is cut short', () => {
    expect(night(['feature.animal-friend', 'feature.hound'], 'animal', false, 7).pet.dead).toBe(true)
  })
  it('stays dead if its feature says so, or if its master is dead', () => {
    expect(night(['feature.cat'], 'spirit').pet.dead).toBe(true)
    expect(night(['feature.animal-friend', 'feature.hound'], 'animal', true).pet.dead).toBe(true)
  })
})

it('says what is wrong with a companion before anybody plays it', () => {
  const said = (feature: object, progression: object = {}) => checkContent([CORE, pack('beasts', [...more, { id: 'feature.odd', name: 'Odd', kind: 'feat', ...feature }, { id: 'class.odd', name: 'Odd', table: {}, ...progression }], handlers)]).issues.map((i) => `${i.id} ${i.path}: ${i.message}`)
  const brings = { as: 'animal', creature: 'creature.hound', class: 'class.beast', level: 1 }
  expect(said({ brings })).toEqual([])
  expect(said({ brings: { ...brings, class: 'class.soldier' } })[0]).toMatch(/^feature.odd brings.class: .*is a class for heroes/)
  expect(said({ brings: { ...brings, creature: 'creature.hond' } })[0]).toMatch(/did you mean "creature.hound"/)
  expect(said({ when: { companion: 'anmal' } })[0]).toMatch(/did you mean "animal"/)
  expect(said({}, { bases: { hp: 'master.stat.hpp' } })[0]).toMatch(/^class.odd bases.hp: /)
  expect(said({ modifiers: [{ stat: 'hp', value: 'own' }] })[0]).toMatch(/"own" is not known/)
  expect(change(newGame(), content, () => 1).result).toBe(1)
})
