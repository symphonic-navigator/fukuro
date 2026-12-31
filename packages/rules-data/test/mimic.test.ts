// The mimic against the numbers in the rulebook, and what sticks to it.
import { describe, expect, it } from 'vitest'
import { inSlot } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
function meet() {
  const t = new Table(content)
  const m = t.monster('creature.mimic')
  const h = t.hero(hero('fighter', 3))
  t.fight({ [m]: [3, 2], [h]: [4, 2] }).turnOf(m)
  return { t, m, h }
}
/** The mimic hits and does little damage: the hero sticks to it. */
const stuck = () => {
  const it = meet()
  it.t.dice(15, 1).do({ type: 'attack', actor: it.m, target: it.h })
  return it
}
/** The hero strikes with the sword and hits; the save of the hero shows `save`. */
const struck = (save: number) => {
  const { t, m, h } = meet()
  const sword = t.look((w) => inSlot(w, h, 'main-hand')!.id)
  t.turnOf(h).dice(15, 2, 2, save).do({ type: 'attack', actor: h, target: m })
  return { t, m, h, sword }
}

it('has the values of its stat block', () => {
  const { t, m } = meet()
  expect({
    hp: t.hp(m), ac: t.stat(m, 'ac'), touch: t.stat(m, 'ac', { tags: ['touch'] }), flat: t.stat(m, 'ac', { tags: ['flat-footed'] }),
    fort: t.stat(m, 'save.fort'), ref: t.stat(m, 'save.ref'), will: t.stat(m, 'save.will'), initiative: t.stat(m, 'initiative'), cmb: t.stat(m, 'cmb'), cmd: t.stat(m, 'cmd'),
    perception: t.stat(m, 'skill.perception'), climb: t.stat(m, 'skill.climb'), disguise: t.stat(m, 'skill.disguise'), posing: t.stat(m, 'skill.disguise', { tags: ['posing'] }), speed: t.stat(m, 'speed'),
  }).toEqual({ hp: 52, ac: 16, touch: 11, flat: 15, fort: 5, ref: 5, will: 6, initiative: 5, cmb: 9, cmd: 20, perception: 14, climb: 14, disguise: 10, posing: 30, speed: 10 })
})
it('slams at +10 for 1d8+6', () => {
  const { t, m, h } = meet()
  t.dice(15, 3).do({ type: 'attack', actor: m, target: h })
  expect(t.happened('attack')[0]).toMatchObject({ bonus: 10 })
  expect(t.happened('damage')[0]!.amount).toBe(9)
})
it('does not mind acid', () => {
  const { t, m, h } = meet()
  t.edit((w) => w.damage({ target: m, source: h, parts: [{ amount: 20, type: 'acid', label: 'x' }], weapon: null }))
  expect(t.hp(m)).toBe(52)
})

describe('whoever is hit sticks to it', () => {
  it('and goes nowhere', () => {
    const { t, h } = stuck()
    expect(t.look((w) => [w.has(h, 'feature.stuck-fast'), w.rule(h, 'can-move')])).toEqual([true, false])
  })
  it('until they pull free against its combat maneuver defense of 20', () => {
    const { t, h } = stuck()
    // Base attack bonus 3 and Strength, with the 2 it costs to be held.
    t.turnOf(h).dice(1).do({ type: 'use', actor: h, action: 'action.pull-free' })
    expect(t.look((w) => w.has(h, 'feature.stuck-fast'))).toBe(true)
    expect(t.happened('check')[0]).toMatchObject({ dc: 20 })
    t.turnOf(h).dice(20).do({ type: 'use', actor: h, action: 'action.pull-free' })
    expect(t.look((w) => w.has(h, 'feature.stuck-fast'))).toBe(false)
  })
  it('or until it is down', () => {
    const { t, m, h } = stuck()
    t.edit((w) => w.damage({ target: m, source: h, parts: [{ amount: 53, type: 'fire', label: 'x' }], weapon: null }))
    expect(t.look((w) => w.has(h, 'feature.stuck-fast'))).toBe(false)
  })
  it('and can be crushed for the slam and the squeeze', () => {
    const { t, m, h } = stuck()
    t.turnOf(m).dice(10, 3, 4).do({ type: 'use', actor: m, action: 'action.crush', targets: [h] })
    // Two times 1d8+6.
    expect(t.happened('damage')[0]).toMatchObject({ target: h, amount: 3 + 4 + 12 })
  })
  it('nobody else can', () => {
    const { t, m, h } = meet()
    expect(t.refused({ type: 'use', actor: m, action: 'action.crush', targets: [h] })).toContain('does not stick')
  })
})

describe('a weapon that hits it', () => {
  it('sticks without a Reflex save', () => {
    const { t, h, sword } = struck(1)
    expect(t.look((w) => [inSlot(w, h, 'main-hand'), w.has(h, 'feature.weapon-stuck')])).toEqual([undefined, true])
    // It cannot simply be picked up.
    expect(t.refused({ type: 'pick-up', actor: h, item: sword })).toBe('is not on the ground')
  })
  it('stays in the hand with one', () => {
    const { t, h, sword } = struck(19)
    expect(t.look((w) => inSlot(w, h, 'main-hand')?.id)).toBe(sword)
  })
  it('comes off with a Strength check against 17', () => {
    const { t, h, sword } = struck(1)
    t.turnOf(h).dice(3).do({ type: 'use', actor: h, action: 'action.pry-loose' })
    expect(t.look((w) => inSlot(w, h, 'main-hand'))).toBeUndefined()
    t.turnOf(h).dice(19).do({ type: 'use', actor: h, action: 'action.pry-loose' })
    expect(t.look((w) => [inSlot(w, h, 'main-hand')?.id, w.has(h, 'feature.weapon-stuck')])).toEqual([sword, false])
  })
  it('comes off by itself when it is down', () => {
    const { t, m, h, sword } = struck(1)
    t.edit((w) => w.damage({ target: m, source: h, parts: [{ amount: 60, type: 'fire', label: 'x' }], weapon: null }))
    expect(t.look((w) => [inSlot(w, h, 'main-hand')?.id, w.has(h, 'feature.weapon-stuck')])).toEqual([sword, false])
  })
  it('does not hold a fist, and not an arrow', () => {
    const { t, m, h } = meet()
    const sword = t.look((w) => inSlot(w, h, 'main-hand')!.id)
    t.edit((w) => w.damage({ target: m, source: h, parts: [{ amount: 3, type: 'piercing', label: 'x' }], weapon: sword, tags: ['ranged'] }))
    t.edit((w) => w.damage({ target: m, source: h, parts: [{ amount: 3, type: 'bludgeoning', label: 'x' }], weapon: 'unarmed', tags: ['melee'] }))
    expect(t.look((w) => w.has(h, 'feature.weapon-stuck'))).toBe(false)
  })
})
