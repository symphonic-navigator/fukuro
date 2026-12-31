// A natural attack that gives way to another one, depending on whom it is for.
import { describe, expect, it } from 'vitest'
import { averageHit, canReach, fullAttack, mainWeapon, optionsFor, previewAttack, study } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const beast = (attacks: object[]) => ({ id: 'creature.beast', name: 'Beast', cr: 1, type: 'animal', alignment: 'N', size: 'medium', speed: 30, scores: { str: 14, dex: 12, con: 12, int: 2, wis: 10, cha: 10 }, hitDice: 2, hitDie: 8, bab: 1, saves: { fort: 3, ref: 3, will: 0 }, attacks })
const bite = { name: 'Bite', damage: '1d6', types: ['piercing'] }
const nudge = { name: 'Nudge', damage: '0', types: ['bludgeoning'], features: ['feature.counts'], against: ['orc', 'undead'], look: { clip: 'nudge' } }
const counts = { id: 'feature.counts', name: 'Counts', text: 'Counts whom it has nudged.', kind: 'monster-ability', state: { n: 0 }, on: { 'attack.hit': { as: 'attacker', handler: 'count', params: { key: 'n' }, when: { using: 'this-item' } } } }
const meets = (foe: string, attacks: object[] = [bite, nudge]) => {
  const t = new Table(contentOf(pack('other-attack', [...definitions, counts, beast(attacks)], handlers)))
  const [me, them] = [t.monster('creature.beast'), foe === 'hero' ? t.hero(soldier('Mira')) : t.monster(foe)]
  if (foe !== 'hero') t.edit((w) => { w.creature(them).side = 'heroes' })
  t.fight({ [me]: [2, 2], [them]: [3, 2] }).turnOf(me)
  return { t, me, them, nudges: () => Object.values(t.state.instances).find((it) => it.feature === 'feature.counts')!.state['n'] }
}

describe('an attack in the place of another', () => {
  it('is used against those it is for, with what it brings', () => {
    const { t, me, them, nudges } = meets('creature.brute')
    const before = t.hp(them)
    t.dice(15)
    t.do({ type: 'attack', actor: me, target: them })
    expect(t.happened('attack')[0]).toMatchObject({ label: 'Nudge', weapon: 'natural:1', outcome: 'hit' })
    expect([t.hp(them), nudges()]).toEqual([before, 1])
  })
  it('leaves everybody else to the usual one', () => {
    const { t, me, them, nudges } = meets('creature.giant')
    const before = t.hp(them)
    // 1d6, and one and a half times Strength 14 for the only natural attack: 4 + 3.
    t.dice(19, 4)
    t.do({ type: 'attack', actor: me, target: them })
    expect(t.happened('attack')[0]).toMatchObject({ label: 'Bite', weapon: 'natural:0', outcome: 'hit' })
    expect([before - t.hp(them), nudges()]).toEqual([7, 0])
  })
  it('is no attack more, neither to choose nor in a full attack', () => {
    const { t, me, them } = meets('creature.brute')
    expect(t.look((w) => [mainWeapon(w, me), fullAttack(w, me).map((it) => it.weapon)])).toEqual(['natural:0', ['natural:0']])
    expect(t.look((w) => optionsFor(w, me)).attacks.map(({ name, instead }) => ({ name, instead }))).toEqual([{ name: 'Bite', instead: [{ name: 'Nudge', against: ['orc', 'undead'] }] }])
    t.dice(15)
    t.do({ type: 'full-attack', actor: me, target: them })
    expect(t.happened('attack').map((it) => it.label)).toEqual(['Nudge'])
  })
  it('takes only the place of the one above it', () => {
    const { t, me } = meets('creature.bones', [{ name: 'Kick', damage: '1d4', types: ['bludgeoning'] }, bite, nudge])
    const names = t.look((w) => fullAttack(w, me).map((slot) => previewAttack(w, { attacker: me, target: Object.keys(w.state.creatures).find((id) => id !== me)!, slot }).profile.name))
    expect(names).toEqual(['Kick', 'Nudge'])
  })
  it('is known before the dice fall: what it is, and what it does on average', () => {
    for (const [foe, name, average] of [['creature.brute', 'Nudge', 0], ['creature.giant', 'Bite', 6.5]] as const) {
      const { t, me, them } = meets(foe)
      expect(t.look((w) => {
        const preview = previewAttack(w, { attacker: me, target: them, slot: { weapon: mainWeapon(w, me), label: 'attack', penalty: 0, offHand: false } })
        return [canReach(w, me, them, mainWeapon(w, me)), preview.profile.name, averageHit(w, me, them, preview)]
      })).toEqual([null, name, average])
    }
  })
  it('stands in the bestiary with whom it is for', () => {
    const { t, me } = meets('creature.brute')
    expect(t.look((w) => study(w, me)).attacks.map((it) => [it.name, it.riders.map((r) => r.name)])).toEqual([['Bite', []], ['Nudge (against orc, undead)', ['Counts']]])
  })
  it('needs one above it', () => {
    expect(() => contentOf(pack('other-attack', [...definitions, counts, beast([nudge])], handlers))).toThrow(/attack above it/)
  })
})
