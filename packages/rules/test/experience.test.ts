// Experience and levels. The numbers are those of the rulebook.
import { describe, expect, it } from 'vitest'
import { award, castable, checkBuild, defineHandler, equip, experienceOf, featureOptions, levelCost, levelPreview, loadGame, openPicks, progressOf, rest, saveGame, unequip, whyNot, worthOfChallenge, worthOfCreature, ExperienceSchema, type ExperienceSettings } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { content, definitions, handlers, soldier, table } from './fixtures.ts'

const curve = (settings: ExperienceSettings = {}) => { const all = ExperienceSchema.parse(settings); return (level: number) => levelCost(all, level) }
const join = (t: Table, ...ids: string[]) => t.edit((w) => ids.forEach((creature) => w.state.party.push({ creature, as: 'active' })))
const game = (settings: ExperienceSettings, more: object[] = [], code = handlers) => contentOf(pack('test', [...definitions, ...more], code, { experience: settings }))
const mage = { name: 'M', classes: [{ id: 'class.mage', level: 1 }], scores: { str: 10, dex: 10, con: 10, int: 14, wis: 10, cha: 10 } }

describe('the curve', () => {
  it('is the medium one of the rulebook', () => {
    expect([1, 2, 3, 4, 5, 9, 10, 20].map(curve())).toEqual([0, 2000, 5000, 9000, 15000, 75000, 105000, 3600000])
  })
  it('has one dial: fights per level', () => {
    expect([2, 3, 4].map(curve({ 'fights-per-level': 10 }))).toEqual([1000, 2500, 4500])
    // A party of four needs that many fights of its own level.
    const cost = curve({ 'fights-per-level': 11 })
    for (const level of [1, 2, 3, 4, 5]) expect(Math.round((cost(level + 1) - cost(level)) / (worthOfChallenge(level) / 4))).toBe(11)
  })
  it('takes own numbers, and goes on from them', () => {
    expect([2, 3, 4, 5].map(curve({ levels: { 2: 1000, 3: 2500 } }))).toEqual([1000, 2500, 6500, 12500])
  })
  it('goes on behind level 20', () => {
    expect(curve()(21) - curve()(20)).toBe(2 * (curve()(19) - curve()(18)))
  })
  it('says so if a level costs no more than the one before', () => {
    expect(() => game({ levels: { 3: 1500 } })).toThrow(/level 3 costs 1500 in all, which is not more than the 2000/)
  })
})

describe('what a creature is worth', () => {
  it('goes by its challenge rating', () => {
    expect([1 / 8, 1 / 6, 1 / 4, 0.33, 1 / 2, 1, 2, 3, 4, 5, 10, 20, 25].map(worthOfChallenge)).toEqual([50, 65, 100, 135, 200, 400, 600, 800, 1200, 1600, 9600, 307200, 1638400])
  })
  it('counts characters one below their level, and summoned ones not at all', () => {
    const t = table()
    const [one, three, giant, friend] = [t.hero(soldier('One')), t.hero(soldier('Three', { classes: [{ id: 'class.soldier', level: 3 }] })), t.monster('creature.giant'), t.monster('creature.giant')]
    t.edit((w) => { w.creature(friend).link = { to: one, as: 'summon' } })
    expect([one, three, giant, friend].map((id) => t.look((w) => worthOfCreature(w, id)))).toEqual([200, 600, 800, 0])
  })
})

describe('awards', () => {
  it('are divided among those who are there, and those at home get as much', () => {
    const t = table()
    const [a, b, home, dead] = ['A', 'B', 'Home', 'Dead'].map((n) => t.hero(soldier(n))) as [string, string, string, string]
    join(t, a, b, home, dead)
    t.edit((w) => { w.state.party[2]!.as = 'reserve'; w.creature(dead).dead = true })
    t.edit((w) => award(w, { reason: 'fight', shared: 400 }))
    expect([a, b, home, dead].map((id) => t.state.creatures[id]!.experience)).toEqual([200, 200, 200, 0])
    expect(t.happened('experience').map((e) => [e.who, e.amount, e.reached])).toEqual([[a, 200, null], [b, 200, null], [home, 200, null]])
  })
  it('can be measured in fights of the party\'s own level', () => {
    const t = table()
    const [a, b] = [t.hero(soldier('A', { classes: [{ id: 'class.soldier', level: 3 }] })), t.hero(soldier('B', { classes: [{ id: 'class.soldier', level: 3 }] }))]
    join(t, a, b)
    t.edit((w) => award(w, { reason: 'quest', fights: 0.5 }))
    // Half of 800, for two.
    expect(t.happened('experience').map((e) => e.amount)).toEqual([200, 200])
    // They began at level 3, and that has cost 5000.
    expect(t.look((w) => experienceOf(w, a))).toBe(5200)
  })
  it('can be changed on the way, and so can the curve', () => {
    const more = [
      { id: 'feature.quick', name: 'Quick', kind: 'feat', on: { 'experience.gaining': { as: 'who', handler: 'more' }, 'level.costing': { as: 'who', handler: 'cheaper' } } },
    ]
    const c = game({}, more, [...handlers,
      defineHandler({ name: 'more', on: 'experience.gaining', doc: 'x', run: (_, event) => { event.amount *= 2 } }),
      defineHandler({ name: 'cheaper', on: 'level.costing', doc: 'x', run: (_, event) => { event.experience /= 2 } }),
    ])
    const t = new Table(c)
    const [a, b] = [t.hero(soldier('A', { feats: ['feature.quick'] })), t.hero(soldier('B'))]
    join(t, a, b)
    t.edit((w) => award(w, { reason: 'story', each: 500 }))
    expect(t.happened('experience').map((e) => [e.amount, e.reached])).toEqual([[1000, 2], [500, null]])
    expect(t.look((w) => progressOf(w, a))).toEqual({ level: 1, experience: 1000, from: 0, next: 1000, ready: 1 })
  })
  it('stay in the save, and old saves have none', () => {
    const t = table()
    const a = t.hero(soldier('A'))
    join(t, a)
    t.edit((w) => award(w, { reason: 'story', each: 70 }))
    const text = saveGame(t.state, '')
    const loaded = loadGame(text, content)
    expect(loaded.ok && loaded.state.creatures[a]!.experience).toBe(70)
    const old = JSON.parse(text)
    delete old.state.creatures[a].experience
    delete old.state.creatures[a].raised
    const older = loadGame(JSON.stringify(old), content)
    expect(older.ok && [older.state.creatures[a]!.experience, older.state.creatures[a]!.raised]).toEqual([0, []])
  })
})

describe('going up a level', () => {
  const ready = (level: number, spec: object = {}, c = content) => {
    const t = new Table(c)
    const a = t.hero(soldier('A', { classes: [{ id: 'class.soldier', level, choices: { trick: ['feature.trick-a'] } }], experience: 1_000_000, ...spec }))
    return { t, a }
  }
  it('needs the experience', () => {
    const t = table()
    const a = t.hero(soldier('A', { experience: 1999 }))
    expect(t.refused({ type: 'level-up', actor: a, into: 'class.soldier' })).toBe('not enough experience: 1999 of 2000')
    t.edit((w) => { w.creature(a).experience = 2000 })
    const before = t.stat(a, 'hp')
    t.do({ type: 'level-up', actor: a, into: 'class.soldier' })
    // d10 class: 6 on average, 2 from constitution, and Tough at level 2 gives 1 per level.
    expect(t.stat(a, 'hp') - before).toBe(6 + 2 + 2)
    expect(t.happened('level')).toMatchObject([{ who: a, level: 2, into: 'class.soldier' }])
    expect(t.refused({ type: 'level-up', actor: a, into: 'class.soldier' })).toBe('not enough experience: 2000 of 5000')
  })
  it('waits until the fight is over, and stops at the highest level', () => {
    const { t, a } = ready(1)
    t.fight({ [a]: [2, 2], [t.monster('creature.brute')]: [5, 5] })
    expect(t.refused({ type: 'level-up', actor: a, into: 'class.soldier' })).toBe('not during a fight')
    const low = ready(2, {}, game({ 'highest-level': 2 }))
    expect(low.t.refused({ type: 'level-up', actor: low.a, into: 'class.soldier' })).toBe('level 2 is the highest there is')
    expect(low.t.look((w) => progressOf(w, low.a))).toMatchObject({ next: null, ready: 0 })
  })
  it('takes feats, choices, ranks and an ability score along', () => {
    const { t, a } = ready(3, { feats: [], skills: { climb: 3 } })
    // Human: a feat at 1 and one more, and the one of level 3. The soldier has 2 points per level.
    expect(t.look((w) => openPicks(w, a))).toMatchObject({ feats: 3, skills: 3, raises: 0, choices: [] })
    t.do({ type: 'level-up', actor: a, into: 'class.soldier', feats: ['feature.reroll'], choices: { 'class.soldier': { trick: ['feature.trick-b'] } }, raise: ['str'], skills: { climb: 1, swim: 4 } })
    expect(t.stat(a, 'score.str')).toBe(17)
    expect(t.has(a, 'feature.reroll')).toBe(true)
    expect(t.state.creatures[a]).toMatchObject({ skills: { climb: 4, swim: 4 }, raised: ['str'] })
    expect(t.look((w) => checkBuild(w, a))).toEqual([])
    // There is room for two more feats, but this little world has only one: nothing is left to choose.
    expect(t.look((w) => openPicks(w, a))).toMatchObject({ feats: 0, skills: 0, raises: 0, choices: [] })
  })
  it('lets one choose later what was left open', () => {
    const { t, a } = ready(3)
    t.do({ type: 'level-up', actor: a, into: 'class.soldier' })
    expect(t.look((w) => openPicks(w, a))).toMatchObject({ raises: 1, choices: [{ progression: 'class.soldier', choice: 'trick', count: 1 }] })
    t.do({ type: 'level-up', actor: a, raise: ['con'] })
    expect(t.look((w) => openPicks(w, a).raises)).toBe(0)
    expect(t.state.creatures[a]!.progressions[0]!.level).toBe(4)
    expect(t.refused({ type: 'level-up', actor: a })).toBe('nothing is chosen')
    expect(t.refused({ type: 'level-up', actor: a, raise: ['str'] })).toBe('2 ability scores raised, but only 1 allowed.')
  })
  it('refuses what does not fit, but not what was wrong before', () => {
    const { t, a } = ready(1, { scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, skills: { climb: 5 } })
    const up = { type: 'level-up' as const, actor: a, into: 'class.soldier' }
    expect(t.refused({ ...up, choices: { 'class.soldier': { trick: ['feature.trick-b'] } } })).toMatch(/2 of 1 picks|needs STR 15/)
    expect(t.refused({ ...up, feats: ['feature.tough'] })).toBe('Tough is no feat')
    expect(t.refused({ ...up, feats: ['feature.nonsense'] })).toBe('there is no "feature.nonsense"')
    expect(t.refused({ ...up, skills: { climb: 1, swim: 2 } })).toMatch(/skill ranks/)
    expect(t.refused({ ...up, skills: { juggling: 1 } })).toBe('there is no skill "juggling"')
    // Five ranks were too many already.
    t.do(up)
  })
  it('opens a second class, with its archetype', () => {
    const { t, a } = ready(1, { classes: [{ id: 'class.mage', level: 1 }] })
    expect(t.refused({ type: 'level-up', actor: a, into: 'class.mage', archetypes: ['archetype.guard'] })).toMatch(/first level/)
    t.do({ type: 'level-up', actor: a, into: 'class.soldier', archetypes: ['archetype.guard'] })
    expect(t.has(a, 'feature.wall')).toBe(true)
    expect(t.state.creatures[a]!.progressions.map((p) => [p.id, p.level])).toEqual([['class.mage', 1], ['class.soldier', 1]])
  })
  it('gives new spell slots, which can be filled right away', () => {
    const t = table()
    const spells = { 'class.mage': { prepared: [{ spell: 'action.bolt', level: 1 }] } }
    const a = t.hero({ ...mage, classes: [{ id: 'class.mage', level: 2 }], spells, experience: 5000 })
    const open = () => t.look((w) => openPicks(w, a).spells)
    // Intelligence 14: one extra slot each of level 1 and 2. This mage has no cantrips to choose from.
    expect(open()).toEqual([{ book: 'class.mage', kind: 'prepared', level: 1, count: 1 }])
    const blast = { 'class.mage': { prepared: [{ spell: 'action.blast', level: 2 }] } }
    expect(t.refused({ type: 'level-up', actor: a, into: 'class.mage', spells: blast })).toBe('Blast does not fit into a slot of level 2.')
    t.do({ type: 'level-up', actor: a, into: 'class.mage', spells: { 'class.mage': { prepared: [{ spell: 'action.scare', level: 2 }] } } })
    expect(t.state.creatures[a]!.spellbooks['class.mage']!.prepared).toContainEqual({ spell: 'action.scare', level: 2, used: false })
  })
  it('lends a slot only as long as whatever gives it is worn', () => {
    const lending = game({}, [
      { id: 'item.lens', name: 'Lens', slot: 'ring', features: ['feature.lens'] },
      { id: 'feature.lens', name: 'Lens', kind: 'item-property', modifiers: [{ stat: 'slots.1', value: 1, when: { tag: 'class.mage' } }] },
    ])
    const t = new Table(lending)
    const bolt = { spell: 'action.bolt', level: 1 }
    // Level 1 and intelligence 14: two spells of level 1. The lens makes it three.
    const a = t.hero({ ...mage, spells: { 'class.mage': { prepared: [bolt, bolt] } }, equipment: [{ item: 'item.lens' }] })
    const lens = Object.values(t.state.items).find((i) => i.base === 'item.lens')!.id
    const left = () => t.look((w) => castable(w, a)).find((o) => o.spell === 'action.bolt')!.left
    const use = () => t.edit((w) => { w.creature(a).spellbooks['class.mage']!.prepared.find((p) => !p.used)!.used = true })
    expect(left()).toBe(2)
    t.do({ type: 'level-up', actor: a, spells: { 'class.mage': { prepared: [bolt] } } })
    expect(left()).toBe(3)
    t.edit((w) => unequip(w, lens))
    expect(left()).toBe(2)
    use(); use()
    expect(left()).toBe(0)
    t.edit((w) => equip(w, a, lens, 'ring-1'))
    expect(left()).toBe(1)
    t.edit((w) => rest(w, [a]))
    expect(left()).toBe(3)
  })
  it('gives at least one skill point per level, however low the intelligence', () => {
    const { t, a } = ready(1, { scores: { str: 10, dex: 10, con: 10, int: 3, wis: 10, cha: 10 } })
    expect(t.look((w) => openPicks(w, a).skills)).toBe(1)
  })
  it('shows what there is to choose, and why not', () => {
    const { t, a } = ready(3, { scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } })
    const options = t.look((w) => featureOptions(w, a, { progression: 'class.soldier', choice: 'trick' }))
    expect(options.map((o) => [o.name, o.because, o.taken])).toEqual([['Trick A', [], true], ['Trick B', ['Trick B needs STR 15.'], false]])
    expect(t.look((w) => featureOptions(w, a, 'feat')).map((o) => o.id)).toEqual(['feature.reroll'])
  })
  it('can be looked at before it is done', () => {
    const { t, a } = ready(1)
    const after = levelPreview(t.state, content, a, { into: 'class.soldier' })
    expect(after.creatures[a]!.progressions[0]!.level).toBe(2)
    expect(t.state.creatures[a]!.progressions[0]!.level).toBe(1)
    expect(whyNot(t.state, { type: 'level-up', actor: a, into: 'class.soldier' }, content)).toBeNull()
  })
  it('tells the features that listen', () => {
    const c = game({}, [{ id: 'feature.proud', name: 'Proud', kind: 'feat', state: { kills: 0 }, on: { 'level.gained': { as: 'who', handler: 'grow' } } }],
      [...handlers, defineHandler({ name: 'grow', on: 'level.gained', doc: 'x', run: (ctx, event) => { ctx.instance.state['kills'] = event.level } })])
    const { t, a } = ready(1, { feats: ['feature.proud'] }, c)
    t.do({ type: 'level-up', actor: a, into: 'class.soldier' })
    expect(Object.values(t.state.instances).find((i) => i.feature === 'feature.proud')!.state).toEqual({ kills: 2 })
  })
})
