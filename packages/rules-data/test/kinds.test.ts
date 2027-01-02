// Whoever makes a hero of their own only picks a class and scores. What comes out follows the rules, always.
import { describe, expect, it } from 'vitest'
import { ABILITIES, featureOptions, isOpen, look, pointsFor, heroKinds, makeHero, picksOf, SCORE_COST, unmadeHero, type HeroScores, type Picks } from '@fukuro/rules'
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
    expect(HERO_KINDS.map((k) => pointsFor(k.scores))).toEqual(HERO_KINDS.map(() => 20))
    expect(HERO_KINDS.map((k) => k.name)).toEqual(['Fighter', 'Rogue', 'Cleric', 'Wizard', 'Sorcerer', 'Bard', 'Ranger', 'Witch'])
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
    // Level 1: one spell, one for the school, one for Intelligence 18.
    const { spec } = makeHero(content, kind('wizard'), human)
    expect(spec.spells!['class.wizard']!.prepared!.map((p) => p.level)).toEqual([1, 1, 1])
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
describe('what is picked by hand', () => {
  const make = (id: string, picks: Picks, more = {}) => makeHero(content, kind(id), { ...human, picks, ...more })
  const nothing = (open: ReturnType<typeof makeHero>['open']) => expect(isOpen(open)).toBe(false)
  it('nobody has anything left to choose, whatever the scores are', () => {
    for (const k of HERO_KINDS) for (const int of [7, 10, 18]) nothing(makeHero(content, k, { ...human, scores: { ...k.scores, int } }).open)
  })
  it('a human wizard shoots into melee: Point-Blank Shot and Precise Shot are both feats of level 1', () => {
    const { spec, open, faults } = make('wizard', { feats: ['feature.precise-shot', 'feature.point-blank-shot'] })
    expect([new Set(spec.feats), faults]).toEqual([new Set(['feature.point-blank-shot', 'feature.precise-shot']), []])
    nothing(open)
  })
  it('an elf has one feat, so it is not enough for Precise Shot', () => {
    const { spec } = makeHero(content, kind('wizard'), { name: 'Mira', ancestry: 'ancestry.elf', picks: { feats: ['feature.precise-shot', 'feature.point-blank-shot'] } })
    expect(spec.feats).toEqual(['feature.point-blank-shot'])
  })
  it('what somebody leaves open stays open, until the rest is asked for', () => {
    const picks: Picks = { feats: ['feature.dodge'], skills: {}, spells: { 'class.wizard': { known: ['action.grease'] } } }
    const { open, spec } = make('wizard', picks)
    // Skill points: 2, +4 for Intelligence 18, +1 as a human. In the book: 3 spells and 4 more.
    expect([open.feats, open.skills, open.spells.find((s) => s.upTo)?.count]).toEqual([1, 7, 6])
    // Nobody prepares what is not in the book. The third slot is only for the school of evocation.
    expect(spec.spells!['class.wizard']!.prepared!.filter((p) => p.level === 1).map((p) => p.spell)).toEqual(['action.grease', 'action.grease'])
    const whole = makeHero(content, kind('wizard'), { ...human, picks }, { rest: true })
    nothing(whole.open)
    expect([whole.spec.feats![0], whole.spec.spells!['class.wizard']!.known![0]]).toEqual(['feature.dodge', 'action.grease'])
  })
  it('what does not fit falls out', () => {
    // Power Attack needs Strength 13.
    const { spec, open, faults } = make('fighter', { feats: ['feature.power-attack', 'feature.dodge'] }, { scores: { ...kind('fighter').scores, str: 10, dex: 14 }, freeScore: 'con' })
    expect([spec.feats, open.feats, faults]).toEqual([['feature.dodge'], 1, []])
    expect(make('fighter', { feats: ['feature.nobody-knows-it', 'feature.weapon-focus'] }).spec.feats).toEqual([])
  })
  it('a feat can stand on one that the class brings, and the other way round', () => {
    const { spec, open } = make('fighter', { feats: ['feature.precise-shot', 'feature.rapid-shot'], choices: { 'class.fighter': { 'bonus-feat': ['feature.point-blank-shot'] } } })
    expect([spec.feats, spec.classes[0]!.choices]).toEqual([['feature.precise-shot', 'feature.rapid-shot'], { 'bonus-feat': ['feature.point-blank-shot'] }])
    nothing(open)
    expect(make('fighter', { choices: { 'class.fighter': { 'bonus-feat': ['feature.cleave'] } } }).spec.classes[0]!.choices).toEqual({ 'bonus-feat': ['feature.cleave'] })
  })
  it('knows the way to a feat that needs another one', () => {
    const { state, id } = unmadeHero(content, kind('wizard'), human)
    const options = look(state, content, (w) => featureOptions(w, id, 'feat'))
    const way = (feature: string) => options.find((o) => o.id === `feature.${feature}`)!.way
    expect([way('precise-shot'), way('point-blank-shot'), way('power-attack')]).toEqual([['feature.point-blank-shot', 'feature.precise-shot'], undefined, undefined])
  })
})
