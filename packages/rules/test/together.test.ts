import { expect, it } from 'vitest'
import { Company, FLANKING, type BattleMap, type Point } from '../src/index.ts'
import { openField } from '../src/testing.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const at = (x: number, y: number): Point => ({ x, y, layer: 0 })
const made = [
  { id: 'feature.pincer', name: 'Pincer', kind: 'feat', modifiers: [{ stat: 'damage.weapon', value: 3, when: { 'partner-has': 'feature.pincer' } }] },
  { id: 'feature.dread', name: 'Dread', kind: 'feat', aura: { feature: 'feature.dreading', affects: 'enemies', radius: 5 } },
  { id: 'feature.dreading', name: 'Dreading', kind: 'condition', modifiers: [{ stat: 'save.will', value: -2 }] },
  { id: 'feature.anthem', name: 'Anthem', kind: 'feat', aura: { feature: 'feature.sung', affects: 'allies' } },
  { id: 'feature.sung', name: 'Sung', kind: 'feat', modifiers: [{ stat: 'attack', value: 1 }] },
]
const content = contentOf(pack('test', [...definitions, ...made], handlers))
/** A stands left of the brute, B far off, unless said otherwise. */
function trio(b: [number, number] = [6, 5], feats: { a?: string[]; b?: string[] } = {}, map: BattleMap = openField(), a: [number, number] = [1, 5]) {
  const t = new Table(content)
  const [one, two, brute] = [t.hero(soldier('A')), t.hero(soldier('B')), t.monster('creature.brute')]
  for (const [id, list] of [[one, feats.a ?? []], [two, feats.b ?? []]] as const) for (const f of list) t.edit((w) => w.applyFeature(id, `feature.${f}`, { source: id }))
  t.fight({ [one]: a, [two]: b, [brute]: [5, 5] }, map).turnOf(one)
  return { t, a: one, b: two, brute, company: new Company(t.state, content, one) }
}

it('finds flanking for a place before anybody has gone there, for both of them', () => {
  const { company, a, b, brute } = trio()
  const { own, others } = company.at(at(4, 5))
  expect(own).toEqual([{ who: a, target: brute, with: [b], source: FLANKING, name: 'flanking', text: null, bonuses: [{ stat: 'attack', value: 2 }] }])
  expect(others).toMatchObject([{ who: b, target: brute, with: [a], source: FLANKING, bonuses: [{ stat: 'attack', value: 2 }] }])
  expect(company.at()).toEqual({ own: [], others: [], flankedBy: [] })
})
it('says of every place in a word what it is good for', () => {
  const { company } = trio()
  const all = [4, 5, 6].flatMap((x) => [4, 5, 6].map((y) => [x, y] as const)).filter(([x, y]) => !(y === 5 && x >= 5))
  expect(all.filter(([x, y]) => company.kindAt(at(x, y)) === 'flanking')).toEqual([[4, 5]])
  expect(company.kindAt(at(1, 1))).toBeNull()
})
it('nothing comes of it with a friend who does not threaten, or against somebody who cannot be flanked', () => {
  const { t, a, b } = trio()
  t.edit((w) => w.applyFeature(b, 'feature.frozen', { source: b }))
  expect(new Company(t.state, content, a).at(at(4, 5))).toMatchObject({ own: [], others: [] })
})
it('a feat that asks for a partner works only if both have it, and is shown beside flanking', () => {
  const names = (feats: { a?: string[]; b?: string[] }) => trio([6, 5], feats).company.at(at(4, 5)).own.map((boon) => boon.name)
  expect(names({ a: ['pincer'] })).toEqual(['flanking'])
  expect(names({ a: ['pincer'], b: ['pincer'] })).toEqual(['flanking', 'Pincer'])
})
it('auras show where they begin to reach, in both directions, and one that reaches everywhere is no matter of places', () => {
  // The banner reaches 10 feet and gives at least +1.
  const far = trio([15, 5], { b: ['banner'] })
  expect(far.company.kindAt(at(13, 5))).toBe('team')
  expect(far.company.kindAt(at(12, 5))).toBeNull()
  expect(far.company.at(at(13, 5)).own).toMatchObject([{ who: far.a, target: null, with: [far.b], name: 'Inspired' }])
  const mine = trio([15, 5], { a: ['banner'] })
  expect(mine.company.at(at(13, 5)).others).toMatchObject([{ who: mine.b, with: [mine.a], name: 'Inspired' }])
  expect(trio([15, 5], { b: ['anthem'] }).company.at(at(14, 5)).own).toEqual([])
})
it('tells which enemies are weakened by whoever stands there', () => {
  const { company, brute, a } = trio([15, 5], { a: ['dread'] })
  expect(company.at(at(4, 4)).others).toMatchObject([{ who: brute, with: [a], name: 'Dreading' }])
  expect(company.kindAt(at(3, 4))).toBeNull()
})
it('warns of enemies who would have somebody between them', () => {
  const { t, a } = trio([15, 5])
  const second = t.monster('creature.brute')
  t.edit((w) => { w.state.encounter!.positions[second] = at(3, 5) })
  expect(new Company(t.state, content, a).at(at(4, 5)).flankedBy).toHaveLength(2)
  expect(new Company(t.state, content, a).at(at(4, 4)).flankedBy).toEqual([])
})
it('leaves the fight as it is', () => {
  const { t, company } = trio()
  const before = JSON.stringify(t.state)
  company.at(at(4, 5)); company.kindAt(at(4, 5))
  expect(JSON.stringify(t.state)).toBe(before)
})
