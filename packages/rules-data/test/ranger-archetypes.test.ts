// Two other ways to be a ranger. Freebooter: numbers of the rulebook. Field Operative: our own, see docs/rulings.
import { describe, expect, it } from 'vitest'
import { buildFaults, featureOptions, heroKinds, isClassSkill, makeHero, openPicks, optionsFor, outlook, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { loadRules } from '../src/node.ts'

const content = loadRules()
const TENS = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
const ranger = (level: number, archetype: string | null, choices: Record<string, string[]> = {}): HeroSpec =>
  ({ name: 'X', equipment: [{ item: 'item.short-sword' }], ancestry: 'ancestry.halfling', scores: TENS, classes: [{ id: 'class.ranger', level, choices, ...(archetype ? { archetypes: [`archetype.${archetype}`] } : {}) }] })
function crew(spec: HeroSpec, far = false) {
  const t = new Table(content)
  const fighter = (name: string): HeroSpec => ({ name, equipment: [{ item: 'item.short-sword' }], ancestry: 'ancestry.halfling', scores: TENS, classes: [{ id: 'class.fighter', level: 1 }] })
  const [a, friend, one, two] = [t.hero(spec), t.hero(fighter('F')), t.monster('creature.orc'), t.monster('creature.orc')]
  // 6 squares are 30 feet.
  t.fight({ [a]: [2, 5], [friend]: [far ? 9 : 8, 5], [one]: [3, 5], [two]: [3, 9] }).turnOf(a)
  const against = (who: string, target: string, tags: string[] = ['melee']) => [t.stat(who, 'attack', { target, tags }), t.stat(who, 'damage.weapon', { target, tags })]
  const use = (action: string, ...targets: string[]) => t.do({ type: 'use', actor: a, action: `action.${action}`, ...(targets.length ? { targets } : {}) })
  return { t, a, friend, one, two, against, use }
}
const more = (before: number[], now: number[]) => now.map((n, i) => n - before[i]!)

describe('Freebooter', () => {
  it.each([[1, 1], [4, 1], [5, 2]])('level %i: +%i on attacks and damage against one enemy, for friends within 30 feet', (level, bonus) => {
    const { a, friend, one, two, against, use, t } = crew(ranger(level, 'freebooter'))
    const before = [against(a, one), against(friend, one)]
    use('freebooters-bane', one)
    expect([more(before[0]!, against(a, one)), more(before[1]!, against(friend, one))]).toEqual([[bonus, bonus], [bonus, bonus]])
    expect(more(before[0]!, against(a, two))).toEqual([0, 0])
    expect(t.state.encounter!.turns[a]!.move).toBe(0)
    t.turnOf(a)
    use('freebooters-bane', two)
    expect([more(before[0]!, against(a, one)), more(before[0]!, against(a, two))]).toEqual([[0, 0], [bonus, bonus]])
  })
  it('whoever is farther away has nothing of it', () => {
    const { friend, one, against, use } = crew(ranger(1, 'freebooter'), true)
    const before = against(friend, one)
    use('freebooters-bane', one)
    expect(against(friend, one)).toEqual(before)
  })
  it('level 4: another +2 for whoever flanks with one of the crew', () => {
    const { t, a, friend, one, against, use } = crew(ranger(4, 'freebooter'))
    t.edit((w) => { w.state.encounter!.positions[friend] = { x: 4, y: 5, layer: 0 } })
    const before = against(a, one, ['melee', 'flanking'])[0]!
    use('freebooters-bond')
    expect([against(a, one, ['melee', 'flanking'])[0]! - before, against(a, one)[0]! - against(a, one, ['melee', 'flanking'])[0]!]).toEqual([2, -2])
  })
  it('has no favored enemy and no bond with an animal to choose', () => {
    const t = new Table(content)
    const id = t.hero(ranger(5, 'freebooter'))
    expect(t.look((w) => openPicks(w, id)).choices.map((c) => c.choice)).toEqual(['combat-style', 'favored-terrain'])
  })
})

describe('Field Operative', () => {
  it.each([[1, [1, 2]], [5, [2, 4]]])('level %i: the dossier is worth %j against one enemy, and nothing against others', (level, bonus) => {
    const { a, friend, one, two, against, use, t } = crew(ranger(level, 'field-operative'))
    const before = [against(a, one), against(friend, one)]
    const look = (target: string) => t.stat(a, 'skill.bluff', { target })
    const bluff = look(one)
    use('open-dossier', one)
    expect([more(before[0]!, against(a, one)), more(before[1]!, against(friend, one)), more(before[0]!, against(a, two))]).toEqual([bonus, [0, 0], [0, 0]])
    expect([look(one) - bluff, look(two) - bluff]).toEqual([2, 0])
    t.turnOf(a)
    use('open-dossier', two)
    expect([more(before[0]!, against(a, one)), more(before[0]!, against(a, two))]).toEqual([[0, 0], bonus])
  })
  it('a cover identity: class skills of the town, and half the level on Bluff and Disguise', () => {
    const t = new Table(content)
    const [plain, spy] = [t.hero(ranger(4, null)), t.hero(ranger(4, 'field-operative'))]
    const skills = ['bluff', 'diplomacy', 'disable-device', 'disguise', 'knowledge-local', 'sense-motive', 'sleight-of-hand']
    expect(skills.map((s) => [t.look((w) => isClassSkill(w, plain, `skill.${s}`)), t.look((w) => isClassSkill(w, spy, `skill.${s}`))])).toEqual(skills.map(() => [false, true]))
    expect(['bluff', 'disguise', 'diplomacy'].map((s) => t.stat(spy, `skill.${s}`) - t.stat(plain, `skill.${s}`))).toEqual([2, 2, 0])
  })
  it('loose ends: 1d6 more from level 4 on, only against the one in the dossier, and only flanked or caught out', () => {
    const hurt = (level: number, open: boolean, flank: boolean) => {
      const { t, a, friend, one, use } = crew(ranger(level, 'field-operative'))
      t.edit((w) => { w.creature(one).damage = -200; if (flank) w.state.encounter!.positions[friend] = { x: 4, y: 5, layer: 0 } })
      if (open) use('open-dossier', one)
      t.turnOf(a)
      t.dice(18, 3, 3, 3)
      const e = t.do({ type: 'attack', actor: a, target: one }).find((it) => it.type === 'damage')
      return e?.type === 'damage' ? e.parts.some((p) => p.label === 'Loose Ends') : null
    }
    expect([hurt(4, true, true), hurt(4, true, false), hurt(4, false, true), hurt(3, true, true)]).toEqual([true, false, false, false])
  })
  it('a trick of the trade at level 3', () => {
    const t = new Table(content)
    const id = t.hero(ranger(3, 'field-operative', { tradecraft: ['feature.picks-in-the-boot'] }))
    const plain = t.hero(ranger(3, 'field-operative'))
    expect(t.look((w) => featureOptions(w, plain, { progression: 'class.ranger', choice: 'tradecraft' })).map((o) => o.name)).toEqual(['One Step Ahead', 'Picks in the Boot', 'Soft Soles'])
    expect(t.stat(id, 'skill.disable-device') - t.stat(plain, 'skill.disable-device')).toBe(1)
    expect(t.look((w) => w.rule(id, 'disarms-magic-traps'))).toBe(true)
  })
  it('has no wild empathy', () => {
    const { t, a } = crew(ranger(5, 'field-operative'))
    expect(t.look((w) => optionsFor(w, a).actions.map((o) => o.id)).filter((it) => it.includes('empathy'))).toEqual([])
  })
})

it('both want the place of the favored enemy, so nobody is both', () => {
  const t = new Table(content)
  const spec = ranger(1, 'freebooter')
  spec.classes[0]!.archetypes!.push('archetype.field-operative')
  const id = t.hero(spec)
  expect(t.look((w) => buildFaults(w, id)).map((f) => f.text)).toContain('Field Operative and Freebooter both replace Favored Enemy.')
})
it.each(['freebooter', 'field-operative'])('a new %s has nothing left to choose, and the levels to come say what is different', (name) => {
  const archetype = `archetype.${name}`
  const made = makeHero(content, heroKinds(content).find((k) => k.class === 'class.ranger')!, { name: 'X', ancestry: 'ancestry.human', archetypes: [archetype] })
  expect([made.open.choices, made.faults]).toEqual([[], []])
  const steps = outlook(content, 'class.ranger', [archetype])
  expect(steps.filter((s) => s.name === 'Favored Enemy').every((s) => s.out !== undefined)).toBe(true)
})
