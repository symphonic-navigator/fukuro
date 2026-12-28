// The working example behind docs/cookbook/set-the-pace-of-levels.md. The recipe quotes it, so change both together.
import { expect, it } from 'vitest'
import { award, defineHandler, progressOf, type ContentPack } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { rulesContent } from '../../src/index.ts'
import { hero } from '../../src/node.ts'
import { loadDefinitions } from '../../src/node.ts'

const curious = {
  id: 'feature.curious', name: 'Curious', kind: 'feat', text: 'Learns twice as much from what others overlook.',
  on: { 'experience.gaining': { as: 'who', handler: 'more-experience', params: { factor: 2, reasons: ['discovery'] } } },
}
const young = {
  id: 'feature.young', name: 'Young', kind: 'racial-trait', text: 'Needs only half the experience for a level.',
  on: { 'level.costing': { as: 'who', handler: 'other-pace', params: { factor: 0.5 } } },
}
const secondWind = defineHandler({
  name: 'heal-on-level', on: 'level.gained',
  doc: 'Whoever goes up a level is whole again.',
  run(ctx) { ctx.heal(ctx.self, ctx.stat(ctx.self, 'hp').total, ctx.self) },
})
const blessed = { id: 'feature.blessed', name: 'Blessed', kind: 'racial-trait', on: { 'level.gained': { as: 'who', handler: 'heal-on-level' } } }

const myGame: ContentPack = { name: 'my-game', definitions: [{ data: curious }, { data: young }, { data: blessed }], handlers: [secondWind], experience: { 'fights-per-level': 10 } }
const content = rulesContent(loadDefinitions(), myGame)

it('the dial makes the whole way shorter, and features change it for one hero', () => {
  const t = new Table(content)
  const [brana, pell] = [t.hero({ ...hero('fighter', 1), feats: ['feature.curious'] }), t.hero(hero('rogue', 1))]
  t.edit((w) => { w.state.party = [brana, pell].map((creature) => ({ creature, as: 'active' as const })) })
  // 2000 for level 2 at 20 fights, so 1000 at 10.
  expect(t.look((w) => [progressOf(w, brana).next, progressOf(w, pell).next])).toEqual([1000, 1000])
  t.edit((w) => { w.applyFeature(pell, 'feature.young', { source: pell }); award(w, { reason: 'discovery', each: 300 }); award(w, { reason: 'quest', each: 100 }) })
  expect(t.look((w) => [progressOf(w, brana).experience, progressOf(w, pell)])).toEqual([700, { level: 1, experience: 400, from: 0, next: 500, ready: 0 }])
})
it('something can happen with every level', () => {
  const t = new Table(content)
  const brana = t.hero(hero('fighter', 1))
  t.edit((w) => { w.applyFeature(brana, 'feature.blessed', { source: brana }); w.creature(brana).experience = 1000; w.creature(brana).damage = 5 })
  t.do({ type: 'level-up', actor: brana, into: 'class.fighter' })
  expect(t.look((w) => w.hp(brana) === w.stat(brana, 'hp').total)).toBe(true)
})
