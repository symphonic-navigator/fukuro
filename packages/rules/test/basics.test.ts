import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { BONUS_TYPES, checkContent, CORE, evalExpr, karmicDice, resizeDamage, rollDie, seededDice, stack, type Part } from '../src/index.ts'
import { pack } from '../src/testing.ts'
import { definitions, handlers } from './fixtures.ts'

describe('values', () => {
  const names: Record<string, number> = { level: 5, 'state.kills': 2, 'class.fighter': 3 }
  const value = (text: string) => evalExpr(text, (name) => names[name]!)
  it('does arithmetic in the usual order', () => {
    expect(value('1 + 2 * 3')).toBe(7)
    expect(value('floor(level / 2) + 1')).toBe(3)
    expect(value('min(state.kills * 2, 6) - class.fighter')).toBe(1)
    expect(value('-(level - 7)')).toBe(2)
  })
  it.each(['1 +', 'level > 3', 'if(1)', '(2', '2 3', ''])('refuses "%s" with a readable message', (text) => {
    expect(() => value(text)).toThrow(/cannot read the value/)
  })
})

describe('stacking', () => {
  const p = (value: number, type: Part['type'], source: string): Part => ({ value, type, source, label: source })
  it('counts only the best bonus of a type', () => expect(stack([p(2, 'morale', 'a'), p(3, 'morale', 'b')]).total).toBe(3))
  it('adds dodge and untyped bonuses', () => expect(stack([p(1, 'dodge', 'a'), p(1, 'dodge', 'b'), p(2, 'untyped', 'c')]).total).toBe(4))
  it('does not add the same source twice', () => expect(stack([p(1, 'dodge', 'a'), p(1, 'dodge', 'a')]).total).toBe(1))
  it('adds penalties of the same type', () => expect(stack([p(-2, 'morale', 'a'), p(-1, 'morale', 'b')]).total).toBe(-3))
  it('does not depend on the order', () => {
    const part = fc.record({ value: fc.integer({ min: -5, max: 5 }), type: fc.constantFrom(...BONUS_TYPES), source: fc.constantFrom('a', 'b', 'c'), label: fc.constant('x') })
    fc.assert(fc.property(fc.array(part), (parts) => stack(parts).total === stack([...parts].reverse()).total))
  })
})

describe('dice', () => {
  it('rolls the same for the same seed, and every face equally often', () => {
    const [a, b] = [seededDice(42), seededDice(42)]
    expect(Array.from({ length: 50 }, () => rollDie(a, 20))).toEqual(Array.from({ length: 50 }, () => rollDie(b, 20)))
    const counts = new Array<number>(20).fill(0)
    for (let i = 0; i < 40000; i++) counts[rollDie(a, 20) - 1]!++
    for (const n of counts) expect(Math.abs(n - 2000)).toBeLessThan(250)
  })
  it('softens bad luck with karmic dice', () => {
    const average = (dice: ReturnType<typeof seededDice>) => Array.from({ length: 20000 }, () => rollDie(dice, 20)).reduce((x, y) => x + y) / 20000
    expect(average(karmicDice(3))).toBeGreaterThan(average(seededDice(3)) + 0.25)
  })
  it('knows the damage of larger and smaller weapons', () => {
    expect(resizeDamage('1d8', 1)).toBe('2d6')
    expect(resizeDamage('1d12', 1)).toBe('3d6')
    expect(resizeDamage('1d8', -1)).toBe('1d6')
    // What does no damage does none at any size.
    expect([resizeDamage('0', -1), resizeDamage('0', 1)]).toEqual(['0', '0'])
  })
})

describe('the validator', () => {
  const problems = (...extra: object[]) => checkContent([CORE, pack('test', definitions, handlers), pack('new', extra)]).issues.map((i) => `${i.path}: ${i.message}`)
  const feature = { id: 'feature.x', name: 'X', kind: 'feat' }
  it('accepts the test content', () => expect(problems(feature)).toEqual([]))
  it.each([
    ['a misspelled key', { ...feature, modifers: [] }, 'did you mean "modifiers"'],
    ['a misspelled stat', { ...feature, modifiers: [{ stat: 'atack', value: 1 }] }, 'did you mean "attack"'],
    ['a misspelled rule', { ...feature, rules: [{ rule: 'can-atack', set: false }] }, 'did you mean "can-attack"'],
    ['the wrong kind of rule value', { ...feature, rules: [{ rule: 'can-attack', set: 3 }] }, 'needs a boolean'],
    ['an unknown moment', { ...feature, on: { 'attack.hits': { handler: 'count' } } }, 'did you mean "attack.hit"'],
    ['a role that does not exist', { ...feature, on: { 'attack.hit': { handler: 'count', as: 'victim', params: { key: 'n' } } } }, 'possible: attacker, target, anyone'],
    ['a handler at the wrong moment', { ...feature, on: { rest: { handler: 'count', params: { key: 'n' } } } }, 'works at creature.dropped, attack.hit, not at rest'],
    ['missing handler parameters', { ...feature, on: { 'attack.hit': { handler: 'count' } } }, 'on.attack.hit.handler.params.key'],
    ['a reference to nothing', { ...feature, features: ['feature.shakey'] }, 'did you mean "feature.shaky"'],
    ['the same choice where there is none', { ...feature, prerequisites: [{ feature: 'feature.shaky', same: true }] }, 'nobody says what Shaky is for'],
    ['an unknown value', { ...feature, modifiers: [{ stat: 'attack', value: 'mod.strength' }] }, 'the value "mod.strength" is not known'],
  ])('explains %s', (_, definition, message) => expect(problems(definition).join('\n')).toContain(message))
})
