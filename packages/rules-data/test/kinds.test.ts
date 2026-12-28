// Whoever makes a hero of their own only picks a class and scores. What comes out follows the rules, always.
import { describe, expect, it } from 'vitest'
import { ABILITIES, pointsFor, heroKinds, makeHero, picksOf, SCORE_COST, type HeroScores } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { loadRules } from '../src/node.ts'

const content = loadRules()
const HERO_KINDS = heroKinds(content)
const human = { name: 'Mira', ancestry: 'ancestry.human' }
const kind = (id: string) => HERO_KINDS.find((k) => k.id === `hero-kind.${id}`)!

describe('ways to begin', () => {
  it('scores cost what the rulebook says, and every kind has spent 20 points', () => {
    const even = (n: number) => Object.fromEntries(ABILITIES.map((a) => [a, n])) as HeroScores
    expect([pointsFor(even(10)), pointsFor({ ...even(10), str: 18, cha: 7 }), pointsFor({ ...even(10), dex: 14, con: 14 })]).toEqual([0, 13, 10])
    expect(pointsFor({ ...even(10), str: 19 })).toBe(Infinity)
    expect(Object.keys(SCORE_COST)).toHaveLength(12)
    expect(HERO_KINDS.map((k) => pointsFor(k.scores))).toEqual([20, 20, 20, 20])
  })
  it.each(HERO_KINDS)('a $id is complete', (k) => {
    const { spec, faults } = makeHero(content, k, { ...human, pronoun: 'she' })
    expect(faults).toEqual([])
    expect(spec).toMatchObject({ name: 'Mira', pronoun: 'she' })
    // A human has two feats at level 1.
    expect(spec.feats).toHaveLength(2)
    const t = new Table(content)
    expect(t.stat(t.hero(spec), 'hp')).toBeGreaterThan(5)
  })
  it('follows the rules with any scores', () => {
    for (const k of HERO_KINDS) for (const a of ABILITIES) for (const n of [7, 8, 13, 18]) {
      const { faults } = makeHero(content, k, { ...human, scores: { ...k.scores, [a]: n } })
      expect(faults, `${k.id} with ${a} ${n}`).toEqual([])
    }
  }, 60_000)
  it('takes the next wish when one is out of reach', () => {
    // Power Attack needs Strength 13, and Cleave needs Power Attack.
    expect(picksOf(content, makeHero(content, kind('fighter'), human).spec)).toEqual(['Power Attack', 'Weapon Focus', 'Cleave'])
    expect(picksOf(content, makeHero(content, kind('fighter'), { ...human, scores: { ...kind('fighter').scores, str: 10 } }).spec)).toEqual(['Weapon Focus', 'Dodge', 'Improved Initiative'])
  })
  it('a clever wizard prepares more', () => {
    // Level 1: 3 slots for cantrips, but we have only two different ones. And one spell, one for the school, one for Intelligence 18.
    const { spec } = makeHero(content, kind('wizard'), human)
    expect(spec.spells!['class.wizard']!.prepared!.map((p) => p.level)).toEqual([0, 0, 1, 1, 1])
    // Skill points: 2, +4 for Intelligence 18, +1 as a human.
    expect(Object.keys(spec.skills!)).toHaveLength(7)
  })
})
it('a new wizard writes 3 spells and the bonus of Intelligence, and prepares only what is written', () => {
  const book = (int: number) => makeHero(content, kind('wizard'), { ...human, scores: { ...kind('wizard').scores, int } }).spec.spells!['class.wizard']!
  // 14 and the 2 of a human: a bonus of 3.
  expect(book(14).known).toHaveLength(6)
  expect(book(8).known).toHaveLength(3)
  for (const int of [8, 12, 18]) for (const p of book(int).prepared!) if (p.level > 0) expect(book(int).known).toContain(p.spell)
})
