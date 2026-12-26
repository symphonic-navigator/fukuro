import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { EFFECTS, EffectSchema } from '../src/index.ts'
import { Bench } from './helper.ts'

const YAML = `
{ id: state.rapport, summary: Rapport., owner: character, kind: number, range: [-5, 5] }
---
{ id: state.act, summary: The act., owner: world, kind: stage, values: [one, two] }
---
{ id: state.knows, summary: Who knows., owner: world, kind: set, values: [hero, friend] }
---
{ id: state.friends, summary: Derived., owner: character, when: { state: state.rapport, of: owner, at-least: 2 } }
---
{ id: group.guards, summary: Guards., name: Guards }
---
{ id: group.keys, summary: Keys., name: Keys }
---
{ id: item.brass, summary: A brass key., name: Brass key, groups: [group.keys] }
---
{ id: item.iron, summary: An iron key., name: Iron key, groups: [group.keys] }
---
{ id: character.ann, summary: A guard., name: Ann, groups: [group.guards] }
---
{ id: character.bob, summary: A guard who cannot be killed., name: Bob, groups: [group.guards], killable: false }
`
const bench = (input = {}) => new Bench(YAML, input)

describe('effects', () => {
  it('every documented example can be read', () => {
    for (const [name, { example }] of Object.entries(EFFECTS)) expect(EffectSchema.safeParse(parse(example)).success, name).toBe(true)
  })
  it('numbers stay in their range', () => {
    const b = bench().does({ change: 'state.rapport', of: 'speaker', by: 99 })
    expect(b.draft.story.values).toEqual({ hero: { 'state.rapport': 5 } })
  })
  it('a value back at its start leaves no trace', () => {
    const b = bench().does({ change: 'state.rapport', of: 'speaker', by: 1 }, { change: 'state.rapport', of: 'speaker', by: -1 })
    expect(b.draft.story.values).toEqual({})
  })
  it('sets hold everything once', () => {
    const b = bench().does({ add: 'state.knows', value: 'hero' }, { add: 'state.knows', value: 'hero' }, { add: 'state.knows', value: 'friend' }, { remove: 'state.knows', value: 'hero' })
    expect(b.draft.story.values['world']).toEqual({ 'state.knows': ['friend'] })
  })
  it('refuses a stage that does not exist, and writing a derived state, and says so', () => {
    const b = bench().does({ set: 'state.act', to: 'three' }, { set: 'state.friends', of: 'speaker', to: true })
    expect(b.draft.story.values).toEqual({})
    expect(b.draft.problems.map((p) => p.code)).toEqual(['no-such-value', 'derived-written'])
  })
  it('takes carried things first, then stored, then worn', () => {
    const b = bench({ bags: { carried: { 'item.brass': 1 }, stored: { 'item.brass': 1 }, equipped: { 'item.brass': 1 } } }).does({ take: 'item.brass', count: 2 })
    expect(b.draft.world.bags).toEqual({ carried: {}, stored: {}, equipped: { 'item.brass': 1 } })
  })
  it('takes from a whole group, and reports when there is too little', () => {
    const b = bench({ bags: { carried: { 'item.brass': 1, 'item.iron': 1 } } }).does({ take: 'group.keys', count: 3 })
    expect(b.draft.world.bags.carried).toEqual({})
    expect(b.draft.problems).toMatchObject([{ code: 'too-little' }])
  })
  it('whoever cannot be killed falls unconscious, and the world is told the same', () => {
    const b = bench({ here: ['character.ann', 'character.bob'] }).does({ fate: 'character.ann', becomes: 'dead' }, { fate: 'character.bob', becomes: 'dead' })
    expect(b.draft.story.fates).toMatchObject({ 'character.ann': { is: 'dead' }, 'character.bob': { is: 'unconscious' } })
    expect(b.draft.world.fates).toEqual({ 'character.ann': 'dead', 'character.bob': 'unconscious' })
  })
  it('turns a whole group hostile and calms it again; fate stays apart from that', () => {
    const b = bench().does({ hostile: 'group.guards' }, { fate: 'character.ann', becomes: 'unconscious' })
    expect(b.test({ hostile: 'character.ann' }) && b.test({ fate: 'character.ann', is: 'unconscious' })).toBe(true)
    expect(b.draft.world.hostile).toEqual(['character.ann', 'character.bob'])
    b.does({ calm: 'group.guards' })
    expect(b.draft.story.hostile).toEqual([])
    expect(b.draft.world.hostile).toEqual([])
  })
  it('puts actions into a queue instead of running them', () => {
    const b = bench().does({ start: 'fight', with: { against: 'group.guards' } })
    expect(b.draft.story.staged).toEqual([{ id: 1, start: 'fight', with: { against: 'group.guards' } }])
  })
  it('never changes the game it started from', () => {
    const b = bench()
    const before = JSON.stringify(b.draft.base)
    b.does({ change: 'state.rapport', of: 'speaker', by: 1 }, { give: 'item.brass', count: 1 }, { hostile: 'group.guards' })
    expect(JSON.stringify(b.draft.base)).toBe(before)
  })
})
