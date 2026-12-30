// Counterspell, Saving Shield and parry. Every number comes from the rulebook.
import { describe, expect, it } from 'vitest'
import { answer, bestOffer, buildContent, CORE, execute, mainWeapon, previewAttack, reactionsOf, setReaction, type AnyCommand, type HeroSpec, type Result } from '@fukuro/rules'
import { pack, Table } from '@fukuro/rules/testing'
import { rulesPack } from '../src/index.ts'
import { CONTENT_DIR, hero, loadDefinitions } from '../src/node.ts'

const rulebook = loadDefinitions(CONTENT_DIR)
const swift = { data: { change: 'reaction.counterspell', cost: 'immediate' }, layer: 'game' }
const content = buildContent([CORE, rulesPack([...rulebook, swift]), pack('samples', [
  { id: 'feature.fencer', name: 'Fencer', kind: 'feat', reactions: ['reaction.parry'], resources: { parries: { max: 3, per: 'rest' } } },
  { id: 'reaction.parry', name: 'Parry', cue: 'A blow hits you', on: 'attack.hit', as: 'target', cost: 'free', uses: 'parries', handler: 'parry' },
])])
const byTheBook = buildContent([CORE, rulesPack(rulebook)])

const WIZARD = 'class.wizard'
/** A wizard of a level who has prepared just these, each as often as it is named. */
function wizard(name: string, level: number, prepared: [string, number][]): HeroSpec {
  const spec = hero('wizard', level, name)
  return { ...spec, spells: { [WIZARD]: { ...spec.spells![WIZARD], prepared: prepared.map(([spell, at]) => ({ spell: `action.${spell}`, level: at })) } } }
}
const cast = (actor: string, spell: string, level: number, aim: object): AnyCommand => ({ type: 'cast', actor, book: WIZARD, spell: `action.${spell}`, level, defensive: false, ...aim })
const asked = (r: Result) => { if (r.status !== 'question') throw new Error(`${r.status}: ${JSON.stringify(r).slice(0, 400)}`); return r }
const finished = (r: Result) => { if (r.status !== 'done') throw new Error(`${r.status}: ${JSON.stringify(r).slice(0, 400)}`); return r }
/** An enemy wizard far away, and one of ours with a fighter in front. */
function duel(ours: [string, number][], options: { level?: number; theirs?: [string, number][]; theirLevel?: number; book?: typeof content } = {}) {
  const t = new Table(options.book ?? content)
  const mage = t.hero(wizard('Aldric', options.level ?? 7, ours))
  const brana = t.hero(hero('fighter', 5, 'Brana'))
  const foe = t.hero(wizard('Bailiff', options.theirLevel ?? 6, options.theirs ?? [['fireball', 3]]))
  t.edit((w) => { w.state.party = [{ creature: mage, as: 'active' }, { creature: brana, as: 'active' }]; Object.assign(w.creature(foe), { side: 'villains', controller: 'ai' }) })
  t.fight({ [mage]: [2, 2], [brana]: [4, 2], [foe]: [14, 2] })
  for (const id of [mage, brana, foe]) t.turnOf(id)
  const used = (id: string) => t.state.creatures[id]!.spellbooks[WIZARD]!.prepared.filter((p) => p.used).map((p) => p.spell)
  /** The Spellcraft of our wizard, then the other dice. */
  const fireball = (...dice: number[]) => execute(t.turnOf(foe).dice(...dice).state, cast(foe, 'fireball', 3, { at: { x: 3, y: 2, layer: 0 } }), t.content)
  return { t, mage, brana, foe, used, fireball }
}

describe('Counterspell', () => {
  it('with the same spell is certain: both are gone, and nobody is hurt', () => {
    const { t, mage, brana, foe, used, fireball } = duel([['fireball', 3]])
    const { question, state } = asked(fireball(14))
    expect(question.prompt).toBe('Bailiff casts Fireball')
    // The save: 10 + 3 for the level + 4 for Intelligence 19 + 1 for Spell Focus. Spellcraft: 15 + 3.
    expect(question.about).toMatchObject({ cause: foe, sub: 'Level 3, evocation', effect: '6d6 fire, 21 on average. A Reflex save of 18 halves it' })
    expect(question.about['seen']).toMatch(/^Aldric knows it: Spellcraft 14 \+ \d+, 18 needed$/)
    expect((question.about['victims'] as { who: string; harm: number }[]).map((v) => [v.who, v.harm])).toEqual([[mage, 21], [brana, 21]])
    expect(question.offers).toMatchObject([{ who: mage, name: 'Counter with Fireball', good: 'Both spells are gone', chance: 100, cost: 'immediate', roll: null }])
    const done = finished(answer(state, question.options[0]!.id, content))
    expect(done.events.filter((e) => e.type === 'damage' || e.type === 'cast' || e.type === 'save')).toEqual([])
    expect(done.events.filter((e) => e.type === 'countered')).toMatchObject([{ caster: foe, by: mage, spell: 'action.fireball', with: 'action.fireball' }])
    t.state = done.state
    expect([used(mage), used(foe)]).toEqual([['action.fireball'], ['action.fireball']])
    expect(t.state.encounter!.turns[mage]!.swift).toBe(-1)
  })
  it('with Dispel Magic takes a caster level check: 7 against 11 + 6, so 10 and more', () => {
    const { fireball, mage, used, t } = duel([['dispel-magic', 3]])
    const { question } = asked(fireball(14))
    expect(question.offers).toMatchObject([{ name: 'Counter with Dispel Magic', good: 'The spell is gone', chance: 55, roll: { goal: 17, bonus: 7 } }])
    const id = question.options[0]!.id
    for (const [die, hurt] of [[9, true], [10, false]] as const) {
      const done = finished(answer(asked(fireball(14, die)).state, id, content))
      expect(done.events.some((e) => e.type === 'damage'), String(die)).toBe(hurt)
      expect(done.events.find((e) => e.type === 'check' && e.check === 'counterspell')).toMatchObject({ natural: die, total: die + 7, dc: 17, success: !hurt })
      t.state = done.state
      expect(used(mage)).toEqual(['action.dispel-magic'])
      t.edit((w) => { for (const b of Object.values(w.state.creatures)) { b.damage = 0; b.dead = false; for (const p of b.spellbooks[WIZARD]?.prepared ?? []) p.used = false } w.state.encounter!.turns[mage]!.swift = 0 })
    }
  })
  it('adds at most 10 to the check', () => {
    const { fireball } = duel([['dispel-magic', 3]], { level: 12 })
    expect(asked(fireball(14)).question.offers![0]!.roll).toMatchObject({ goal: 17, bonus: 10 })
  })
  it('of a spell nobody recognises tells nothing about it, and only Dispel Magic helps', () => {
    const { fireball, mage, foe } = duel([['fireball', 3], ['dispel-magic', 3]], { level: 5 })
    const { question, state, events } = asked(fireball(1))
    expect(question.prompt).toBe('Bailiff casts something')
    expect(question.offers!.map((o) => o.name)).toEqual(['Counter with Dispel Magic'])
    expect(question.offers![0]!.good).toBe('The spell is gone, whatever it was')
    expect(JSON.stringify([question, events])).not.toMatch(/fireball|18|evocation|21/i)
    const done = finished(answer(state, `${mage}/reaction.counterspell/action.dispel-magic`, content))
    for (const e of done.events) if (e.type === 'countered') expect(e).toMatchObject({ caster: foe, spell: null })
  })
  it('is not asked for cantrips, until somebody wants it', () => {
    const { t, foe, mage } = duel([['dispel-magic', 3]], { theirs: [['ray-of-frost', 0]] })
    t.edit((w) => { w.state.encounter!.positions[foe] = { x: 6, y: 2, layer: 0 } })
    const ray = () => execute(t.turnOf(foe).dice(14).state, cast(foe, 'ray-of-frost', 0, { targets: [mage] }), content)
    expect(ray().status).toBe('done')
    t.edit((w) => setReaction(w.state, content, mage, 'reaction.counterspell', { from: 0 }))
    // Dispel Magic, and their own ray, which is always there.
    expect(asked(ray()).question.offers!.map((o) => o.way).sort()).toEqual(['action.dispel-magic', 'action.ray-of-frost'])
  })
  it('needs a readied action by the rulebook, and the turn is over with it', () => {
    const { t, mage, fireball } = duel([['fireball', 3]], { book: byTheBook })
    expect(fireball().status).toBe('done')
    t.edit((w) => { for (const it of Object.values(w.state.creatures)) { it.damage = 0; for (const p of it.spellbooks[WIZARD]?.prepared ?? []) p.used = false } })
    t.turnOf(mage).do({ type: 'ready', actor: mage, reaction: 'reaction.counterspell' })
    const done = finished(answer(asked(fireball(14)).state, `${mage}/reaction.counterspell/action.fireball`, byTheBook))
    expect(done.events.some((e) => e.type === 'countered')).toBe(true)
    expect([done.state.encounter!.ready, done.state.encounter!.turns[mage]!.swift]).toEqual([{}, 1])
    expect(t.turnOf(mage).refused({ type: 'ready', actor: mage, reaction: 'reaction.opportunity' })).toBe('cannot be readied')
  })
  it('is on the page of those who cast, and of nobody else', () => {
    const { t, mage, brana } = duel([['fireball', 3]])
    const of = (id: string) => t.look((w) => reactionsOf(w, id).map((r) => r.id))
    expect([of(mage).includes('reaction.counterspell'), of(brana).includes('reaction.counterspell')]).toEqual([true, false])
  })
  it('enemies do it too, if it is worth it', () => {
    const { t, mage, foe } = duel([['fireball', 3], ['magic-missile', 1]], { theirs: [['dispel-magic', 3], ['fireball', 3]] })
    const big = asked(execute(t.turnOf(mage).dice(20).state, cast(mage, 'fireball', 3, { at: { x: 14, y: 2, layer: 0 } }), content)).question
    // The same spell costs as much and is certain.
    expect([big.decider, bestOffer(big)]).toEqual([foe, `${foe}/reaction.counterspell/action.fireball`])
    // A spell of level 3 for one of level 1: no.
    const small = asked(execute(t.turnOf(mage).dice(20).state, cast(mage, 'magic-missile', 1, { targets: [foe] }), content)).question
    expect(bestOffer(small)).toBe('no')
  })
})

describe('Saving Shield', () => {
  /** An orc strikes at the first, and a friend with a shield stands beside them. */
  function wall(place: [number, number] = [5, 6]) {
    const t = new Table(content)
    const iselin = t.hero(hero('wizard', 1, 'Iselin'))
    const rowan = t.hero({ ...hero('fighter', 1, 'Rowan'), equipment: [{ item: 'item.longsword' }, { item: 'item.heavy-shield' }] })
    const orc = t.monster('creature.orc')
    t.edit((w) => w.applyFeature(rowan, 'feature.saving-shield', { source: rowan }))
    t.fight({ [iselin]: [5, 5], [rowan]: place, [orc]: [6, 5] })
    for (const id of [iselin, rowan, orc]) t.turnOf(id)
    const { bonus, ac } = t.look((w) => previewAttack(w, { attacker: orc, target: iselin, slot: { weapon: mainWeapon(w, orc), label: '', penalty: 0, offHand: false } }))
    const attack = (total: number) => execute(t.dice(total - bonus, 1, 1, 1).state, { type: 'attack', actor: orc, target: iselin }, content)
    return { t, attack, ac, rowan, iselin }
  }
  it('turns a blow aside that hits by less than 2', () => {
    const { attack, ac, rowan } = wall()
    const { question, state } = asked(attack(ac + 1))
    expect(question.offers).toMatchObject([{ who: rowan, name: 'Saving Shield', good: `Armor class ${ac + 2}, the blow misses`, chance: 100 }])
    const done = finished(answer(state, question.options[0]!.id, content))
    expect(done.events.filter((e) => e.type === 'attack')).toMatchObject([{ outcome: 'negated' }])
    expect(done.events.some((e) => e.type === 'damage')).toBe(false)
  })
  it('is not offered where it does not help: too good a blow, too far away', () => {
    const { attack, ac } = wall()
    expect(attack(ac + 2).status).toBe('done')
    const far = wall([5, 8])
    expect(far.attack(far.ac + 1).status).toBe('done')
  })
  it('does not add to a shield they have already', () => {
    const { t, attack, ac, iselin } = wall()
    t.edit((w) => w.applyFeature(iselin, 'feature.shield', { source: iselin }))
    // Shield gives 4, and 2 more of the same kind are nothing.
    expect(attack(ac + 4 + 1).status).toBe('done')
  })
})

it('a parry shows its chance: my attack against the total, and has to beat it', () => {
  const t = new Table(content)
  const brana = t.hero(hero('fighter', 1, 'Brana'))
  const orc = t.monster('creature.orc')
  t.edit((w) => w.applyFeature(brana, 'feature.fencer', { source: brana }))
  t.fight({ [brana]: [5, 5], [orc]: [6, 5] })
  for (const id of [brana, orc]) t.turnOf(id)
  const { question, state } = asked(execute(t.dice(17, 20).state, { type: 'attack', actor: orc, target: brana }, content))
  const offer = question.offers![0]!
  expect(offer).toMatchObject({ name: 'Parry', left: 3, cost: 'free' })
  const total = Number(String(question.about['sub']).split(' ')[0])
  expect(offer.roll!.goal).toBe(total + 1)
  expect(offer.chance).toBe(Math.max(0, Math.min(20, 21 + offer.roll!.bonus - offer.roll!.goal)) * 5)
  const done = finished(answer(state, question.options[0]!.id, content))
  expect(done.events.find((e) => e.type === 'attack')).toMatchObject({ outcome: 'negated' })
})
