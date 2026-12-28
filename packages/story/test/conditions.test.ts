import { describe, expect, it } from 'vitest'
import { CONDITIONS, ConditionSchema, say } from '../src/index.ts'
import { parse } from 'yaml'
import { Bench } from './helper.ts'

const YAML = `
{ id: state.rapport, summary: How much the guard likes a character., owner: character, kind: number, range: [-5, 5], name: Rapport }
---
{ id: state.friends, summary: He would do the character a favor., owner: character, when: { state: state.rapport, of: owner, at-least: 2 } }
---
{ id: state.curse, summary: A curse nobody knows of., owner: world, secret: true, hint: Something feels wrong. }
---
{ id: state.knows, summary: Who knows the secret., owner: world, kind: set, values: [hero, friend] }
---
{ id: state.lit, summary: When the fuse was lit., owner: world, kind: time }
---
{ id: group.keys, summary: Keys., name: Keys }
---
{ id: item.brass, summary: A brass key., name: Brass key, groups: [group.keys] }
---
{ id: item.iron, summary: An iron key., name: Iron key, groups: [group.keys] }
---
{ id: character.guard, summary: The guard., name: Guard }
---
{ id: place.crypt, summary: The crypt., name: Crypt }
---
{ id: place.tower, summary: The tower., name: Tower }
`
const bench = (input = {}) => new Bench(YAML, input)

describe('conditions', () => {
  it('every documented example can be read', () => {
    for (const [name, { example }] of Object.entries(CONDITIONS)) expect(ConditionSchema.safeParse(parse(example)).success, name).toBe(true)
  })
  it('compares states of a character, and of everyone', () => {
    const b = bench().does({ change: 'state.rapport', of: 'speaker', by: 3 })
    expect(b.test({ state: 'state.rapport', of: 'speaker', 'at-least': 3 })).toBe(true)
    expect(b.test({ state: 'state.rapport', of: 'speaker', 'at-most': 2 })).toBe(false)
    expect(b.test({ state: 'state.rapport', of: 'anyone', 'at-least': 3 })).toBe(true)
    expect(b.test({ state: 'state.rapport', of: 'everyone', 'at-least': 3 })).toBe(false)
  })
  it('works derived states out anew each time', () => {
    const b = bench()
    expect(b.test({ state: 'state.friends', of: 'speaker' })).toBe(false)
    b.does({ change: 'state.rapport', of: 'speaker', by: 2 })
    expect(b.test({ state: 'state.friends', of: 'speaker' })).toBe(true)
    expect(b.test({ state: 'state.friends', of: 'friend' })).toBe(false)
  })
  it('asks the game for facts', () => {
    const b = bench({ facts: { hero: { level: 4, traits: ['kind'] } } })
    expect(b.test({ fact: 'level', of: 'main', 'at-least': 4 })).toBe(true)
    expect(b.test({ fact: 'traits', of: 'main', includes: 'kind' })).toBe(true)
    expect(b.test({ fact: 'level', of: 'friend', 'at-least': 1 })).toBe(false)
  })
  it.each(['carried', 'stored', 'equipped'] as const)('"held" sees what is %s', (where) => {
    expect(bench({ bags: { [where]: { 'item.brass': 1 } } }).test({ held: 'item.brass' })).toBe(true)
  })
  it('counts the items of a group', () => {
    const b = bench({ bags: { carried: { 'item.brass': 1 }, equipped: { 'item.iron': 1 } } })
    expect(b.test({ held: 'group.keys', 'at-least': 2 })).toBe(true)
    expect(b.test({ held: 'item.brass', 'at-least': 2 })).toBe(false)
  })
  it('"obtained" remembers the most ever held, and dropping and picking up counts once', () => {
    const b = bench()
    b.draft.log('gained', { item: 'item.brass', count: 1, have: 1 })
    b.draft.log('lost', { item: 'item.brass', count: 1, have: 0 })
    b.draft.log('gained', { item: 'item.brass', count: 1, have: 1 })
    b.draft.log('lost', { item: 'item.brass', count: 1, have: 0 })
    expect(b.test({ held: 'item.brass' })).toBe(false)
    expect(b.test({ obtained: 'item.brass' })).toBe(true)
    expect(b.test({ obtained: 'item.brass', 'at-least': 2 })).toBe(false)
  })
  it('"obtained" also knows what somebody began with, once it is gone', () => {
    const b = bench()
    b.draft.log('lost', { item: 'item.brass', count: 1, have: 0 })
    expect(b.test({ obtained: 'item.brass' })).toBe(true)
  })
  it('tells chosen, refused and never offered apart; shown locked is not offered', () => {
    const b = bench()
    const was = (option: string) => (['chosen', 'refused', 'never-offered'] as const).filter((w) => b.test({ option, was: w }))
    b.draft.log('said', { dialogue: 'dialogue.d', node: 'n', open: ['a~aaaaaa', 'b~bbbbbb'], locked: ['c~cccccc'], lines: [] })
    b.draft.log('chosen', { option: 'a~aaaaaa', dialogue: 'dialogue.d', who: 'hero' })
    expect(was('renamed~aaaaaa')).toEqual(['chosen'])
    expect(was('b~bbbbbb')).toEqual(['refused'])
    expect(was('c~cccccc')).toEqual(['never-offered'])
    expect(was('d~dddddd')).toEqual(['never-offered'])
  })
  it('knows what came first', () => {
    const first = { happened: 'entered', with: { place: 'place.crypt' }, before: { happened: 'entered', with: { place: 'place.tower' } } }
    const b = bench()
    expect(b.test(first)).toBe(false)
    b.draft.log('entered', { place: 'place.crypt' })
    expect(b.test(first)).toBe(true)
    b.draft.log('entered', { place: 'place.tower' })
    expect(b.test(first)).toBe(true)
    expect(b.test({ happened: 'entered', with: { place: 'place.tower' }, before: { happened: 'entered', with: { place: 'place.crypt' } } })).toBe(false)
  })
  it('measures time since an event and since a state', () => {
    const b = bench({ clock: 1000 })
    expect(b.test({ since: 'state.lit', 'at-least': { seconds: 0 } })).toBe(false)
    b.does({ set: 'state.lit', to: 'now' }, { do: 'advance-clock', with: { hours: 8 } })
    expect(b.test({ since: 'state.lit', 'at-least': { hours: 8 } })).toBe(true)
    expect(b.test({ since: 'state.lit', 'at-least': { hours: 9 } })).toBe(false)
  })
  it('combines: all, any, none, count', () => {
    const b = bench({ bags: { carried: { 'item.brass': 1 } } })
    const [yes, no] = [{ held: 'item.brass' }, { held: 'item.iron' }]
    expect(b.test({ all: [yes, no] })).toBe(false)
    expect(b.test({ any: [yes, no] })).toBe(true)
    expect(b.test({ none: [no] })).toBe(true)
    expect(b.test({ count: [yes, no, yes], 'at-least': 2 })).toBe(true)
    expect(b.test({ count: [yes, no], 'at-least': 2 })).toBe(false)
  })
  it('"here" needs somebody alive and awake', () => {
    const b = bench({ here: ['character.guard'] })
    expect(b.test({ here: 'character.guard' })).toBe(true)
    b.does({ fate: 'character.guard', becomes: 'unconscious' })
    expect(b.test({ here: 'character.guard' })).toBe(false)
    expect(b.test({ fate: 'character.guard', is: ['dead', 'unconscious'] })).toBe(true)
  })
})

describe('explanations', () => {
  it('show every part with its values, and players read only what is missing', () => {
    const b = bench({ bags: { carried: { 'item.brass': 1 } } })
    const why = b.asks({ all: [{ held: 'item.brass' }, { state: 'state.rapport', of: 'speaker', 'at-least': 2 }] })
    expect(why).toMatchObject({ met: false, code: 'all', parts: [{ met: true, code: 'held' }, { met: false, code: 'state', values: { value: 0, 'at-least': 2 } }] })
    expect(say(why, b.content)).toBe('Rapport: needs at least 2, is 0')
    expect(say(why, b.content, 'author')).toContain('✓ needs item.brass')
  })
  it('hide secrets from players, not from authors', () => {
    const b = bench()
    const why = b.asks({ state: 'state.curse' })
    expect(say(why, b.content)).toBe('Something feels wrong.')
    expect(say(why, b.content, 'author')).toContain('state.curse')
  })
})
