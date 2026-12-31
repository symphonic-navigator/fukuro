// More talents for rogues. What they do is said in the Core Rulebook and the Advanced Player's Guide.
import { describe, expect, it } from 'vitest'
import { actionDc, buildFaults, featureOptions, openPicks, optionsFor, spellbooks, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const TENS = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
/** A halfling with Strength 12, Dexterity 16 and Intelligence 14 after everything. */
const rogue = (level: number, talents: string[] = [], more: Partial<HeroSpec> = {}, choices: Record<string, string[]> = {}): HeroSpec =>
  ({ name: 'R', ancestry: 'ancestry.halfling', scores: { ...TENS, str: 14, dex: 14, int: 14 }, classes: [{ id: 'class.rogue', level, choices: { ...(talents.length > 0 ? { talent: talents.map((t) => `feature.${t}`) } : {}), ...choices } }], ...more })
const at = (spec: HeroSpec) => { const t = new Table(content); return { t, id: t.hero(spec) } }
const faultsOf = (spec: HeroSpec) => { const { t, id } = at(spec); return t.look((w) => buildFaults(w, id)).map((f) => f.text) }
const swords = { equipment: [{ item: 'item.short-sword' }] }
/** The rogue and a friend on both sides of an ogre that can take a lot. */
function flanking(spec: HeroSpec) {
  const t = new Table(content)
  const [a, b, friend] = [t.hero(spec), t.monster('creature.ogre'), t.hero({ name: 'F', ancestry: 'ancestry.human', scores: TENS, classes: [{ id: 'class.fighter', level: 1 }], equipment: [{ item: 'item.longsword' }] })]
  t.edit((w) => { w.creature(b).damage = -200 })
  t.fight({ [a]: [2, 3], [b]: [3, 2], [friend]: [5, 3] }).turnOf(a)
  return { t, a, b, friend, strike: (...dice: number[]) => { t.turnOf(a).dice(...dice); return t.do({ type: 'attack', actor: a, target: b }, 'yes') } }
}
const count = (t: Table, who: string, feature: string) => Object.values(t.state.instances).filter((i) => i.feature === `feature.${feature}` && i.bearer.id === who).length

describe('talents that are feats', () => {
  it('Combat Trick opens a choice of a combat feat', () => {
    const { t, id } = at(rogue(2, ['combat-trick'], swords))
    expect(t.look((w) => openPicks(w, id)).choices).toEqual([{ progression: 'class.rogue', choice: 'combat-trick', count: 1 }])
    const offered = t.look((w) => featureOptions(w, id, { progression: 'class.rogue', choice: 'combat-trick' })).map((o) => o.id)
    expect(offered).toContain('feature.dodge')
    expect(offered).not.toContain('feature.iron-will')
    const picked = at(rogue(2, ['combat-trick'], swords, { 'combat-trick': ['feature.dodge'] }))
    expect(picked.t.has(picked.id, 'feature.dodge')).toBe(true)
    expect(faultsOf(rogue(2, ['combat-trick'], swords, { 'combat-trick': ['feature.dodge'] }))).toEqual([])
    expect(faultsOf(rogue(2, ['bleeding-attack'], swords, { 'combat-trick': ['feature.dodge'] })).join()).toMatch(/no choice "combat-trick"/)
  })
  it('Weapon Training opens Weapon Focus, and nothing else', () => {
    const { t, id } = at(rogue(2, ['weapon-training']))
    expect(t.look((w) => featureOptions(w, id, { progression: 'class.rogue', choice: 'weapon-training-focus' })).map((o) => o.id)).toEqual(['feature.weapon-focus'])
    expect(faultsOf(rogue(2, ['weapon-training'], {}, { 'weapon-training-focus': ['feature.weapon-focus:item.short-sword'] }))).toEqual([])
  })
})

describe('tricks of a sneak attack', () => {
  it('Befuddling Strike: -2 on attacks against the rogue, for 1d4 rounds, and against nobody else', () => {
    const { t, a, b, friend, strike } = flanking(rogue(2, ['befuddling-strike'], swords))
    const against = (who: string) => t.stat(b, 'attack', { target: who, tags: ['melee'] })
    const before = [against(a), against(friend)]
    // To hit, the sword, the sneak attack, the rounds.
    strike(18, 3, 4, 3)
    expect([against(a), against(friend)]).toEqual([before[0]! - 2, before[1]])
    expect(Object.values(t.state.instances).find((i) => i.feature === 'feature.befuddled')!.ends).toEqual([{ on: 'rounds', left: 3, creature: a }])
  })
  it('Offensive Defense: +1 on armor class against the victim for each die, for a round', () => {
    const { t, a, b, friend, strike } = flanking(rogue(5, ['offensive-defense', 'slow-reactions'], swords))
    const bonus = (against: string) => t.stat(b, 'attack', { target: against, tags: ['melee'] })
    const before = [bonus(a), bonus(friend)]
    strike(18, 3, 4, 3, 2)
    expect([bonus(a), bonus(friend)]).toEqual([before[0]! - 3, before[1]])
    t.do({ type: 'end-turn', actor: a })
    for (const _ of [1, 2]) t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
    expect(bonus(a)).toBe(before[0])
  })
  it('neither works without a sneak attack', () => {
    const { t, a, b, friend } = flanking(rogue(4, ['befuddling-strike', 'offensive-defense'], swords))
    t.edit((w) => { w.state.encounter!.positions[friend] = { x: 12, y: 12, layer: 0 } })
    t.turnOf(a).dice(18, 3)
    t.do({ type: 'attack', actor: a, target: b })
    expect([count(t, b, 'befuddled'), count(t, b, 'kept-at-bay')]).toEqual([0, 0])
  })
  it('Assault Leader: once a day a miss beside a friend becomes the blow of that friend', () => {
    const { t, a, b, friend, strike } = flanking(rogue(2, ['assault-leader'], swords))
    strike(2, 19, 5)
    const blows = t.happened('attack')
    expect(blows.map((e) => [e.attacker, e.outcome])).toEqual([[a, 'miss'], [friend, 'hit']])
    expect(blows[1]!.target).toBe(b)
    t.edit((w) => { w.state.encounter!.opportunities = {} })
    strike(2)
    expect(t.happened('attack').map((e) => e.attacker)).toEqual([a])
  })
})

describe('getting out of trouble', () => {
  it('Stand Up: free, but it still provokes', () => {
    for (const [talents, move] of [[['stand-up'], 1], [['slow-reactions'], 0]] as const) {
      const { t, a, b } = flanking(rogue(2, [...talents], swords))
      t.edit((w) => { w.applyFeature(a, 'feature.prone', { source: b }) })
      t.turnOf(a)
      expect(t.look((w) => optionsFor(w, a)).standUpCost).toBe(move === 1 ? 'free' : 'move')
      t.dice(1)
      t.do({ type: 'stand-up', actor: a }, 'yes')
      expect([t.has(a, 'feature.prone'), t.state.encounter!.turns[a]!.move, t.happened('attack').length]).toEqual([false, move, 1])
    }
  })
  it('Resiliency: once a day a blow that would have felled them leaves them standing for a minute', () => {
    const { t, a, b } = flanking(rogue(4, ['resiliency'], swords))
    const full = t.hp(a)
    const hit = (hp: number) => t.edit((w) => { w.creature(a).damage = full - 1; w.damage({ target: a, source: b, parts: [{ amount: 1 + hp, type: 'slashing', label: 'x' }] }) })
    hit(3)
    // 3 below 0, and level 4.
    expect([t.hp(a), t.has(a, 'feature.dying')]).toEqual([1, false])
    t.edit((w) => w.removeFeature(a, 'feature.resilient', 'over'))
    expect([t.hp(a), t.has(a, 'feature.dying')]).toEqual([-3, true])
    const again = flanking(rogue(4, ['resiliency'], swords))
    again.t.edit((w) => w.spend(again.a, 'resiliency'))
    again.t.edit((w) => w.damage({ target: again.a, source: again.b, parts: [{ amount: full + 3, type: 'slashing', label: 'x' }] }))
    expect(again.t.has(again.a, 'feature.dying')).toBe(true)
  })
  it('Resiliency is kept for a blow it can help against', () => {
    const { t, a, b } = flanking(rogue(4, ['resiliency'], swords))
    t.edit((w) => w.damage({ target: a, source: b, parts: [{ amount: t.hp(a) + 6, type: 'slashing', label: 'x' }] }))
    expect([t.has(a, 'feature.dying'), t.look((w) => w.usesLeft(a, 'resiliency'))]).toEqual([true, 1])
  })
})

describe('talents outside of fights', () => {
  it.each([['charmer', 'diplomacy'], ['honeyed-words', 'bluff'], ['hard-to-fool', 'sense-motive'], ['fast-fingers', 'sleight-of-hand']])('%s: the first check of the day with %s takes the better of two dice', (talent, skill) => {
    const { t, id } = at(rogue(2, [talent], { skills: { [skill]: 1 } }))
    const roll = (...dice: number[]) => { t.dice(...dice); return t.edit((w) => w.skillCheck(id, skill, 15)).natural }
    expect([roll(4, 17), roll(4, 17)]).toEqual([17, 4])
    const other = at(rogue(2, [talent]))
    other.t.dice(4, 17)
    expect(other.t.edit((w) => w.skillCheck(other.id, 'climb', 15)).natural).toBe(4)
  })
  it('Canny Observer: +4 to find what is hidden', () => {
    const { t, id } = at(rogue(2, ['canny-observer']))
    const more = (tags: string[]) => t.stat(id, 'skill.perception', { tags }) - t.stat(id, 'skill.perception')
    expect([more(['searching']), more(['noticing']), more([])]).toEqual([4, 4, 0])
  })
  it('Follow Clues: Perception stands in for Survival when following tracks', () => {
    const { t, id } = at(rogue(2, ['follow-clues'], { skills: { perception: 2 } }))
    expect(t.stat(id, 'skill.survival', { tags: ['tracking'] })).toBe(t.stat(id, 'skill.perception'))
    expect(t.stat(id, 'skill.survival')).toBeLessThan(t.stat(id, 'skill.perception'))
  })
  it('Survivalist: Heal and Survival become class skills', () => {
    const with3 = (talent: string, skill: string) => { const { t, id } = at(rogue(2, [talent], { skills: { [skill]: 1 } })); return t.stat(id, `skill.${skill}`) }
    expect(['heal', 'survival'].map((s) => with3('survivalist', s) - with3('charmer', s))).toEqual([3, 3])
  })
  it('Fast Stealth: sneaks as fast as others walk', () => {
    const { t, id } = at(rogue(2, ['fast-stealth']))
    expect(t.look((w) => w.rule(id, 'sneaks-at-full-speed'))).toBe(true)
  })
})

describe('the ready-made rogue', () => {
  it('still has nothing left to choose', () => {
    for (const level of [1, 2, 3, 4, 5]) {
      const { t, id } = at(hero('rogue', level))
      expect(t.look((w) => [buildFaults(w, id), openPicks(w, id).choices])).toEqual([[], []])
    }
  })
  it('Minor Magic: a cantrip three times a day, DC 10 + Intelligence', () => {
    const { t, a: id } = flanking(rogue(2, ['minor-magic:daze']))
    const daze = 'action.minor-magic-daze'
    const option = t.look((w) => optionsFor(w, id)).actions.find((it) => it.id === daze)!
    expect([option.uses, t.look((w) => actionDc(w, id, content.action(daze)))]).toEqual([3, 12])
    expect(t.look((w) => spellbooks(w, id))).toEqual([])
    expect(faultsOf(rogue(2, ['minor-magic:daze'], { scores: { ...TENS, int: 9 } })).join()).toMatch(/needs INT 10/)
  })
  it('Minor Magic knows each attacking cantrip of the wizards', () => {
    for (const spell of ['acid-splash', 'disrupt-undead', 'flare', 'jolt', 'sotto-voce', 'touch-of-fatigue']) expect([spell, faultsOf(rogue(2, [`minor-magic:${spell}`])), content.action(`action.minor-magic-${spell}`).uses]).toEqual([spell, [], 'minor-magic'])
  })
  it('Major Magic: needs Minor Magic and Intelligence 11, twice a day, DC 11 + Intelligence, with the level as caster level', () => {
    expect(faultsOf(rogue(4, ['minor-magic:daze', 'major-magic:magic-missile']))).toEqual([])
    expect(faultsOf(rogue(2, ['major-magic:magic-missile'])).join()).toMatch(/Minor Magic/)
    const { t, a, b } = flanking(rogue(5, ['minor-magic:daze', 'major-magic:magic-missile']))
    const missiles = 'action.major-magic-magic-missile'
    t.turnOf(a).dice(1, 2, 3)
    const before = t.state.creatures[b]!.damage
    // The third missile comes at caster level 5.
    t.do({ type: 'use', actor: a, action: missiles, targets: [b, b, b] })
    expect([t.state.creatures[b]!.damage - before, t.look((w) => w.usesLeft(a, 'major-magic'))]).toEqual([9, 1])
    expect(t.look((w) => actionDc(w, a, content.action('action.major-magic-color-spray')))).toBe(13)
  })
  it('every talent says what it does and what it looks like', () => {
    const talents = content.tagged('rogue-talent')
    expect(talents.length).toBeGreaterThanOrEqual(18)
    for (const it of talents) expect([it.id, it.text !== undefined, it.kind]).toEqual([it.id, true, 'choice'])
  })
})
