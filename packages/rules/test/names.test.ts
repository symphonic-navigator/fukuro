// Resources that fill up, commands that are called off, and names that content makes up itself.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { checkContent, CORE, defineActionHandler, defineHandler, formatIssue, HAPPENINGS } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const extra = [
  defineHandler({ name: 'gain-one', on: HAPPENINGS, doc: 'x', run(ctx) { ctx.gain(ctx.self, 'echoes') } }),
  defineActionHandler({ name: 'think-twice', doc: 'x', params: z.strictObject({}), run(ctx) { ctx.spend(ctx.self, 'echoes'); ctx.refuse('not now') } }),
]
const echo = { id: 'feature.knell', name: 'Echo', kind: 'feat', resources: { echoes: { max: 2, per: 'rest', empty: true } }, actions: ['action.toll'],
  modifiers: [{ stat: 'attack', value: 5, when: { 'at-least': ['uses.echoes', 2] } }], on: { 'creature.dropped': { as: 'anyone', handler: 'gain-one', when: { 'target-is': 'enemy' } } } }
const toll = { id: 'action.toll', name: 'Toll', cost: 'swift', uses: 'echoes', target: { kind: 'self' }, handler: 'think-twice' }

describe('resources that begin empty', () => {
  const content = contentOf(pack('test', definitions, [...handlers, ...extra]), pack('echo', [echo, toll]))
  const t = new Table(content)
  const a = t.hero(soldier('A', { feats: ['feature.knell'] }))
  const left = () => t.look((w) => w.usesLeft(a, 'echoes'))
  it('fill up to their maximum, count at once, and are empty again after a rest', () => {
    const before = t.stat(a, 'attack')
    expect(left()).toBe(0)
    t.edit((w) => { w.gain(a, 'echoes'); w.gain(a, 'echoes'); w.gain(a, 'echoes') })
    expect([left(), t.stat(a, 'attack') - before]).toEqual([2, 5])
    t.edit((w) => {
      w.spend(a, 'echoes')
      expect(w.stat(a, 'attack').total).toBe(before)
    })
    expect(left()).toBe(1)
    t.do({ type: 'rest', creatures: [a] })
    expect(left()).toBe(0)
  })
  it('a handler can call the whole command off', () => {
    t.edit((w) => w.gain(a, 'echoes'))
    const b = t.monster('creature.brute')
    t.fight({ [a]: [2, 2], [b]: [3, 2] }).turnOf(a)
    expect(t.refused({ type: 'use', actor: a, action: 'action.toll' })).toBe('not now')
    expect(left()).toBe(1)
  })
})
describe('typos in names that content makes up', () => {
  const issues = (feature: object) => checkContent([CORE, pack('test', definitions, handlers), pack('typo', [{ id: 'feature.typo', name: 'Typo', kind: 'feat', resources: { echoes: { max: 1, per: 'rest' } }, state: { kills: 0 }, ...feature }])]).issues.map(formatIssue).join()
  it.each([
    [{ modifiers: [{ stat: 'attack', value: 'uses.ehcoes' }] }, /no resource "ehcoes", did you mean "echoes"/],
    [{ modifiers: [{ stat: 'attack', value: 'state.kils' }] }, /"kils", did you mean "kills"/],
    [{ modifiers: [{ stat: 'attack', value: 1, when: { tag: 'criticl' } }] }, /no tag "criticl", did you mean "critical"/],
    [{ text: 'Say in one or two short sentences what it does.' }, /placeholder/],
  ])('%j', (feature, message) => expect(issues(feature)).toMatch(message))
})
