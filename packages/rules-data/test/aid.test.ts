// First aid for the dying. The numbers are those of the rulebook.
import { describe, expect, it } from 'vitest'
import { loadGame, optionsFor, saveGame, setAid, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadDefinitions, loadRules } from '../src/node.ts'
import { rulesContent } from '../src/index.ts'

const content = loadRules()
const FIRST = 'action.first-aid'
/** Somebody plain, so that Heal is +0. */
const plain = (name: string, more: Partial<HeroSpec> = {}): HeroSpec => ({ ...hero('fighter', 1), name, scores: { str: 10, dex: 10, con: 12, int: 10, wis: 10, cha: 10 }, equipment: [], ...more })
function scene(aid: string | null, { below = 1, kit = false, at = [3, 2] as [number, number], of = content } = {}) {
  const t = new Table(of)
  const a = t.hero(plain('Ada', kit ? { equipment: [{ item: 'item.healers-kit' }] } : {}))
  const b = t.hero(plain('Ben'))
  const orc = t.monster('creature.orc')
  t.edit((w) => { w.state.party = [a, b].map((creature) => ({ creature, as: 'active' as const })); setAid(w, aid) })
  t.fight({ [a]: [2, 2], [b]: at, [orc]: [9, 9] }).turnOf(a)
  t.edit((w) => w.damage({ target: b, source: orc, parts: [{ amount: w.hp(b) + below, type: 'slashing', label: 'x' }] }))
  const use = { type: 'use' as const, actor: a, action: aid ?? FIRST, targets: [b] }
  const option = () => t.look((w) => optionsFor(w, a).actions.find((o) => o.id === aid))
  const ben = () => ({ stable: t.state.creatures[b]!.stable, dead: t.state.creatures[b]!.dead, hp: t.hp(b) })
  return { t, a, b, orc, use, option, ben, chance: () => option()?.targets.find((it) => it.target === b)?.chance }
}

describe('first aid', () => {
  it('is a check with Heal against 15, and they stay on the ground', () => {
    const good = scene(FIRST)
    expect(good.chance()).toBe(30)
    good.t.dice(15).do(good.use)
    expect(good.ben()).toEqual({ stable: true, dead: false, hp: -1 })
    expect(good.t.has(good.b, 'feature.dying')).toBe(true)
    const bad = scene(FIRST)
    bad.t.dice(14).do(bad.use)
    expect(bad.ben()).toEqual({ stable: false, dead: false, hp: -1 })
  })
  it('takes a standard action, and only somebody beside you who still bleeds', () => {
    const { t, use, a, b } = scene(FIRST)
    expect(t.refused({ ...use, targets: [a] })).toMatch(/not dying/)
    t.dice(20).do(use)
    expect(t.state.encounter!.turns[a]!.standard).toBe(0)
    expect(t.refused(use)).not.toBeNull()
    const far = scene(FIRST, { at: [6, 2] })
    expect(far.t.refused(far.use)).toMatch(/out of range/)
    expect(far.option()).toBeDefined()
    expect(b).toBeDefined()
  })
  it('is not offered when nobody needs it, to animals, or when the game has none', () => {
    const { t, option, use, b, a } = scene(FIRST)
    t.edit((w) => { w.creature(a).scores.int = 2 })
    expect(option()).toBeUndefined()
    t.edit((w) => { w.creature(a).scores.int = 10; w.creature(b).stable = true })
    expect(option()).toBeUndefined()
    const none = scene(null)
    expect(none.t.refused(none.use)).toMatch(/does not have this ability/)
    expect(use.action).toBe(FIRST)
  })
  it('is offered to an animal that knows how, with the bonus it has', () => {
    const taught = rulesContent([...loadDefinitions(), { data: { id: 'feature.taught', name: 'Taught', kind: 'monster-ability', rules: [{ rule: 'knows-aid', set: true }], modifiers: [{ stat: 'skill.heal', value: 2 }] } }].map((it) => ({ source: 'test', ...it })))
    const { t, a, chance } = scene(FIRST, { of: taught })
    t.edit((w) => { w.creature(a).scores.int = 2 })
    expect(chance()).toBeUndefined()
    t.edit((w) => { w.applyFeature(a, 'feature.taught', { source: a, ends: [] }) })
    // 30 percent with +0.
    expect(chance()).toBe(40)
  })
  it('allows an attack of opportunity', () => {
    const { t, a, orc, use } = scene(FIRST)
    t.edit((w) => { w.state.encounter!.positions[orc] = { x: 2, y: 3, layer: 0 }; w.creature(a).damage = -100; w.creature(orc).reactions['reaction.opportunity'] = { mode: 'always' }; w.touch() })
    t.dice(10, 1, 1, 15).do(use)
    expect(t.happened('attack')).toHaveLength(1)
  })
  it('a kit adds 2 and is used up after ten times', () => {
    const { t, use, chance, ben } = scene(FIRST, { kit: true })
    expect(chance()).toBe(40)
    t.dice(13).do(use)
    expect(ben().stable).toBe(true)
    const kit = Object.values(t.state.items).find((i) => i.base === 'item.healers-kit')!
    expect(kit.charges).toBe(9)
    const last = scene(FIRST, { kit: true })
    last.t.edit((w) => { Object.values(w.state.items).find((i) => i.base === 'item.healers-kit')!.charges = 1 })
    last.t.dice(2).do(last.use)
    expect(Object.values(last.t.state.items).some((i) => i.base === 'item.healers-kit')).toBe(false)
  })
  it('ends bleeding too', () => {
    const { t, b, use } = scene(FIRST)
    t.edit((w) => w.applyFeature(b, 'feature.bleeding', { source: b }))
    t.dice(15).do(use)
    expect(t.has(b, 'feature.bleeding')).toBe(false)
  })
})

it('which way it is stays in the save', () => {
  const { t } = scene(FIRST)
  const loaded = loadGame(saveGame(t.state), content)
  expect(loaded.ok && loaded.state.aid).toBe(FIRST)
})

describe('as a rule of the house it spares them the injury', () => {
  const SPARES = 'action.kind-hands'
  const kinder = rulesContent([...loadDefinitions(), { data: { id: SPARES, name: 'Kind Hands', text: 'Test.', target: { kind: 'creature', who: 'allies', range: 'touch' }, aid: { skill: 'skill.heal', dc: 15, spares: true }, worth: 1, glyph: 'heart' } }])
  it('is remembered until the next wound', () => {
    const { t, b, orc, use } = scene(SPARES, { of: kinder })
    t.dice(15).do(use)
    expect(t.state.creatures[b]!.tended).toBe(true)
    t.edit((w) => w.damage({ target: b, source: orc, parts: [{ amount: 1, type: 'slashing', label: 'x' }] }))
    expect(t.state.creatures[b]!.tended).toBeUndefined()
  })
  it('helps somebody who bleeds no more too, but only once', () => {
    const { t, b, option, use } = scene(SPARES, { of: kinder })
    t.edit((w) => { w.creature(b).stable = true })
    expect(option()).toBeDefined()
    t.dice(15).do(use)
    expect(t.state.creatures[b]!.tended).toBe(true)
    expect(option()).toBeUndefined()
  })
  it('is not in the rulebook', () => {
    const { t, b, use } = scene(FIRST)
    t.dice(15).do(use)
    expect(t.state.creatures[b]!.tended).toBeUndefined()
  })
})
