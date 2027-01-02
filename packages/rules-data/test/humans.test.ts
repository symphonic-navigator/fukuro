// Humans. The numbers are those of the Core Rulebook (favored class, Skill Focus) and the Advanced Race Guide (traits instead of others).
import { describe, expect, it } from 'vitest'
import { birthright, buildFaults, heroKinds, levelPreview, loadGame, makeHero, openPicks, saveGame, sayTrait, toggleTrait, type HeroSpec, type Making } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { rulesContent } from '../src/index.ts'
import { loadDefinitions, loadRules } from '../src/node.ts'

const content = loadRules()
const kind = (id: string) => heroKinds(content).find((k) => k.id === `hero-kind.${id}`)!
const make = (id: string, more: Partial<Making> = {}) => makeHero(content, kind(id), { name: 'Mira', ancestry: 'ancestry.human', ...more })
const EVEN = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
/** A human fighter with nothing but tens, and one of them 2 higher. */
const plain = (level = 1, more: Partial<HeroSpec> = {}): HeroSpec => ({ name: 'Mira', ancestry: 'ancestry.human', scores: EVEN, freeScore: 'cha', classes: [{ id: 'class.fighter', level }], ...more })
const sit = (spec: HeroSpec) => { const t = new Table(content); return { t, id: t.hero(spec) } }
/** What is against the rules, but for the feat of the class that nobody has chosen here. */
const faults = ({ t, id }: { t: Table; id: string }) => t.look((w) => buildFaults(w, id)).filter((f) => !f.missing).map((f) => f.text)
const stat = (spec: HeroSpec, name: string, tags: string[] = []) => { const { t, id } = sit(spec); return t.look((w) => w.stat(id, name, { tags }).total) }

describe('the favored class', () => {
  it('brings one hit point for each level, or one skill point', () => {
    // A fighter: 10 at the first level, then 6. Skill points: 2 for the class and 1 for humans.
    expect([stat(plain(3), 'hp'), stat(plain(3, { favored: { 'class.fighter': { hp: 3 } } }), 'hp')]).toEqual([22, 25])
    const skills = (spec: HeroSpec) => { const { t, id } = sit(spec); return t.look((w) => openPicks(w, id)) }
    expect(skills(plain(2)).skills).toBe(6)
    expect(skills(plain(2, { favored: { 'class.fighter': { skills: 1 } } }))).toMatchObject({ skills: 7, favored: 1 })
  })
  it('is that of the first level: a new hero has a hit point more, or a skill point', () => {
    const [hardy, clever] = [make('fighter'), make('fighter', { favored: 'skill' })]
    expect([hardy.spec.favored, clever.spec.favored]).toEqual([{ 'class.fighter': { hp: 1 } }, { 'class.fighter': { skills: 1 } }])
    expect(stat(hardy.spec, 'hp') - stat(clever.spec, 'hp')).toBe(1)
    expect(Object.keys(clever.spec.skills!).length - Object.keys(hardy.spec.skills!).length).toBe(1)
    expect([hardy.open.favored, clever.open.favored, hardy.faults, clever.faults]).toEqual([0, 0, [], []])
  })
  it('is chosen anew with each level in it, and only there', () => {
    const { t, id } = sit(plain(1, { favored: { 'class.fighter': { hp: 1 } } }))
    t.edit((w) => { w.creature(id).experience = 5000 })
    const open = (state: Table['state']) => new Table(content, state).look((w) => openPicks(w, id).favored)
    expect(t.refused({ type: 'level-up', actor: id, favored: 'hp' })).toMatch(/only with a level in a favored class/)
    expect(t.refused({ type: 'level-up', actor: id, into: 'class.wizard', favored: 'hp' })).toMatch(/only with a level in a favored class/)
    expect([open(levelPreview(t.state, content, id, { into: 'class.fighter' })), open(levelPreview(t.state, content, id, { into: 'class.wizard' }))]).toEqual([1, 0])
    t.do({ type: 'level-up', actor: id, into: 'class.fighter', favored: 'skill' })
    expect(t.state.creatures[id]!.favored).toEqual({ 'class.fighter': { hp: 1, skills: 1, last: 'skill' } })
    const again = loadGame(saveGame(t.state), content)
    expect(again.ok && again.state.creatures[id]!.favored).toEqual({ 'class.fighter': { hp: 1, skills: 1, last: 'skill' } })
    // It can wait, too.
    t.do({ type: 'level-up', actor: id, into: 'class.fighter' })
    t.do({ type: 'level-up', actor: id, favored: 'hp' })
    expect(t.look((w) => openPicks(w, id).favored)).toBe(0)
  })
  it('whoever has none has nothing to choose, and too much of it is a fault', () => {
    const { t, id } = sit(plain(3))
    expect(t.look((w) => openPicks(w, id).favored)).toBe(0)
    const over = sit(plain(1, { favored: { 'class.fighter': { hp: 1, skills: 1 } } }))
    expect(faults(over)).toEqual(['Fighter as a favored class: 2 hit points and skill points for 1 level.'])
  })
})

describe('a trait that brings a feat', () => {
  const people = (more: object) => rulesContent([...loadDefinitions(), { data: { id: 'ancestry.marshfolk', name: 'Marshfolk', size: 'medium', speed: 30, features: ['feature.darkvision'], alternates: [{ feature: 'feature.silver-tongued', instead: ['feature.darkvision'], bonusFeats: 1 }], ...more } }])
  const room = (rules: ReturnType<typeof loadRules>, level: number, traits: string[]) => {
    const t = new Table(rules)
    const id = t.hero({ name: 'Mira', ancestry: 'ancestry.marshfolk', scores: EVEN, classes: [{ id: 'class.fighter', level }], traits })
    return t.look((w) => openPicks(w, id)).feats
  }
  it('costs what it takes the place of, and nothing else', () => {
    const rules = people({})
    // Feats come at the levels 1 and 3.
    expect([1, 3].map((level) => [room(rules, level, []), room(rules, level, ['feature.silver-tongued'])])).toEqual([[1, 2], [2, 3]])
    expect(birthright(rules, 'ancestry.marshfolk', ['feature.silver-tongued'])).toEqual({ freeScores: 0, bonusFeats: 1, bonusSkills: 0, features: ['feature.silver-tongued'], open: [] })
  })
  it('adds to the feat that the people has anyway, unless that one goes', () => {
    expect(room(people({ bonusFeats: 1 }), 1, ['feature.silver-tongued'])).toBe(3)
    expect(room(people({ bonusFeats: 1, alternates: [{ feature: 'feature.silver-tongued', instead: ['bonus-feats'], bonusFeats: 2 }] }), 1, ['feature.silver-tongued'])).toBe(3)
  })
})

describe('a trait that asks what it is for', () => {
  const rules = rulesContent([...loadDefinitions(), ...[
    { id: 'ancestry.marshfolk', name: 'Marshfolk', size: 'medium', speed: 30, features: ['feature.family-trade'], alternates: [{ feature: 'feature.silver-tongued', instead: ['feature.family-trade'] }, { feature: 'feature.wet-feet', instead: ['free-score'] }] },
    { id: 'feature.family-trade', name: 'Family Trade', kind: 'racial-trait', asks: { climber: { name: 'Climber', features: ['feature.climbs-well'] }, swimmer: { name: 'Swimmer', features: ['feature.swims-well'] } } },
    { id: 'feature.climbs-well', name: 'Climbs Well', kind: 'racial-trait', modifiers: [{ stat: 'skill.climb', value: 2, type: 'racial' }] },
    { id: 'feature.swims-well', name: 'Swims Well', kind: 'racial-trait', modifiers: [{ stat: 'skill.swim', value: 2, type: 'racial' }] },
    { id: 'feature.wet-feet', name: 'Wet Feet', kind: 'racial-trait', asks: { left: { name: 'Left' }, right: { name: 'Right' } } },
  ].map((data) => ({ data }))])
  const [people, trade] = ['ancestry.marshfolk', 'feature.family-trade']
  const born = (traits: string[]) => { const t = new Table(rules); const id = t.hero({ ...plain(), ancestry: people, traits }); return t.look((w) => ({ climb: w.stat(id, 'skill.climb').total, swim: w.stat(id, 'skill.swim').total, faults: buildFaults(w, id).filter((f) => !f.missing).map((f) => f.text) })) }
  it('is for the first thing until somebody says another, and says that it is still open', () => {
    expect(birthright(rules, people)).toMatchObject({ features: [`${trade}:climber`], open: [trade] })
    expect(birthright(rules, people, [`${trade}:swimmer`])).toMatchObject({ features: [`${trade}:swimmer`], open: [] })
    expect([born([]), born([`${trade}:swimmer`])]).toEqual([{ climb: 2, swim: 0, faults: [] }, { climb: 0, swim: 2, faults: [] }])
  })
  it('cannot be for something it does not know', () => {
    expect(birthright(rules, people, [`${trade}:baker`])).toMatchObject({ features: [`${trade}:climber`], open: [trade] })
    expect(born([`${trade}:baker`]).faults).toEqual(['Family Trade cannot be for "baker".'])
    expect(sayTrait(rules, people, [], trade, 'baker')).toEqual([])
  })
  it('is said anew, goes with what takes its place, and stays when something else is traded', () => {
    const said = sayTrait(rules, people, [], trade, 'swimmer')
    expect([said, sayTrait(rules, people, said, trade, 'climber')]).toEqual([[`${trade}:swimmer`], [`${trade}:climber`]])
    expect(toggleTrait(rules, people, said, 'feature.silver-tongued')).toEqual(['feature.silver-tongued'])
    const wet = toggleTrait(rules, people, said, 'feature.wet-feet')
    expect(wet).toEqual([...said, 'feature.wet-feet'])
    expect(birthright(rules, people, wet).open).toEqual(['feature.wet-feet'])
    // One that is taken instead of another can ask, too, and can be given back with its answer.
    const right = sayTrait(rules, people, wet, 'feature.wet-feet', 'right')
    expect([right, toggleTrait(rules, people, right, 'feature.wet-feet'), born(right).faults]).toEqual([[...said, 'feature.wet-feet:right'], said, []])
  })
})

describe('traits instead of others', () => {
  it('Dual Talent: two scores are 2 higher, and the feat and the skill points are gone', () => {
    const { spec, faults } = make('wizard', { traits: ['feature.dual-talent'], freeScore: 'int', otherScore: 'dex' })
    expect(faults).toEqual([])
    const base = kind('wizard').scores
    expect([stat(spec, 'score.int'), stat(spec, 'score.dex')]).toEqual([base.int + 2, base.dex + 2])
    // One feat like everybody. Skill points: 2 and 4 for Intelligence 18.
    expect([spec.feats!.length, Object.keys(spec.skills!).length]).toEqual([1, 6])
  })
  it('never raises the same score twice', () => {
    const { t, id } = sit(plain(1, { traits: ['feature.dual-talent'], freeScore: 'str', otherScore: 'str' }))
    expect(Object.values(t.state.creatures[id]!.scores).sort()).toEqual([10, 10, 10, 10, 12, 12])
  })
  it('the others cost only the skill points of humans', () => {
    for (const trait of ['heart-of-the-mountains', 'heart-of-the-slums', 'heart-of-the-streets', 'heart-of-the-wilderness', 'silver-tongued']) {
      const { spec, faults } = make('fighter', { traits: [`feature.${trait}`] })
      // 2 for the class, and nothing for Intelligence 10 to 11.
      expect([faults, spec.feats!.length], trait).toEqual([[], 2])
      expect(Object.keys(make('fighter').spec.skills!).length - Object.keys(spec.skills!).length, trait).toBe(1)
    }
  })
  it('do what they say on skills and saves', () => {
    const more = (trait: string, name: string, level = 1, tags: string[] = []) => stat(plain(level, { traits: [`feature.${trait}`] }), name, tags) - stat(plain(level), name, tags)
    expect([more('heart-of-the-mountains', 'skill.climb'), more('heart-of-the-mountains', 'skill.acrobatics'), more('heart-of-the-mountains', 'skill.acrobatics', 1, ['footing'])]).toEqual([2, 0, 2])
    expect([more('heart-of-the-slums', 'skill.sleight-of-hand'), more('heart-of-the-slums', 'skill.stealth')]).toEqual([2, 2])
    expect([more('silver-tongued', 'skill.diplomacy'), more('silver-tongued', 'skill.bluff')]).toEqual([2, 2])
    expect([more('heart-of-the-streets', 'save.ref'), more('heart-of-the-streets', 'save.will')]).toEqual([1, 0])
    expect([1, 2, 5].map((level) => more('heart-of-the-wilderness', 'skill.survival', level))).toEqual([0, 1, 2])
  })
  it('Heart of the Streets: +1 to armor class between two friends', () => {
    const t = new Table(content)
    const [mira, a, b] = [t.hero(plain(1, { traits: ['feature.heart-of-the-streets'] })), t.hero(plain()), t.hero(plain())]
    const orc = t.monster('creature.orc')
    const ac = () => t.look((w) => w.stat(mira, 'ac').total)
    expect(ac()).toBe(10)
    t.fight({ [mira]: [3, 3], [a]: [4, 4], [b]: [2, 3], [orc]: [3, 2] })
    expect(ac()).toBe(11)
    t.edit((w) => { w.state.encounter!.positions[b] = { x: 1, y: 3, layer: 0 } })
    // The orc on the other side is no friend.
    expect(ac()).toBe(10)
  })
  it('Heart of the Wilderness: +5 against bleeding to death, and half the level further from it', () => {
    const wild = plain(4, { traits: ['feature.heart-of-the-wilderness'] })
    expect([stat(plain(4), 'death-point'), stat(wild, 'death-point')]).toEqual([10, 12])
    const bleeding = (spec: HeroSpec) => {
      const t = new Table(content)
      const [mira, friend, orc] = [t.hero(spec), t.hero({ ...plain(), name: 'Friend' }), t.monster('creature.orc')]
      t.fight({ [orc]: [1, 1], [friend]: [9, 9], [mira]: [6, 6] }).turnOf(orc)
      t.edit((w) => { w.damage({ target: mira, source: orc, parts: [{ amount: w.hp(mira) + 10, type: 'slashing', label: 'test' }] }) })
      return { t, mira }
    }
    const [soft, tough] = [bleeding(plain(4)), bleeding(wild)]
    expect([soft.t.state.creatures[soft.mira]!.dead, tough.t.state.creatures[tough.mira]!.dead]).toEqual([true, false])
    // At -10 it takes 20: 15 and the 5.
    const { encounter } = tough.t.state
    const before = encounter!.order[(encounter!.order.findIndex((o) => o.creature === tough.mira) + 2) % 3]!.creature
    tough.t.turnOf(before).dice(15).do({ type: 'end-turn', actor: before })
    expect(tough.t.happened('check').at(-1)).toMatchObject({ check: 'stabilize', dc: 20, total: 20, success: true })
  })
  it('two that take the place of the same do not go together', () => {
    const both = ['feature.heart-of-the-slums', 'feature.silver-tongued']
    const { t, id } = sit(plain(1, { traits: both }))
    expect(faults({ t, id })).toEqual(['Silver Tongued and Heart of the Slums both take the place of the extra skill points.'])
    expect(toggleTrait(content, 'ancestry.human', [both[0]!], both[1]!)).toEqual([both[1]])
    expect(toggleTrait(content, 'ancestry.human', [both[1]!], both[1]!)).toEqual([])
    const elf = sit({ ...plain(), ancestry: 'ancestry.elf', traits: both })
    expect(faults(elf)).toEqual(['Heart of the Slums is no trait of the Elf people.', 'Silver Tongued is no trait of the Elf people.'])
  })
})

it('Skill Focus: +3 on one skill, and +6 from 10 ranks on', () => {
  const climbing = (ranks: number, feats: string[] = []) => plain(10, { feats, skills: { climb: ranks } })
  const focus = ['feature.skill-focus:skill.climb']
  expect([1, 9, 10].map((n) => stat(climbing(n, focus), 'skill.climb') - stat(climbing(n), 'skill.climb'))).toEqual([3, 3, 6])
  expect(stat(climbing(1, focus), 'skill.swim')).toBe(stat(climbing(1), 'skill.swim'))
})
