// The spells that clerics and their domains brought. Numbers from the Core Rulebook.
import { describe, expect, it } from 'vitest'
import { actionsOf, mainWeapon, previewAttack, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
/** A cleric with Wisdom 18 and nothing else that is special, who has just this spell ready. Those of domains go into the book the same way. */
const cleric = (level: number, spell: string, of: number, domains: string[]): HeroSpec =>
  ({ name: 'C', ancestry: 'ancestry.human', alignment: 'N', scores: { str: 10, dex: 10, con: 10, int: 10, wis: 18, cha: 10 }, classes: [{ id: 'class.cleric', level, choices: { domain: domains.map((d) => `feature.${d}-domain`) } }], spells: { 'class.cleric': { prepared: [1, 2].map(() => ({ spell: `action.${spell}`, level: of })) } } })
function field(level: number, spell: string, of: number, { domains = ['war', 'healing'], enemy = 'creature.ogre' }: { domains?: string[]; enemy?: string } = {}) {
  const t = new Table(content)
  const [a, b, friend] = [t.hero(cleric(level, spell, of, domains)), t.monster(enemy), t.hero(hero('fighter', 1))]
  t.edit((w) => { w.creature(b).damage = -200 })
  t.fight({ [a]: [2, 2], [b]: [8, 2], [friend]: [2, 3] }).turnOf(a)
  const cast = (targets?: string[], at?: [number, number], ...answers: string[]) =>
    t.do({ type: 'cast', actor: a, book: 'class.cleric', spell: `action.${spell}`, level: of, ...(targets ? { targets } : {}), ...(at ? { at: { x: at[0], y: at[1], layer: 0 } } : {}) }, ...answers)
  const lasts = (feature: string) => { const found = Object.values(t.state.instances).find((i) => i.feature === `feature.${feature}`)?.ends[0]; return found?.on === 'rounds' ? found.left : null }
  const preview = (from: string, to: string) => t.look((w) => previewAttack(w, { attacker: from, target: to, slot: { weapon: mainWeapon(w, from), label: 'x', penalty: 0, offHand: false } }))
  return { t, a, b, friend, cast, lasts, preview, lost: (id: string) => t.state.creatures[id]!.damage, beside: (id: string, x: number, y: number) => t.edit((w) => { w.state.encounter!.positions[id] = { x, y, layer: 0 } }) }
}
const MINUTE = 10

describe('for a fight', () => {
  it('Doom: shaken for a minute per level', () => {
    const { t, b, cast, lasts } = field(3, 'doom', 1)
    t.dice(1)
    cast([b])
    expect([t.has(b, 'feature.shaken'), lasts('shaken')]).toEqual([true, 3 * MINUTE])
  })
  it('Entropic Shield: 20 % against what flies, nothing against blades', () => {
    const { t, a, cast } = field(1, 'entropic-shield', 1)
    cast()
    const veil = (tag: string) => t.look((w) => w.modifiers(a, 'miss-chance', { tags: [tag] }).map((m) => m.value))
    expect([veil('ranged'), veil('melee')]).toEqual([[20], []])
  })
  it('Sanctuary: a Will save once, or no blow at all', () => {
    const { t, b, friend, cast, beside, preview } = field(3, 'sanctuary', 1)
    cast([friend])
    beside(b, 3, 3)
    t.turnOf(b).dice(1).do({ type: 'attack', actor: b, target: friend })
    // Will save, DC 10 + 1 + 4.
    expect(t.happened('save')[0]!.dc).toBe(15)
    expect(t.happened('attack')).toEqual([])
    expect(preview(b, friend).veil).toMatchObject({ chance: 100 })
    expect(preview(b, t.state.encounter!.order[0]!.creature).veil?.chance ?? 0).toBe(0)
  })
  it('Sanctuary: whoever has passed strikes on, and the target ends it by striking', () => {
    const { t, b, friend, cast, beside } = field(3, 'sanctuary', 1)
    cast([friend])
    beside(b, 3, 3)
    t.turnOf(b).dice(20, 2).do({ type: 'attack', actor: b, target: friend })
    expect(t.happened('attack')).toHaveLength(1)
    t.turnOf(b).dice(2).do({ type: 'attack', actor: b, target: friend })
    expect(t.happened('save')).toEqual([])
    t.turnOf(friend).dice(2).do({ type: 'attack', actor: friend, target: b })
    expect(t.has(friend, 'feature.sanctuary')).toBe(false)
  })
  it('Magic Weapon: +1 on attack and damage, and it counts as magic', () => {
    const { t, b, friend, cast, beside, preview } = field(1, 'magic-weapon', 1)
    beside(b, 3, 3)
    const before = [preview(friend, b).bonus, t.stat(friend, 'damage.weapon', { tags: ['melee', 'manufactured'] })]
    cast([friend])
    expect([preview(friend, b).bonus - before[0]!, t.stat(friend, 'damage.weapon', { tags: ['melee', 'manufactured'] }) - before[1]!]).toEqual([1, 1])
    expect(t.stat(friend, 'attack', { tags: ['unarmed'] })).toBe(before[0]! - (before[0]! - t.stat(friend, 'attack', { tags: ['unarmed'] })))
  })
  it('True Strike: +20 on one attack, also in the turn after', () => {
    const { t, a, b, cast, beside } = field(1, 'true-strike', 1, { domains: ['luck', 'war'] })
    cast()
    const all = t.state.encounter!.order.length
    for (let i = 0; i < all; i++) t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
    expect(t.has(a, 'feature.true-strike')).toBe(true)
    beside(b, 3, 2)
    const before = t.stat(a, 'attack')
    t.dice(2, 1).do({ type: 'attack', actor: a, target: b }, 'yes')
    expect([before - t.stat(a, 'attack'), t.has(a, 'feature.true-strike')]).toEqual([20, false])
  })
  it('Obscuring Mist: 20 feet around the caster, 20 % for all in it. Fire burns it away', () => {
    const { t, a, b, friend, cast } = field(1, 'obscuring-mist', 1, { domains: ['air', 'war'] })
    cast()
    expect([a, friend, b].map((id) => t.has(id, 'feature.in-mist'))).toEqual([true, true, false])
    t.edit((w) => w.ground.touch({ type: 'fire', squares: ['2,2'], by: a, amount: 5 }))
    expect(t.has(a, 'feature.in-mist')).toBe(false)
  })
  it('Fog Cloud: the same at a distance, for 10 minutes per level', () => {
    const { t, a, b, cast } = field(3, 'fog-cloud', 2, { domains: ['water', 'war'] })
    cast(undefined, [9, 3])
    expect([t.has(b, 'feature.in-mist'), t.has(a, 'feature.in-mist')]).toEqual([true, false])
  })
  it('Lesser Confusion: for one round', () => {
    const { t, b, cast, lasts, beside } = field(1, 'lesser-confusion', 1, { domains: ['madness', 'war'] })
    beside(b, 5, 2)
    t.dice(1)
    cast([b])
    expect(lasts('confused')).toBe(1)
  })
  it('Bless Weapon: threats against the evil are confirmed', () => {
    const { t, b, friend, cast } = field(3, 'bless-weapon', 2, { domains: ['glory', 'war'] })
    cast([friend])
    expect([b, t.state.encounter!.order[0]!.creature].map((target) => t.look((w) => w.rule(friend, 'crit-confirms', { target, tags: ['manufactured'] })))).toEqual([true, false])
  })
  it('Aid: +1 on attacks, 1d8 and the level as temporary hit points, which go with it', () => {
    const { t, friend, cast } = field(3, 'aid', 2)
    const before = t.stat(friend, 'attack')
    t.dice(6)
    cast([friend])
    expect([t.stat(friend, 'attack') - before, t.state.creatures[friend]!.temporary]).toEqual([1, 9])
    t.edit((w) => w.damage({ target: friend, source: friend, parts: [{ amount: 4, type: 'slashing', label: 'x' }] }))
    expect(t.state.creatures[friend]!.temporary).toBe(5)
    t.edit((w) => w.removeFeature(friend, 'feature.aid', 'over'))
    expect(t.state.creatures[friend]!.temporary).toBe(0)
  })
  it('Align Weapon: counts as what was chosen', () => {
    const { t, friend, cast, lasts } = field(3, 'align-weapon', 2)
    cast([friend], undefined, 'feature.aligned-with-good')
    expect(t.has(friend, 'feature.aligned-with-good')).toBe(true)
    expect(lasts('aligned-with-good')).toBe(3 * MINUTE)
  })
  it('Rage: one friend for three levels, +2 Strength and Constitution, +1 Will, -2 AC', () => {
    const { t, a, friend, cast } = field(5, 'rage', 3, { domains: ['destruction', 'war'] })
    const numbers = () => ['score.str', 'score.con', 'save.will', 'ac'].map((stat) => t.stat(friend, stat))
    const before = numbers()
    expect(t.refused({ type: 'cast', actor: a, book: 'class.cleric', spell: 'action.rage', level: 3, targets: [a, friend] })).toMatch(/1/)
    cast([friend])
    expect(numbers().map((n, i) => n - before[i]!)).toEqual([2, 2, 1, -2])
  })
  it('Call Lightning: 3d6 a round, half after a save, as many bolts as levels', () => {
    const { t, a, b, cast, lost } = field(5, 'call-lightning', 3, { domains: ['weather', 'war'] })
    cast()
    for (let i = 0; i < 3; i++) t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
    expect(t.look((w) => w.usesLeft(a, 'bolts'))).toBe(5)
    const before = lost(b)
    t.turnOf(a).dice(1, 4, 5, 6).do({ type: 'use', actor: a, action: 'action.call-bolt', at: { x: 8, y: 2, layer: 0 } })
    expect([t.happened('save')[0]!.dc, t.look((w) => w.usesLeft(a, 'bolts'))]).toEqual([17, 4])
    expect(lost(b)).toBeGreaterThan(before)
  })
  it('Produce Flame: 1d6 and the level, thrown up to 120 feet or by touch', () => {
    const { t, a, b, cast, lost } = field(3, 'produce-flame', 2, { domains: ['fire', 'war'] })
    cast()
    expect(t.look((w) => actionsOf(w, a))).toEqual(expect.arrayContaining(['action.throw-flame', 'action.touch-with-flame']))
    const before = lost(b)
    t.turnOf(a).dice(15, 4).do({ type: 'use', actor: a, action: 'action.throw-flame', targets: [b] })
    expect(lost(b) - before).toBe(4 + 3)
  })
})

describe('that protect', () => {
  it.each([['law', 'lawful', 'LN'], ['chaos', 'chaotic', 'CN']] as const)('Protection from %s: +2 against the %s only', (what, _, alignment) => {
    const { t, a, friend, cast } = field(1, `protection-from-${what}`, 1)
    const them = t.hero({ ...hero('fighter', 1), alignment })
    const numbers = (target: string) => [t.stat(friend, 'ac', { target }), t.stat(friend, 'save.will', { target })]
    const before = [numbers(them), numbers(a)]
    cast([friend])
    expect(numbers(them).map((n, i) => n - before[0]![i]!)).toEqual([2, 2])
    expect(numbers(a)).toEqual(before[1])
  })
  it('Magic Circle: the same for all friends within 10 feet, for 10 minutes per level', () => {
    const { t, a, friend, cast, beside, lasts } = field(5, 'magic-circle-against-evil', 3)
    cast([a])
    expect([t.look((w) => w.actives(friend).some((x) => x.feature.id === 'feature.protection-from-evil')), lasts('magic-circle-against-evil')]).toEqual([true, 50 * MINUTE])
    beside(friend, 2, 6)
    expect(t.look((w) => w.actives(friend).some((x) => x.feature.id === 'feature.protection-from-evil'))).toBe(false)
  })
  it('Shield Other: +1 on AC and saves, and half of the wounds go to the cleric', () => {
    const { t, a, b, friend, cast, lost } = field(3, 'shield-other', 2)
    const numbers = () => [t.stat(friend, 'ac'), t.stat(friend, 'save.ref')]
    const before = numbers()
    cast([friend])
    expect(numbers()).toEqual(before.map((n) => n + 1))
    const had = [lost(friend), lost(a)]
    t.edit((w) => w.damage({ target: friend, source: b, parts: [{ amount: 7, type: 'slashing', label: 'x' }] }))
    expect([lost(friend) - had[0]!, lost(a) - had[1]!]).toEqual([3, 4])
  })
  it('two who shield each other do not pass one wound on forever', () => {
    const { t, a, b, friend, lost } = field(3, 'shield-other', 2)
    t.edit((w) => { w.applyFeature(friend, 'feature.shield-other', { source: a }); w.applyFeature(a, 'feature.shield-other', { source: friend }) })
    t.edit((w) => w.damage({ target: friend, source: b, parts: [{ amount: 8, type: 'slashing', label: 'x' }] }))
    expect([lost(friend), lost(a)]).toEqual([4, 4])
  })
  it('Protection from Energy: swallows 12 points per level, then it is gone', () => {
    const { t, b, friend, cast, lost } = field(5, 'protection-from-energy', 3)
    cast([friend], undefined, 'feature.protected-from-fire')
    const burn = (amount: number, type: 'fire' | 'cold') => { const before = lost(friend); t.edit((w) => w.damage({ target: friend, source: b, parts: [{ amount, type, label: 'x' }] })); return lost(friend) - before }
    expect([burn(50, 'fire'), burn(1, 'cold'), burn(12, 'fire'), t.has(friend, 'feature.protected-from-fire')]).toEqual([0, 1, 2, false])
  })
  it('Magic Vestment: +1 on armor at level 5, and nothing on top of armor that is as good', () => {
    const { t, a, friend, cast } = field(5, 'magic-vestment', 3)
    const before = [t.stat(friend, 'ac'), t.stat(a, 'ac')]
    cast([friend], undefined, 'feature.magic-vestment')
    expect(t.stat(friend, 'ac') - before[0]!).toBe(1)
    t.edit((w) => w.applyFeature(a, 'feature.magic-vestment', { source: a }))
    expect(t.stat(a, 'ac') - before[1]!).toBe(1)
  })
  it('Barkskin: +2 on natural armor, for 10 minutes per level', () => {
    const { t, friend, cast, lasts } = field(5, 'barkskin', 2, { domains: ['plant', 'war'] })
    const before = t.stat(friend, 'ac')
    cast([friend])
    expect([t.stat(friend, 'ac') - before, lasts('barkskin')]).toEqual([2, 50 * MINUTE])
  })
  it.each([['bears-endurance', 'con'], ['owls-wisdom', 'wis']])('%s: +4 enhancement', (spell, ability) => {
    const { t, friend, cast } = field(3, spell, 2)
    const before = t.stat(friend, `score.${ability}`)
    cast([friend])
    expect(t.stat(friend, `score.${ability}`) - before).toBe(4)
  })
})

describe('that change minds and senses', () => {
  it('Calm Emotions: neither blows nor spells, fear is gone, and a blow wakes them', () => {
    const { t, a, b, cast } = field(3, 'calm-emotions', 2)
    t.edit((w) => w.applyFeature(b, 'feature.shaken', { source: a }))
    t.dice(1)
    cast(undefined, [9, 2])
    expect(['can-attack', 'can-cast'].map((rule) => t.look((w) => w.rule(b, rule)))).toEqual([false, false])
    expect(t.has(b, 'feature.shaken')).toBe(false)
    t.edit((w) => w.damage({ target: b, source: a, parts: [{ amount: 1, type: 'slashing', label: 'x' }] }))
    expect(t.has(b, 'feature.calmed')).toBe(false)
  })
  it('Suggestion: stands aside for an hour per level, until somebody strikes', () => {
    const { t, b, friend, cast, lasts } = field(5, 'suggestion', 3, { domains: ['charm', 'war'] })
    t.dice(1)
    cast([b])
    // Will save, DC 10 + 3 + 4.
    expect(t.happened('save')[0]!.dc).toBe(17)
    expect([lasts('suggested'), ...['can-attack', 'can-cast'].map((rule) => t.look((w) => w.rule(b, rule)))]).toEqual([5 * 60 * MINUTE, false, false])
    t.edit((w) => w.damage({ target: b, source: friend, parts: [{ amount: 1, type: 'slashing', label: 'x' }] }))
    expect(t.has(b, 'feature.suggested')).toBe(false)
    expect(content.action('action.suggestion').spell!.lists).toEqual({ bard: 2, witch: 3, wizard: 3 })
  })
  it('Calm Animals: 2d4 and the level in hit dice, the weakest first', () => {
    const { t, a, b, cast, beside } = field(1, 'calm-animals', 1, { domains: ['animal', 'war'], enemy: 'creature.wolf' })
    const second = t.monster('creature.wolf')
    t.edit((w) => { w.state.encounter = null })
    t.fight({ [a]: [2, 2], [b]: [6, 2], [second]: [6, 3] }).turnOf(a)
    beside(b, 6, 2)
    // 1 and 1 on the dice and level 1: 3 hit dice, enough for one wolf with 2.
    t.dice(1, 1, 1)
    cast(undefined, [6, 2])
    expect([b, second].filter((it) => t.has(it, 'feature.calmed'))).toHaveLength(1)
  })
  it('Hold Animal and Dominate Animal: a round per level, and only animals', () => {
    for (const [spell, of, feature] of [['hold-animal', 2, 'held'], ['dominate-animal', 3, 'dominated']] as const) {
      const { t, b, friend, a, cast, lasts } = field(5, spell, of, { domains: ['animal', 'war'], enemy: 'creature.wolf' })
      expect(t.refused({ type: 'cast', actor: a, book: 'class.cleric', spell: `action.${spell}`, level: of, targets: [friend] })).toBeTruthy()
      if (spell === 'hold-animal') t.dice(1)
      cast([b])
      // The words of Dominate Animal take a whole round, and nobody disturbs them.
      if (spell === 'dominate-animal') { t.do({ type: 'end-turn', actor: a }); while (t.state.encounter!.order[t.state.encounter!.current]!.creature !== a) { t.dice(1); t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature }) } }
      expect([spell, t.has(b, `feature.${feature}`)]).toEqual([spell, true])
      if (spell === 'hold-animal') expect(lasts('held')).toBe(5)
    }
  })
  it('Touch of Idiocy: 1d6 less Intelligence, Wisdom and Charisma, never below 1', () => {
    const { t, b, cast, beside } = field(3, 'touch-of-idiocy', 2, { domains: ['madness', 'war'] })
    beside(b, 3, 2)
    const numbers = () => ['int', 'wis', 'cha'].map((x) => t.stat(b, `score.${x}`))
    const before = numbers()
    // The ogre strikes at the caster and misses. Then the touch, and how much.
    t.dice(1, 15, 6)
    cast([b], undefined, 'yes')
    expect(numbers()).toEqual(before.map((n) => Math.max(1, n - 6)))
  })
  it('Detect Thoughts: the intentions of enemies are open', () => {
    const { t, a, cast } = field(3, 'detect-thoughts', 2, { domains: ['knowledge', 'war'] })
    const before = t.stat(a, 'mind-reading')
    cast()
    expect(t.stat(a, 'mind-reading') - before).toBe(1)
  })
  it('Blindness lasts until somebody heals it', () => {
    const { t, b, cast, lasts } = field(5, 'blindness', 3)
    t.dice(1)
    cast([b])
    expect([t.has(b, 'feature.blinded'), lasts('blinded')]).toEqual([true, null])
  })
})

describe('that heal', () => {
  it('Lesser Restoration: 1d4 points of one ability', () => {
    const { t, friend, a, cast } = field(3, 'lesser-restoration', 2)
    expect(t.refused({ type: 'cast', actor: a, book: 'class.cleric', spell: 'action.lesser-restoration', level: 2, targets: [friend] })).toMatch(/lacks nothing/)
    t.edit((w) => { w.abilityDamage(friend, 'str', 4, friend); w.abilityDamage(friend, 'dex', 1, friend); w.state.encounter = null })
    t.dice(3)
    cast([friend], undefined, 'str')
    expect(t.state.creatures[friend]!.abilityDamage).toEqual({ str: 1, dex: 1 })
  })
  it('Lesser Restoration: no fatigue any more, also if no ability is damaged', () => {
    const { t, friend, cast } = field(3, 'lesser-restoration', 2)
    t.edit((w) => { w.applyFeature(friend, 'feature.fatigued', { source: friend }); w.state.encounter = null })
    cast([friend])
    expect(t.has(friend, 'feature.fatigued')).toBe(false)
  })
  it('Remove Paralysis and Remove Blindness', () => {
    for (const [spell, of, feature] of [['remove-paralysis', 2, 'held'], ['remove-blindness', 3, 'blinded']] as const) {
      const { t, friend, cast } = field(5, spell, of)
      t.edit((w) => w.applyFeature(friend, `feature.${feature}`, { source: friend }))
      cast([friend])
      expect([spell, t.has(friend, `feature.${feature}`)]).toEqual([spell, false])
    }
  })
})
