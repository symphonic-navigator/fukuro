import { expect, it } from 'vitest'
import { Company, FLANKING, signsOf, type BattleMap, type Point } from '../src/index.ts'
import { openField } from '../src/testing.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const at = (x: number, y: number): Point => ({ x, y, layer: 0 })
const made = [
  { id: 'feature.pincer', name: 'Pincer', kind: 'feat', modifiers: [{ stat: 'damage.weapon', value: 3, when: { 'partner-has': 'feature.pincer' } }] },
  { id: 'feature.dread', name: 'Dread', kind: 'feat', aura: { feature: 'feature.dreading', affects: 'enemies', radius: 5 } },
  { id: 'feature.dreading', name: 'Dreading', kind: 'condition', modifiers: [{ stat: 'save.will', value: -2 }] },
  { id: 'feature.anthem', name: 'Anthem', kind: 'feat', aura: { feature: 'feature.sung', affects: 'allies' } },
  // Like a feat of a pet that helps everybody near it, but only where they flank together.
  { id: 'feature.pack', name: 'Pack', kind: 'feat', aura: { feature: 'feature.with-the-pack', affects: 'allies', radius: 30 } },
  { id: 'feature.with-the-pack', name: 'With the Pack', kind: 'feat', modifiers: [{ stat: 'damage.weapon', value: 3, when: { 'partner-has': 'feature.pack' } }] },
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
it('a reach that only works while flanking is a gain where somebody flanks, and nowhere else', () => {
  const { company, a, b, brute } = trio([6, 5], { b: ['pack'] })
  expect(company.kindAt(at(2, 2))).toBeNull()
  expect(company.at(at(2, 2)).own).toEqual([])
  expect(company.kindAt(at(4, 5))).toBe('flanking')
  expect(company.at(at(4, 5)).own).toContainEqual(expect.objectContaining({ who: a, target: brute, with: [b], name: 'With the Pack', bonuses: [{ stat: 'damage', value: 3 }] }))
})
it('only what few places have gets a sign, flanking always', () => {
  const [wide, near, flank] = [{ flanking: false, team: ['wide'] }, { flanking: false, team: ['wide', 'near'] }, { flanking: true, team: ['wide'] }]
  expect(signsOf([wide, wide, near, flank, null])).toEqual([null, null, 'team', 'flanking', null])
  expect(signsOf([wide, wide, wide])).toEqual([null, null, null])
  // Half of them is still a choice.
  expect(signsOf([wide, null])).toEqual(['team', null])
  expect(signsOf([])).toEqual([])
})
it('an aura is the same gain everywhere in its reach, also beside an enemy', () => {
  const { company } = trio([8, 5], { b: ['banner'] })
  const [beside, away] = [company.gainsAt(at(6, 4))!, company.gainsAt(at(8, 7))!]
  expect(beside.team).toEqual(away.team)
  expect(away.team).toHaveLength(1)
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
