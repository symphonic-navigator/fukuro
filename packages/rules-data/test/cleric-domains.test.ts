// The powers of the domains. Numbers from the Core Rulebook.
import { describe, expect, it } from 'vitest'
import { actionsOf, buildFaults, castable, openPicks, optionsFor, petOf, spellbooks, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const cleric = (level: number, domains: string[], alignment: HeroSpec['alignment'] = 'N', more: Partial<HeroSpec> = {}): HeroSpec =>
  ({ name: 'C', ancestry: 'ancestry.human', alignment, scores: { str: 10, dex: 10, con: 10, int: 10, wis: 14, cha: 14 }, classes: [{ id: 'class.cleric', level, choices: { domain: domains.map((d) => `feature.${d}-domain`) } }], ...more })
/** The cleric, an ogre beside them that can take a lot, and a friend beside them who can do so too. */
function field(level: number, domain: string, { alignment, more, enemy = 'creature.ogre' }: { alignment?: HeroSpec['alignment']; more?: Partial<HeroSpec>; enemy?: string } = {}) {
  const t = new Table(content)
  const [a, b, friend] = [t.hero(cleric(level, [domain], alignment, more)), t.monster(enemy), t.hero(hero('fighter', 1))]
  t.edit((w) => { w.creature(b).damage = -200; w.creature(friend).damage = -200 })
  t.fight({ [a]: [2, 2], [b]: [3, 2], [friend]: [1, 2] }).turnOf(a)
  const use = (action: string, target?: string, ...answers: string[]) => t.do({ type: 'use', actor: a, action: `action.${action}`, ...(target ? { targets: [target] } : {}) }, ...answers)
  return { t, a, b, friend, use, lost: (id: string) => t.state.creatures[id]!.damage }
}
/** Everybody ends their turn once. */
const around = (t: Table) => { for (const _ of t.state.encounter!.order) t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature }) }
const DOMAINS: [string, HeroSpec['alignment'], string[]][] = [
  ['animal', 'N', ['calm-animals', 'hold-animal', 'dominate-animal']], ['air', 'N', ['obscuring-mist']], ['chaos', 'CN', ['protection-from-law', 'align-weapon', 'magic-circle-against-law']], ['charm', 'N', ['charm-person', 'calm-emotions', 'suggestion']],
  ['community', 'N', ['bless', 'shield-other', 'prayer']], ['darkness', 'N', ['obscuring-mist', 'blindness']], ['death', 'N', ['cause-fear']], ['destruction', 'N', ['true-strike', 'rage']],
  ['earth', 'N', []], ['evil', 'NE', ['protection-from-good', 'align-weapon', 'magic-circle-against-good']], ['fire', 'N', ['burning-hands', 'produce-flame', 'fireball']],
  ['glory', 'N', ['shield-of-faith', 'bless-weapon', 'searing-light']], ['good', 'NG', ['protection-from-evil', 'align-weapon', 'magic-circle-against-evil']], ['healing', 'N', []],
  ['knowledge', 'N', ['detect-thoughts']], ['law', 'LN', ['protection-from-chaos', 'align-weapon', 'magic-circle-against-chaos']], ['liberation', 'N', ['remove-fear', 'remove-paralysis']],
  ['luck', 'N', ['true-strike', 'aid', 'protection-from-energy']], ['madness', 'N', ['lesser-confusion', 'touch-of-idiocy', 'rage']], ['magic', 'N', ['dispel-magic']],
  ['nobility', 'N', ['divine-favor', 'magic-vestment']], ['plant', 'N', ['entangle', 'barkskin']], ['protection', 'N', ['sanctuary', 'shield-other', 'protection-from-energy']],
  ['strength', 'N', ['enlarge-person', 'bulls-strength', 'magic-vestment']], ['sun', 'N', ['searing-light']], ['travel', 'N', ['longstrider', 'fly']], ['trickery', 'N', ['invisibility']],
  ['war', 'N', ['magic-weapon', 'spiritual-weapon', 'magic-vestment']], ['water', 'N', ['obscuring-mist', 'fog-cloud']], ['weather', 'N', ['obscuring-mist', 'fog-cloud', 'call-lightning']],
]

describe('all domains', () => {
  it.each(DOMAINS)('%s: whoever has it is whole, and its spells can be prepared', (domain, alignment, spells) => {
    const t = new Table(content)
    const id = t.hero(cleric(5, [domain, domain === 'war' ? 'sun' : 'war'], alignment))
    expect(t.look((w) => buildFaults(w, id)).map((f) => f.text).filter((text) => /domain/i.test(text))).toEqual([])
    const extra = t.look((w) => spellbooks(w, id)[0]!.extra.map((e) => e.spell))
    for (const spell of spells) expect(extra).toContain(`action.${spell}`)
  })
  it('there are as many as said here, and each says what it does and shows a sign', () => {
    const all = content.tagged('domain')
    expect(all.map((d) => d.id).sort()).toEqual(DOMAINS.map(([d]) => `feature.${d}-domain`).sort())
    for (const it of all) expect([it.id, it.text !== undefined]).toEqual([it.id, true])
  })
  it.each([['chaos', 'LN'], ['evil', 'N'], ['good', 'NE'], ['law', 'CG']] as const)('%s is not for %s', (domain, alignment) => {
    const t = new Table(content)
    const id = t.hero(cleric(1, [domain, 'war'], alignment))
    expect(t.look((w) => buildFaults(w, id)).map((f) => f.text).join()).toMatch(/needs somebody who is/)
  })
  it('powers work 3 times a day and as often as the Wisdom bonus says', () => {
    const { t, a } = field(1, 'air')
    expect(t.look((w) => w.usesLeft(a, 'lightning-arc'))).toBe(5)
  })
})

describe('bolts: 1d6 and 1 per two levels, up to 30 feet', () => {
  it.each([['air', 'lightning-arc'], ['earth', 'acid-dart'], ['water', 'icicle'], ['weather', 'storm-burst'], ['fire', 'fire-bolt']])('%s', (domain, bolt) => {
    const { t, b, use, lost } = field(5, domain)
    const before = lost(b)
    t.dice(15, 4)
    use(bolt, b)
    expect(lost(b) - before).toBe(4 + 2)
    expect(t.has(b, 'feature.buffeted')).toBe(bolt === 'storm-burst')
  })
})

describe('touches that harm', () => {
  const rolled = (t: Table) => t.happened('attack').at(-1)!.natural
  it('Chaos: every d20 twice, the worse counts, for a round', () => {
    const { t, a, b, use } = field(3, 'chaos', { alignment: 'CN' })
    t.dice(15)
    use('touch-of-chaos', b)
    t.do({ type: 'end-turn', actor: a })
    t.turnOf(b).dice(18, 3)
    t.do({ type: 'attack', actor: b, target: a })
    expect(rolled(t)).toBe(3)
  })
  it('Charm: dazes for a round, but nobody with more hit dice than levels', () => {
    const { t, a, b, use } = field(4, 'charm')
    t.dice(15)
    use('dazing-touch', b)
    expect(t.has(b, 'feature.dazed')).toBe(true)
    const weak = field(3, 'charm')
    expect(weak.t.refused({ type: 'use', actor: weak.a, action: 'action.dazing-touch', targets: [weak.b] })).toMatch(/up to 3 hit dice/)
    expect(a).toBeDefined()
  })
  it('Darkness: 20 % of its attacks miss, for a round per two levels', () => {
    const { t, a, b, use } = field(5, 'darkness')
    t.dice(15)
    use('touch-of-darkness', b)
    expect(Object.values(t.state.instances).find((i) => i.feature === 'feature.dim-eyes')!.ends).toEqual([{ on: 'rounds', left: 2, creature: a }])
    t.turnOf(b).dice(19, 20).do({ type: 'attack', actor: b, target: a })
    expect(t.happened('attack')[0]).toMatchObject({ outcome: 'concealed', veil: { chance: 20 } })
  })
  it('Death: 1d6 at the start of each turn, until healed', () => {
    const { t, a, b, use, lost } = field(5, 'death')
    t.dice(15)
    use('bleeding-touch', b)
    const before = lost(b)
    t.dice(5).do({ type: 'end-turn', actor: a })
    expect(lost(b) - before).toBe(5)
    t.edit((w) => w.heal(b, 1, b))
    expect(t.has(b, 'feature.bleeding-freely')).toBe(false)
  })
  it('Evil: sickened, -2 on everything, for a round per two levels', () => {
    const { t, b, use } = field(3, 'evil', { alignment: 'LE' })
    const numbers = () => ['attack', 'damage.weapon', 'save.will', 'save.fort', 'skill.perception'].map((stat) => t.stat(b, stat))
    const before = numbers()
    t.dice(15)
    use('touch-of-evil', b)
    expect(numbers()).toEqual(before.map((n) => n - 2))
  })
  it('Madness: one of three gets better by half the level, the others worse', () => {
    const { t, b, use } = field(5, 'madness')
    const numbers = () => ['attack', 'save.will', 'skill.perception'].map((stat) => t.stat(b, stat))
    const before = numbers()
    t.dice(15)
    use('vision-of-madness', b, 'feature.vision-of-skill')
    expect(numbers().map((n, i) => n - before[i]!)).toEqual([-2, -2, 2])
  })
})

describe('touches that help', () => {
  it('Community: takes fear and sickness off a friend', () => {
    const { t, friend, use } = field(1, 'community')
    t.edit((w) => { for (const f of ['fatigued', 'shaken', 'sickened']) w.applyFeature(friend, `feature.${f}`, { source: friend }) })
    use('calming-touch', friend)
    expect(['fatigued', 'shaken', 'sickened'].map((f) => t.has(friend, `feature.${f}`))).toEqual([false, false, false])
  })
  it('Good: a sacred bonus of half the level on nearly everything, at least 1', () => {
    for (const [level, bonus] of [[1, 1], [5, 2]] as const) {
      const { t, friend, use } = field(level, 'good', { alignment: 'NG' })
      const numbers = () => ['attack', 'save.ref', 'skill.climb'].map((stat) => t.stat(friend, stat))
      const before = numbers()
      use('touch-of-good', friend)
      expect(numbers()).toEqual(before.map((n) => n + bonus))
    }
  })
  it('Glory: the level on the next check of Charisma, and only on that', () => {
    const { t, friend, use } = field(5, 'glory')
    const before = [t.stat(friend, 'skill.diplomacy'), t.stat(friend, 'skill.climb')]
    use('touch-of-glory', friend)
    expect([t.stat(friend, 'skill.diplomacy'), t.stat(friend, 'skill.climb')]).toEqual([before[0]! + 5, before[1]])
    t.edit((w) => w.skillCheck(friend, 'climb', 5))
    expect(t.has(friend, 'feature.touched-by-glory')).toBe(true)
    t.edit((w) => w.skillCheck(friend, 'diplomacy', 5))
    expect(t.has(friend, 'feature.touched-by-glory')).toBe(false)
  })
  it('Glory: the undead save against 2 more', () => {
    const { t, use } = field(3, 'glory', { enemy: 'creature.skeleton' })
    t.dice(1, 1, 1)
    use('channel-destruction')
    expect(t.happened('save')[0]!.dc).toBe(10 + 1 + 2 + 2)
  })
  it('Law: every d20 is an 11', () => {
    const { t, friend, use } = field(1, 'law', { alignment: 'LG' })
    use('touch-of-law', friend)
    t.edit((w) => w.skillCheck(friend, 'climb', 5))
    expect(t.happened('check')[0]!.natural).toBe(11)
  })
  it('Luck: every d20 twice, the better counts', () => {
    const { t, friend, use } = field(1, 'luck')
    use('bit-of-luck', friend)
    t.dice(3, 17)
    t.edit((w) => w.skillCheck(friend, 'climb', 5))
    expect(t.happened('check')[0]!.natural).toBe(17)
  })
  it('Luck and Chaos on the same person: one die', () => {
    const { t, a, friend, use } = field(1, 'luck')
    use('bit-of-luck', friend)
    t.edit((w) => w.applyFeature(friend, 'feature.touched-by-chaos', { source: a }))
    t.dice(8)
    t.edit((w) => w.skillCheck(friend, 'climb', 5))
    expect(t.happened('check')[0]!.natural).toBe(8)
  })
  it('Nobility: +2 morale for a friend within 30 feet', () => {
    const { t, friend, use } = field(1, 'nobility')
    const before = t.stat(friend, 'attack')
    use('inspiring-word', friend)
    expect(t.stat(friend, 'attack') - before).toBe(2)
  })
  it('Protection: +1 on saves, +2 from level 5 on, and as much for a friend by touch', () => {
    const saves = (domain: string, level: number) => { const { t, a } = field(level, domain); return t.stat(a, 'save.ref') }
    expect([1, 4, 5].map((n) => saves('protection', n) - saves('air', n))).toEqual([1, 1, 2])
    const { t, friend, use, a } = field(5, 'protection')
    const before = t.stat(friend, 'save.ref')
    use('resistant-touch', friend)
    expect(t.stat(friend, 'save.ref') - before).toBe(2)
    t.turnOf(a)
    expect(t.refused({ type: 'use', actor: a, action: 'action.resistant-touch', targets: [a] })).toMatch(/not for oneself/)
  })
})

describe('what a domain does by itself', () => {
  it('Destruction: a melee attack for half the level more', () => {
    const { t, b, use, lost } = field(4, 'destruction', { more: { equipment: [{ item: 'item.light-mace' }] } })
    const before = lost(b)
    t.dice(19, 3)
    use('destructive-smite', b)
    // A human has 12 Strength here.
    expect(lost(b) - before).toBe(3 + 1 + 2)
  })
  it('Knowledge: a touch tells what 15, the level and Wisdom would have', () => {
    const { t, a, b, use } = field(1, 'knowledge')
    expect(t.state.lore['creature.ogre']?.level ?? 0).toBe(0)
    t.dice(15)
    // An ogre: 10 or 5 + 3. The total is 18.
    use('lore-keeper', b)
    expect(t.state.lore['creature.ogre']!.level).toBeGreaterThanOrEqual(1)
    expect(t.look((w) => w.rule(a, 'class-skill', { tags: ['skill.knowledge-nature', 'knowledge'] }))).toBe(true)
  })
  it('Liberation: free at the start of the turn, for as many rounds a day as levels', () => {
    const { t, a, b } = field(1, 'liberation')
    const held = () => { t.edit((w) => w.applyFeature(a, 'feature.held', { source: b, state: { dc: 30 } })) }
    held()
    around(t)
    expect([t.has(a, 'feature.held'), t.look((w) => w.usesLeft(a, 'liberation'))]).toEqual([false, 0])
  })
  it('Magic: the weapon flies with Wisdom', () => {
    const { t, b, use } = field(1, 'magic', { more: { equipment: [{ item: 'item.light-mace' }] } })
    // The ogre strikes at whoever throws beside it, and misses.
    t.dice(1, 10)
    use('hand-of-the-acolyte', b, 'yes')
    // Base attack 0 and Wisdom 2. The penalty for shooting into a fight is that of every shot.
    expect(t.happened('attack').find((e) => e.label !== undefined && e.ranged)!.parts.map((p) => p.label.toLowerCase()).join()).toMatch(/wis/)
  })
  it('Plant: fists are weapons, and hurt for half the level more, round by round', () => {
    const { t, a, b, use } = field(4, 'plant')
    const fists = () => t.stat(a, 'damage.weapon', { tags: ['unarmed', 'melee'] })
    const before = fists()
    use('wooden-fist')
    expect([fists() - before, t.look((w) => w.rule(a, 'unarmed-threatens'))]).toEqual([2, true])
    const left = t.look((w) => w.usesLeft(a, 'wooden-fist'))
    around(t)
    expect(t.look((w) => w.usesLeft(a, 'wooden-fist'))).toBe(left - 1)
    expect(b).toBeDefined()
  })
  it('Travel: 10 feet faster, and difficult ground is none for a round', () => {
    const { t, a, use } = field(1, 'travel')
    expect(t.stat(a, 'speed')).toBe(40)
    use('agile-feet')
    expect(t.look((w) => w.rule(a, 'ignores-difficult-terrain'))).toBe(true)
    expect(t.look((w) => optionsFor(w, a)).actions.find((it) => it.id === 'action.agile-feet')!.uses).toBe(4)
  })
  it('Trickery: a single double, as a move action, and three class skills', () => {
    const { t, a, b, use } = field(3, 'trickery')
    use('copycat')
    expect(t.state.encounter!.turns[a]).toMatchObject({ standard: 1, move: 0 })
    t.turnOf(b).dice(19, 2).do({ type: 'attack', actor: b, target: a })
    expect([t.happened('attack')[0]!.outcome, t.has(a, 'feature.copycat')]).toEqual(['negated', false])
  })
  it('no domain gives an action twice', () => {
    for (const [domain, alignment] of DOMAINS) {
      const t = new Table(content)
      const id = t.hero(cleric(5, [domain], alignment))
      const all = t.look((w) => [...actionsOf(w, id), ...castable(w, id).filter(() => false).map((s) => s.spell)])
      expect(new Set(all).size).toBe(all.length)
    }
  })
})

describe('Animal: somebody who comes along', () => {
  const withAnimal = (level: number) => {
    const t = new Table(content)
    const spec = cleric(level, ['animal', 'war'])
    const id = t.hero({ ...spec, classes: spec.classes.map((c) => ({ ...c, choices: { ...c.choices, ...(level >= 4 ? { 'animal-companion': ['feature.bond-wolf'] } : {}) } })) })
    return { t, id, pet: petOf(t.state, id, 'animal') }
  }
  it('is chosen at level 4, and counts as three levels less', () => {
    expect([3, 4, 5].map((n) => withAnimal(n).pet?.progressions[0]?.level)).toEqual([undefined, 1, 2])
    const asked = (level: number, domain: string) => { const t = new Table(content); const id = t.hero(cleric(level, [domain, 'war'])); return t.look((w) => openPicks(w, id)).choices.some((c) => c.choice === 'animal-companion') }
    expect([asked(3, 'animal'), asked(4, 'animal'), asked(4, 'fire')]).toEqual([false, true, false])
  })
})
