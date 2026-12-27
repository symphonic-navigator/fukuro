// Creatures from heaven, hell and the elements against the numbers in the rulebook, and the boss against its design.
import { describe, expect, it } from 'vitest'
import { fullAttack } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero } from '../src/index.ts'
import { loadRules } from '../src/node.ts'

const content = loadRules()
const table = () => new Table(content)
/** A creature on 3,2 and a hero beside it; the creature has the turn. */
function meet(creature: string, who = hero('fighter', 3), at: [number, number] = [4, 2]) {
  const t = table()
  const m = t.monster(`creature.${creature}`)
  const h = t.hero(who)
  t.fight({ [m]: [3, 2], [h]: at }).turnOf(m)
  return { t, m, h }
}
const main = (t: Table, id: string) => t.look((w) => fullAttack(w, id))
const wound = (t: Table, target: string, source: string, amount: number, type: 'slashing' | 'cold' | 'fire' | 'acid' | 'electricity' = 'slashing', weapon: string | null = null) =>
  t.edit((w) => w.damage({ target, source, parts: [{ amount, type, label: 'x' }], weapon }))

describe('stat blocks', () => {
  it.each([
    ['lemure', { hp: 13, ac: 14, touch: 10, flat: 14, fort: 4, ref: 3, will: 0, initiative: 0, cmd: 12 }],
    ['imp', { hp: 16, ac: 17, touch: 16, flat: 13, fort: 1, ref: 6, will: 4, initiative: 3, cmd: 15 }],
    ['cinder-imp', { hp: 5, ac: 13, touch: 13, flat: 11, fort: 0, ref: 4, will: 2, initiative: 2, cmd: 11 }],
    ['dretch', { hp: 18, ac: 14, touch: 11, flat: 14, fort: 5, ref: 0, will: 3, initiative: 0, cmd: 12 }],
    ['hell-hound', { hp: 30, ac: 16, touch: 11, flat: 15, fort: 6, ref: 5, will: 1, initiative: 5, cmd: 16 }],
    ['bearded-devil', { hp: 57, ac: 19, touch: 12, flat: 17, fort: 9, ref: 7, will: 3, initiative: 6, cmd: 22 }],
    ['fiendish-wolf', { hp: 13, ac: 14, touch: 12, flat: 12, fort: 5, ref: 5, will: 1, initiative: 2, cmd: 14 }],
    ['celestial-wolf', { hp: 13, ac: 14, touch: 12, flat: 12, fort: 5, ref: 5, will: 1, initiative: 2, cmd: 14 }],
    ['lantern-archon', { hp: 13, ac: 15, touch: 11, flat: 15, fort: 4, ref: 3, will: 0, initiative: 4, cmd: 6 }],
    ['hound-archon', { hp: 39, ac: 19, touch: 10, flat: 19, fort: 6, ref: 5, will: 5, initiative: 4, cmd: 18 }],
    ['small-air-elemental', { hp: 13, ac: 17, touch: 14, flat: 14, fort: 4, ref: 6, will: 0, initiative: 7, cmd: 15 }],
    ['medium-air-elemental', { hp: 30, ac: 19, touch: 16, flat: 13, fort: 6, ref: 9, will: 1, initiative: 9, cmd: 22 }],
    ['small-earth-elemental', { hp: 13, ac: 17, touch: 10, flat: 17, fort: 4, ref: -1, will: 3, initiative: -1, cmd: 13 }],
    ['medium-earth-elemental', { hp: 34, ac: 18, touch: 9, flat: 18, fort: 7, ref: 0, will: 4, initiative: -1, cmd: 18 }],
    ['small-fire-elemental', { hp: 11, ac: 16, touch: 13, flat: 14, fort: 3, ref: 4, will: 0, initiative: 5, cmd: 13 }],
    ['medium-fire-elemental', { hp: 30, ac: 17, touch: 14, flat: 13, fort: 6, ref: 7, will: 1, initiative: 7, cmd: 19 }],
    ['small-water-elemental', { hp: 13, ac: 17, touch: 11, flat: 17, fort: 4, ref: 3, will: 0, initiative: 0, cmd: 13 }],
    ['medium-water-elemental', { hp: 30, ac: 17, touch: 11, flat: 16, fort: 6, ref: 5, will: 1, initiative: 1, cmd: 18 }],
  ])('%s has the values of its stat block', (id, wanted) => {
    const t = table()
    const m = t.monster(`creature.${id}`)
    expect({
      hp: t.hp(m), ac: t.stat(m, 'ac'), touch: t.stat(m, 'ac', { tags: ['touch'] }), flat: t.stat(m, 'ac', { tags: ['flat-footed'] }),
      fort: t.stat(m, 'save.fort'), ref: t.stat(m, 'save.ref'), will: t.stat(m, 'save.will'), initiative: t.stat(m, 'initiative'), cmd: t.stat(m, 'cmd'),
    }).toEqual(wanted)
  })
  it.each([
    ['lemure', 2, 3], ['imp', 8, 3], ['dretch', 4, 4], ['hell-hound', 5, 4], ['bearded-devil', 11, 9], ['hound-archon', 9, 9],
    ['small-air-elemental', 6, 4], ['medium-air-elemental', 9, 6], ['small-earth-elemental', 7, 8], ['medium-earth-elemental', 10, 11],
    ['small-fire-elemental', 4, 3], ['medium-fire-elemental', 7, 4], ['small-water-elemental', 5, 6], ['medium-water-elemental', 7, 7],
  ])('%s attacks at +%i, and with a 3 on each die it does %i', (id, bonus, damage) => {
    // Earth elementals have the +1 of Earth Mastery here, because both stand on the ground.
    const { t, m, h } = meet(id, hero('fighter', 3), id === 'bearded-devil' ? [5, 2] : [4, 2])
    t.dice(15, 3, 3).do({ type: 'attack', actor: m, target: h })
    expect(t.happened('attack')[0]).toMatchObject({ bonus })
    expect(t.happened('damage')[0]!.parts[0]!.rolled).toBe(damage)
  })
})

describe('hell', () => {
  it('devils burn in no fire, shrug off blades, and holy weapons get through', () => {
    const { t, m, h } = meet('lemure')
    expect(wound(t, m, h, 20, 'fire')).toBe(0)
    expect(wound(t, m, h, 14, 'cold')).toBe(4)
    expect(wound(t, m, h, 7)).toBe(2)
  })
  it('silver cuts devils, cold iron cuts demons', () => {
    const blow = (creature: string, property: string) => {
      const who = hero('fighter', 1)
      who.equipment = [{ item: 'item.greatsword', properties: [property] }]
      const { t, m, h } = meet(creature, who)
      t.turnOf(h).dice(15, 1, 1).do({ type: 'attack', actor: h, target: m })
      return t.happened('damage')[0]!.amount
    }
    // 2 + 6 for strength 18 with two hands; silver is soft and costs a point.
    expect(blow('lemure', 'feature.cold-iron')).toBe(3)
    expect(blow('lemure', 'feature.silver')).toBe(7)
    expect(blow('dretch', 'feature.silver')).toBe(2)
    expect(blow('dretch', 'feature.cold-iron')).toBe(8)
  })
  it('the sting of an imp saps dexterity', () => {
    const { t, m, h } = meet('imp')
    t.dice(19, 2, 1, 2).do({ type: 'attack', actor: m, target: h })
    expect(t.happened('save')[0]).toMatchObject({ save: 'fort', dc: 13, success: false })
    expect(t.happened('ability-damage')[0]).toMatchObject({ ability: 'dex', amount: 2 })
  })
  it('an imp turns invisible, until it stings', () => {
    const { t, m, h } = meet('imp')
    t.do({ type: 'use', actor: m, action: 'action.vanish' })
    expect(t.has(m, 'feature.invisible')).toBe(true)
    t.turnOf(m).dice(2).do({ type: 'attack', actor: m, target: h })
    expect(t.has(m, 'feature.invisible')).toBe(false)
  })
  it('a cinder imp throws a ball of fire each turn, and whoever is quick jumps aside', () => {
    const { t, m, h } = meet('cinder-imp')
    const throws = (save: number) => t.turnOf(m).dice(save, 4).do({ type: 'use', actor: m, action: 'action.throw-cinders', targets: [h] })
    throws(2)
    expect(t.happened('save')[0]).toMatchObject({ save: 'ref', dc: 12, success: false })
    expect(t.happened('damage')[0]).toMatchObject({ target: h, amount: 4 })
    const before = t.hp(h)
    throws(19)
    expect(t.hp(h)).toBe(before)
    expect(wound(t, m, h, 20, 'fire')).toBe(0)
  })
  it('a hell hound breathes fire, and then has to catch its breath for 2d4 rounds', () => {
    const { t, m, h } = meet('hell-hound')
    t.dice(3, 4, 1).do({ type: 'use', actor: m, action: 'action.fire-breath', at: { x: 5, y: 2, layer: 0 } })
    expect(t.happened('save')[0]).toMatchObject({ save: 'ref', dc: 14 })
    expect(t.happened('damage')[0]).toMatchObject({ target: h, amount: 7 })
    t.do({ type: 'end-turn', actor: m })
    // 1 + 1 on the dice: two rounds.
    t.dice(1, 1).do({ type: 'end-turn', actor: h })
    const again = () => t.look((w) => w.usesLeft(m, 'breath'))
    expect(again()).toBe(0)
    t.do({ type: 'end-turn', actor: m })
    t.do({ type: 'end-turn', actor: h })
    expect(again()).toBe(1)
  })
  it('its bite burns too', () => {
    const { t, m, h } = meet('hell-hound')
    t.dice(19, 5, 6).do({ type: 'attack', actor: m, target: h })
    expect(t.happened('damage')[0]!.parts.map((p) => [p.type, p.taken])).toEqual([['piercing', 6], ['fire', 6]])
  })
  it('the cloud of a dretch makes sick, but not other demons', () => {
    const t = table()
    const [m, other, h] = [t.monster('creature.dretch'), t.monster('creature.dretch'), t.hero(hero('wizard', 1))]
    t.fight({ [m]: [3, 2], [other]: [2, 2], [h]: [4, 2] }).turnOf(m).dice(2).do({ type: 'use', actor: m, action: 'action.foul-cloud' })
    expect(t.happened('save')).toMatchObject([{ saver: h, save: 'fort', dc: 13 }])
    expect([t.has(h, 'feature.nauseated'), t.has(other, 'feature.nauseated')]).toEqual([true, false])
    expect(t.look((w) => w.rule(h, 'move-only'))).toBe(true)
  })
  it('the glaive of a bearded devil leaves a wound that bleeds until it is healed', () => {
    const { t, m, h } = meet('bearded-devil', hero('fighter', 3), [5, 2])
    t.dice(15, 4).do({ type: 'attack', actor: m, target: h })
    const before = t.hp(h)
    t.do({ type: 'end-turn', actor: m })
    expect(t.hp(h)).toBe(before - 2)
    t.edit((w) => w.heal(h, 1, h))
    expect(t.has(h, 'feature.bleeding')).toBe(false)
  })
})

describe('heaven', () => {
  it('only evil weapons get through to an archon', () => {
    const { t, m, h } = meet('lantern-archon')
    expect(wound(t, m, h, 12)).toBe(2)
    expect(wound(t, m, h, 9, 'electricity')).toBe(0)
    const devil = t.monster('creature.lemure')
    // The claws of a devil are evil through and through.
    expect(wound(t, m, devil, 4, 'slashing', 'natural:0')).toBe(4)
  })
  it('a lantern archon sends two rays of light, 1d6 each', () => {
    const { t, m, h } = meet('lantern-archon', hero('fighter', 3), [8, 2])
    t.dice(15, 4, 15, 5).do({ type: 'use', actor: m, action: 'action.light-rays', targets: [h] })
    expect(t.happened('attack').map((a) => a.bonus)).toEqual([3, 3])
    expect(t.happened('damage').map((d) => d.amount)).toEqual([4, 5])
  })
  it('whoever comes near an archon needs a clear conscience, once', () => {
    // A cleric is slower than the archon, so nobody has rolled yet.
    const { t, m, h } = meet('hound-archon', hero('cleric', 1))
    const ac = t.stat(h, 'ac')
    t.dice(2).do({ type: 'end-turn', actor: m })
    expect(t.happened('save')[0]).toMatchObject({ saver: h, save: 'will', dc: 16, success: false })
    expect(t.stat(h, 'ac')).toBe(ac - 2)
    // Hitting it breaks the spell, and it does not come back.
    t.dice(19, 6, 6).do({ type: 'attack', actor: h, target: m })
    expect(t.has(h, 'feature.menaced')).toBe(false)
    t.do({ type: 'end-turn', actor: h })
    t.do({ type: 'end-turn', actor: m })
    expect(t.happened('save')).toHaveLength(0)
  })
  it('a hound archon strikes twice with its sword and bites', () => {
    const { t, m } = meet('hound-archon')
    expect(main(t, m).map((s) => s.label)).toEqual(['first attack', 'attack 2', 'bite'])
  })
  it('a choir voice mends its friends and hurts the rest', () => {
    const t = table()
    const [m, friend, h] = [t.monster('creature.choir-voice'), t.monster('creature.hound-archon'), t.hero(hero('wizard', 1))]
    t.fight({ [m]: [3, 2], [friend]: [2, 2], [h]: [6, 2] })
    wound(t, friend, h, 30)
    t.turnOf(m).dice(5).do({ type: 'use', actor: m, action: 'action.mending-note', targets: [friend] })
    expect(t.happened('heal')[0]).toMatchObject({ target: friend, amount: 8 })
    t.turnOf(m).dice(6, 6, 2).do({ type: 'use', actor: m, action: 'action.shattering-note', at: { x: 6, y: 2, layer: 0 } })
    expect(t.happened('damage')[0]).toMatchObject({ target: h, amount: 12 })
  })
  it('a celestial wolf smites the evil and nobody else', () => {
    const t = table()
    const [m, orc, h] = [t.monster('creature.celestial-wolf', { side: 'heroes' }), t.monster('creature.orc'), t.hero(hero('fighter', 1))]
    t.fight({ [m]: [3, 2], [orc]: [4, 2], [h]: [2, 2] }).turnOf(m)
    const damage = (target: string) => t.stat(m, 'damage.weapon', { target, tags: ['melee'] })
    const before = damage(orc)
    t.do({ type: 'use', actor: m, action: 'action.smite' })
    expect(damage(orc)).toBe(before + 2)
    expect(damage(h)).toBe(before)
    expect(t.stat(m, 'spell-resistance')).toBe(6)
  })
})

describe('elementals', () => {
  it('have nothing vital, and nothing that could be poisoned', () => {
    const { t, m } = meet('small-earth-elemental')
    for (const rule of ['crit-immune', 'precision-immune', 'cannot-be-flanked', 'immune.poison', 'immune.sleep', 'immune.paralysis', 'immune.stun', 'immune.bleed']) expect(t.look((w) => w.rule(m, rule)), rule).toBe(true)
  })
  it('fire sets fire to whom it hits, and a save puts it out', () => {
    const { t, m, h } = meet('small-fire-elemental')
    // Hit, 1d4 of damage, failed save, burning for 3 rounds.
    t.dice(19, 2, 2, 3).do({ type: 'attack', actor: m, target: h })
    expect(t.happened('save')[0]).toMatchObject({ save: 'ref', dc: 11 })
    expect(t.has(h, 'feature.burning')).toBe(true)
    t.dice(4).do({ type: 'end-turn', actor: m })
    expect(t.happened('damage')[0]).toMatchObject({ target: h, amount: 4, parts: [{ type: 'fire' }] })
    t.dice(19).do({ type: 'use', actor: h, action: 'action.put-out-flames' })
    expect(t.has(h, 'feature.burning')).toBe(false)
  })
  it('resistance helps against burning', () => {
    const { t, m, h } = meet('small-fire-elemental')
    t.edit((w) => w.applyFeature(h, 'feature.demon-traits', { source: h }))
    t.dice(19, 2, 2, 3).do({ type: 'attack', actor: m, target: h })
    t.dice(4).do({ type: 'end-turn', actor: m })
    expect(t.happened('damage')[0]).toMatchObject({ target: h, amount: 0 })
  })
  it('fists and teeth burn when they hit fire, blades do not', () => {
    const t = table()
    const [m, wolf, h] = [t.monster('creature.medium-fire-elemental'), t.monster('creature.wolf', { side: 'heroes' }), t.hero(hero('fighter', 1))]
    t.fight({ [m]: [3, 2], [wolf]: [4, 2], [h]: [2, 2] })
    t.turnOf(h).dice(19, 2, 2).do({ type: 'attack', actor: h, target: m })
    expect(t.has(h, 'feature.burning')).toBe(false)
    t.turnOf(wolf).dice(19, 2, 2, 2).do({ type: 'attack', actor: wolf, target: m })
    expect(t.has(wolf, 'feature.burning')).toBe(true)
  })
  it('a whirlwind hurts and throws down everyone beside it', () => {
    const { t, m, h } = meet('medium-air-elemental')
    t.dice(5, 2).do({ type: 'use', actor: m, action: 'action.whirlwind' })
    expect(t.happened('save')[0]).toMatchObject({ save: 'ref', dc: 14 })
    expect(t.happened('damage')[0]).toMatchObject({ target: h, amount: 7 })
    expect(t.has(h, 'feature.prone')).toBe(true)
  })
  it('what flies cannot be tripped, and the earth has no hold on it', () => {
    const t = table()
    const [earth, air] = [t.monster('creature.small-earth-elemental'), t.monster('creature.small-air-elemental', { side: 'heroes' })]
    t.fight({ [earth]: [3, 2], [air]: [4, 2] }).turnOf(earth)
    expect(t.refused({ type: 'trip', actor: earth, target: air })).toContain('cannot be tripped')
    // +6, and 4 less against the one in the air.
    expect(t.stat(earth, 'attack', { target: air, tags: ['melee'] })).toBe(2)
  })
})

describe('The Bailiff', () => {
  /** The cleric is slower, so his first turn has begun. */
  const court = () => meet('bailiff', hero('cleric', 4), [5, 2])
  const debts = (t: Table, id: string) => t.look((w) => w.actives(id).filter((a) => a.feature.id === 'feature.in-debt').length)
  /** Both do nothing until the boss begins its next turn. */
  const round = (t: Table, m: string, h: string, ...dice: number[]) => {
    t.turnOf(m).do({ type: 'end-turn', actor: m })
    t.dice(...dice).do({ type: 'end-turn', actor: h })
  }
  it('writes down who hurts him, up to three times', () => {
    const { t, m, h } = court()
    for (const wanted of [1, 2, 3, 3]) {
      wound(t, m, h, 1)
      expect(debts(t, h)).toBe(wanted)
    }
  })
  it('collects on every third of his turns: 1d6 for each debt, half after a Will save, and the page is clean', () => {
    const { t, m, h } = court()
    wound(t, m, h, 1)
    wound(t, m, h, 1)
    round(t, m, h)
    expect(debts(t, h)).toBe(2)
    const before = t.hp(h)
    round(t, m, h, 1, 5, 4)
    expect(t.happened('save').at(-1)).toMatchObject({ saver: h, save: 'will', dc: 16 })
    expect(before - t.hp(h)).toBe(9)
    expect(debts(t, h)).toBe(0)
  })
  it('lets a debtor pay: a move action and 3 hit points for everything', () => {
    const { t, m, h } = court()
    wound(t, m, h, 1)
    wound(t, m, h, 1)
    const before = t.hp(h)
    t.turnOf(h).do({ type: 'use', actor: h, action: 'action.settle-up' })
    expect([debts(t, h), before - t.hp(h), t.state.encounter!.turns[h]!.move, t.state.encounter!.turns[h]!.standard]).toEqual([0, 3, 0, 1])
  })
  it('gets impatient below half of his hit points: one more blow, and he collects every other turn', () => {
    const { t, m, h } = court()
    const blows = main(t, m).length
    wound(t, m, h, Math.ceil(t.hp(m) / 2))
    expect(main(t, m)).toHaveLength(blows + 1)
    expect(debts(t, h)).toBe(1)
    round(t, m, h, 1, 5)
    expect(debts(t, h)).toBe(0)
  })
  it('writes off those who are down', () => {
    const t = table()
    const [m, h, friend] = [t.monster('creature.bailiff'), t.hero(hero('cleric', 4)), t.hero(hero('cleric', 4, 'Odda'))]
    t.fight({ [m]: [3, 2], [h]: [5, 2], [friend]: [15, 15] }).turnOf(m)
    wound(t, m, h, 1)
    wound(t, h, m, t.hp(h) + 1)
    const before = t.hp(h)
    t.edit((w) => { w.creature(h).stable = true })
    // His third turn comes after two more rounds; whoever is down has no turn to end.
    for (const who of [m, friend, m, friend]) t.turnOf(who).do({ type: 'end-turn', actor: who })
    expect([debts(t, h), t.hp(h)]).toEqual([0, before])
  })
  it('calls clerks, who leave with him', () => {
    const { t, m, h } = court()
    t.do({ type: 'use', actor: m, action: 'action.call-a-clerk', at: { x: 5, y: 4, layer: 0 } })
    expect(Object.keys(t.state.encounter!.positions)).toHaveLength(3)
    expect(t.look((w) => w.usesLeft(m, 'clerks'))).toBe(0)
    wound(t, m, h, Math.ceil(t.hp(m) / 2))
    expect(t.look((w) => w.usesLeft(m, 'clerks'))).toBe(1)
    t.edit((w) => w.kill(m, h))
    expect(Object.keys(t.state.encounter!.positions)).toHaveLength(2)
  })
})
