// An action that says of which other one it is like: a spell somebody can do without being a caster.
import { describe, expect, it } from 'vitest'
import { checkContent } from '../src/index.ts'
import { CORE } from '../src/core.ts'
import { pack } from '../src/testing.ts'

const SPELL = { id: 'action.spark', name: 'Spark', text: 'A spark.', cost: '1-round', target: { kind: 'creature', range: 30 }, save: { type: 'ref', effect: 'half' }, damage: [{ dice: '1d4', type: 'fire' }], glyph: 'flame', spell: { lists: {}, school: 'evocation' } }
const check = (...more: object[]) => checkContent([CORE, pack('x', [SPELL, ...more])])

describe('an action like another one', () => {
  it('takes what it does not say, save for being a spell', () => {
    const { content, issues } = check({ id: 'action.trick', like: 'action.spark', name: 'Trick', cost: 'standard', save: { dc: 12 } })
    expect(issues).toEqual([])
    const it = content!.action('action.trick')
    expect([it.name, it.text, it.cost, it.glyph, it.spell]).toEqual(['Trick', 'A spark.', 'standard', 'flame', undefined])
    expect(it.save).toMatchObject({ type: 'ref', effect: 'half', dc: 12 })
    expect(it.damage).toHaveLength(1)
  })
  it('has to be like something that is there, and not in a circle', () => {
    expect(check({ id: 'action.trick', like: 'action.spork', name: 'Trick', target: { kind: 'self' } }).issues.map((i) => i.message).join()).toMatch(/action\.spork/)
    const target = { kind: 'self' }
    expect(check({ id: 'action.a', name: 'A', target, like: 'action.b' }, { id: 'action.b', name: 'B', target, like: 'action.a' }).issues.map((i) => i.message).join()).toMatch(/in a circle/)
  })
})
