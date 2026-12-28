// What heroes know about the creatures of the rulebook. DC 10 plus challenge rating, 5 plus for common ones such as goblins, 15 plus for rare ones.
import { describe, expect, it } from 'vitest'
import { knownOf, loreKey, loreSkills, studyOf } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { CONDENSED_SKILLS, rulesContent } from '../src/index.ts'
import { hero, loadDefinitions, loadRules } from '../src/node.ts'

const old = { id: 'creature.old-ghoul', under: 'creature.ghoul', name: 'Old Ghoul', cr: 4, hitDice: 5, scores: { str: 17 } }
const content = rulesContent([...loadDefinitions(), { data: old }])
const read = (name: string) => studyOf(content, `creature.${name}`)

describe('the creatures of the rulebook', () => {
  it.each([['ghoul', 11], ['ogre', 13], ['troll', 15], ['goblin', 5], ['bailiff', 21], ['old-ghoul', 14]])('%s has DC %i', (name, dc) => expect(read(name).dc).toBe(dc))
  it.each([['ghoul', 'religion'], ['wolf', 'nature'], ['giant-spider', 'nature'], ['orc', 'local'], ['imp', 'planes'], ['small-fire-elemental', 'planes'], ['fiendish-wolf', 'arcana']])('%s is a matter of Knowledge (%s)', (name, skill) => expect(read(name).skills).toEqual([`skill.knowledge-${skill}`]))
  it('each have a skill that knows them, also with fewer skills', () => {
    for (const some of [loadRules(), rulesContent(loadDefinitions(), CONDENSED_SKILLS)]) {
      for (const creature of some.ofKind('creature')) expect(loreSkills(some, creature), creature.id).not.toEqual([])
    }
  })
  it('say what works against them', () => {
    expect(read('skeleton').reductions).toEqual([{ amount: 5, bypass: ['bludgeoning'] }])
    expect(read('hell-hound')).toMatchObject({ weak: ['cold'], immune: ['fire'] })
    expect(read('ghoul').attacks[0]!.riders.map((r) => r.name)).toEqual(['Paralyzing Touch'])
  })
})

describe('an old ghoul', () => {
  it('is a ghoul with other numbers', () => {
    const [young, elder] = [read('ghoul'), read('old-ghoul')]
    expect(elder.gifts).toEqual(young.gifts)
    expect(elder.hp).toBeGreaterThan(young.hp)
    expect(elder.scores).toEqual({ ...young.scores, str: 17 })
  })
  it('is half known to a cleric who knows ghouls', () => {
    const t = new Table(content)
    const cleric = t.hero(hero('cleric', 3))
    t.edit((w) => { w.state.party = [{ creature: cleric, as: 'active' }]; w.state.lore['creature.ghoul'] = { level: 4, met: 1, beaten: 1, last: 1, place: null } })
    const foe = t.monster('creature.old-ghoul')
    expect(t.look((w) => loreKey(w.creature(foe)))).toBe('creature.old-ghoul')
    expect(t.look((w) => knownOf(w, read('old-ghoul')))).toMatchObject({ level: 0, defence: false, nature: true, attack: false, gifts: true })
  })
})
