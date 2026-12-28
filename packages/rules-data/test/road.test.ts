// What can be done without a fight: healing, blessing, drinking. The numbers are those of the rulebook.
import { describe, expect, it } from 'vitest'
import { isHarmful, needsSquares, onlyInFight, outcomeFor } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero } from '../src/index.ts'
import { loadRules } from '../src/node.ts'

const content = loadRules()
const setup = () => {
  const t = new Table(content)
  const spec = hero('fighter', 4)
  const brana = t.hero({ ...spec, equipment: [...spec.equipment!, { item: 'item.potion-of-cure-light-wounds' }] })
  const [dagna, iselin, orc] = [t.hero(hero('cleric', 4)), t.hero(hero('wizard', 4)), t.monster('creature.orc')]
  return { t, brana, dagna, iselin, orc, hurt: (id: string, damage: number) => t.edit((w) => { w.creature(id).damage = damage; w.touch() }) }
}
const spell = (actor: string, id: string, level: number, targets?: string[]) => ({ type: 'cast' as const, actor, book: actor === 'dagna' ? 'class.cleric' : 'class.wizard', spell: `action.${id}`, level, ...(targets ? { targets } : {}) })
const left = (t: Table, id: string) => t.state.creatures[id]!.spellbooks

describe('without a fight', () => {
  it('a spell heals and is gone for the day', () => {
    const { t, brana, dagna, hurt } = setup()
    hurt(brana, 20)
    const before = t.hp(brana)
    // Cure light wounds: 1d8 + 1 per caster level, at most 5. A cleric gives up a prepared spell for it.
    t.dice(5).do(spell(dagna, 'cure-light-wounds', 1, [brana]))
    expect(t.hp(brana)).toBe(before + 5 + 4)
    expect(left(t, dagna)['class.cleric']!.prepared.filter((p) => p.level === 1 && p.used)).toHaveLength(1)
    expect(t.happened('cast')).toMatchObject([{ caster: dagna, targets: [brana] }])
  })
  it('a spell that takes a round in a fight is simply done', () => {
    const { t, brana, iselin } = setup()
    t.edit((w) => { w.creature(iselin).spellbooks['class.wizard']!.prepared.find((p) => p.level === 1)!.spell = 'action.enlarge-person'; w.touch() })
    t.do(spell(iselin, 'enlarge-person', 1, [brana]))
    expect(t.happened('applied').map((e) => e.target)).toContain(brana)
  })
  it('what spreads around the caster reaches those who are named, as far as it can be meant for them', () => {
    const { t, brana, dagna, orc } = setup()
    t.do(spell(dagna, 'bless', 1, [dagna, brana, orc]))
    expect([dagna, brana, orc].map((id) => t.has(id, 'feature.bless'))).toEqual([true, true, false])
  })
  it('a potion is drunk', () => {
    const { t, brana, hurt } = setup()
    hurt(brana, 20)
    const before = t.hp(brana)
    const potion = Object.values(t.state.items).find((i) => i.base === 'item.potion-of-cure-light-wounds')!
    t.dice(3).do({ type: 'use-item', actor: brana, item: potion.id })
    expect(t.hp(brana)).toBe(before + 3 + 1)
    expect(t.state.items[potion.id]).toBeUndefined()
  })
  it('a bitter steadies the hand of whoever drinks it, for an hour', () => {
    const t = new Table(content)
    const spec = hero('fighter', 1)
    const [brana, other] = [t.hero({ ...spec, equipment: [...spec.equipment!, { item: 'item.grandmothers-bitter' }] }), t.hero(hero('rogue', 1))]
    const attack = (id: string) => t.stat(id, 'attack')
    const before = [attack(brana), attack(other)]
    t.do({ type: 'use-item', actor: brana, item: Object.values(t.state.items).find((i) => i.base === 'item.grandmothers-bitter')!.id })
    expect([attack(brana), attack(other)]).toEqual([before[0]! + 2, before[1]!])
    expect(Object.values(t.state.items).some((i) => i.base === 'item.grandmothers-bitter')).toBe(false)
    // 600 rounds are an hour.
    const wait = (rounds: number) => t.edit((w) => { w.state.clock += rounds; w.countDown(rounds, () => true) })
    wait(599)
    expect(attack(brana)).toBe(before[0]! + 2)
    wait(1)
    expect(attack(brana)).toBe(before[0]!)
  })
  it('a stance is taken, and an ability costs its use', () => {
    const { t, brana, dagna, hurt } = setup()
    t.do({ type: 'use', actor: brana, action: 'action.power-attack' })
    expect(t.has(brana, 'feature.power-attack-stance')).toBe(true)
    hurt(brana, 20)
    const channel = t.look((w) => w.usesLeft(dagna, 'channel'))
    t.do({ type: 'use', actor: dagna, action: 'action.channel-healing-selective', targets: [dagna, brana] })
    expect(t.look((w) => w.usesLeft(dagna, 'channel'))).toBe(channel - 1)
    expect(t.happened('heal').map((e) => e.target)).toContain(brana)
  })
  it('what is made to harm, or needs a place on the ground, waits for a fight', () => {
    const { t, dagna, iselin, orc } = setup()
    expect(t.refused(spell(iselin, 'magic-missile', 1, [orc]))).toBe('only in a fight')
    expect(t.refused(spell(dagna, 'hold-person', 2, [orc]))).toBe('only in a fight')
    expect(t.refused(spell(dagna, 'spiritual-weapon', 2, [orc]))).toBe('only in a fight')
  })
  it('nobody does anything who lies there dying', () => {
    const { t, brana, dagna, hurt } = setup()
    hurt(dagna, t.hp(dagna) + 2)
    t.edit((w) => w.checkDown(dagna, dagna, null))
    expect(t.refused(spell(dagna, 'bless', 1, [brana]))).toBe('cannot act now')
  })
  it('the rules see which spells harm and which need a place to be aimed at', () => {
    const { t, iselin, brana, orc } = setup()
    const spells = ['fireball', 'web', 'sleep', 'hold-person', 'magic-missile', 'summon-monster-1', 'bless', 'cure-light-wounds'].map((s) => content.action(`action.${s}`))
    expect(spells.map(isHarmful)).toEqual([true, true, true, true, true, false, false, false])
    expect(spells.map(needsSquares)).toEqual([true, true, true, true, true, true, false, false])
    // Without squares they cannot be done. Whoever aims them has to lay some down first.
    expect(spells.map((s) => onlyInFight(s) !== null)).toEqual([true, true, true, true, true, true, false, false])
    // Sleep needs no attack and does no damage, and is meant for enemies all the same.
    for (const id of [orc, brana]) expect(t.look((w) => outcomeFor(w, iselin, content.action('action.sleep'), id).does)).toBe('harms')
  })
})
