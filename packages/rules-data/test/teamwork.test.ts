// Teamwork feats. The numbers are those of the Advanced Player's Guide.
import { expect, it } from 'vitest'
import { Company, mainWeapon, previewAttack } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
function flank(feats: string[], both = true, first = 'fighter') {
  const t = new Table(content)
  const [a, b] = [t.hero({ ...hero(first, 4), name: 'A' }), t.hero({ ...hero('fighter', 4), name: 'B' })]
  const ogre = t.monster('creature.ogre')
  t.edit((w) => { w.creature(ogre).damage = -300; for (const f of feats) for (const id of both ? [a, b] : [a]) w.applyFeature(id, `feature.${f}`, { source: id }) })
  // The ogre fills four squares.
  t.fight({ [a]: [4, 5], [b]: [7, 5], [ogre]: [5, 5] }).turnOf(a)
  const bonus = () => t.look((w) => previewAttack(w, { attacker: a, target: ogre, slot: { weapon: mainWeapon(w, a), label: 'x', penalty: 0, offHand: false } }).bonus)
  return { t, a, b, ogre, bonus }
}
it('Outflank: flanking gives +4, but only with a friend who has it too', () => {
  const plain = flank([]).bonus()
  expect(flank(['outflank']).bonus() - plain).toBe(2)
  expect(flank(['outflank'], false).bonus()).toBe(plain)
})
it('Outflank: a critical hit gives the friend an attack of opportunity', () => {
  const { t, a, b, ogre } = flank(['outflank'])
  t.dice(20, 19).do({ type: 'attack', actor: a, target: ogre }, 'yes')
  expect(t.happened('attack').map((e) => [e.attacker, e.opportunity])).toEqual([[a, false], [b, true]])
  const without = flank([])
  without.t.dice(20, 19).do({ type: 'attack', actor: without.a, target: without.ogre }, 'yes')
  expect(without.t.happened('attack')).toHaveLength(1)
  // Nobody strikes at somebody who falls from that very blow.
  const last = flank(['outflank'])
  last.t.edit((w) => { w.creature(last.ogre).damage = w.stat(last.ogre, 'hp').total - 1 })
  last.t.dice(20, 19).do({ type: 'attack', actor: last.a, target: last.ogre })
  expect(last.t.happened('attack')).toHaveLength(1)
  expect(last.t.state.pending).toBe(null)
})
it('Precise Strike: 1d6 more, and the place says so beforehand', () => {
  const { t, a, b, ogre } = flank(['precise-strike'])
  expect(new Company(t.state, content, a).at().own).toContainEqual(expect.objectContaining({ name: 'Precise Strike', target: ogre, with: [b], bonuses: [{ stat: 'damage', value: 3, dice: '1d6' }] }))
  t.dice(15).do({ type: 'attack', actor: a, target: ogre })
  expect(t.happened('damage')[0]!.parts.map((p) => p.label)).toContain('Precise Strike')
})
it('Sneak Attack is told where flanking opens the way for it', () => {
  const { t, a } = flank([], true, 'rogue')
  // Level 4: 2d6.
  expect(new Company(t.state, content, a).at().own).toContainEqual(expect.objectContaining({ name: 'Sneak Attack', bonuses: [{ stat: 'damage', value: 7, dice: '2d6' }] }))
})
it('Shield Wall: +1 beside a light shield, +2 beside a heavy one, nothing further away or without a shield', () => {
  const wall = (theirs: string[], x = 3) => {
    const t = new Table(content)
    const [a, b] = [t.hero({ ...hero('fighter', 1), name: 'A', equipment: [{ item: 'item.light-shield' }] }), t.hero({ ...hero('fighter', 1), name: 'B', equipment: theirs.map((item) => ({ item })) })]
    const ogre = t.monster('creature.ogre')
    const before = t.stat(a, 'ac')
    t.edit((w) => { for (const id of [a, b]) w.applyFeature(id, 'feature.shield-wall', { source: id }) })
    t.fight({ [a]: [2, 5], [b]: [x, 5], [ogre]: [15, 15] })
    return t.stat(a, 'ac') - before
  }
  expect([wall(['item.light-shield']), wall(['item.heavy-shield']), wall(['item.tower-shield']), wall([]), wall(['item.heavy-shield'], 4)]).toEqual([1, 2, 2, 0, 0])
})
