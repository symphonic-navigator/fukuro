// All levels of a class before anybody has one of them.
import { describe, expect, it } from 'vitest'
import { checkContent, CORE, formatIssue, outlook, type OutlookStep } from '../src/index.ts'
import { contentOf, pack } from '../src/testing.ts'
import { definitions, handlers } from './fixtures.ts'

const more = [
  { id: 'class.sage', name: 'Sage', bab: 'half', table: { 1: ['feature.trained'], 2: ['feature.tough'] },
    choices: { trick: { at: [1, 1, 4], tag: 'trick', name: 'Neat trick', text: 'A neat one.' } },
    casting: { list: 'mage', ability: 'int', kind: 'prepared', arcane: true, slots: { 1: [3, 1], 3: [4, 2, 1] } },
    ahead: [
      { at: [6, 10], name: 'Tough +{n}', from: 2, text: 'Tougher.', of: 'feature.tough', plays: true },
      { at: [20], name: 'The Last Word', text: 'Nobody answers.' },
    ] },
  { id: 'class.warden', name: 'Warden', bab: 'full', table: {}, casting: { list: 'mage', ability: 'wis', kind: 'prepared', arcane: false, slots: { 4: [0, 0], 5: [0, 1] } } },
  { id: 'archetype.hermit', name: 'Hermit', of: 'class.sage', removes: ['feature.tough'], adds: { 2: ['feature.wall'] }, ahead: [{ at: [20], name: 'Silence', text: 'Not a word.', instead: ['The Last Word'] }] },
  { id: 'archetype.doubter', name: 'Doubter', of: 'class.sage', casting: null, extraPicks: { trick: 1 } },
]
const content = contentOf(pack('test', [...definitions, ...more], handlers))
const at = (steps: OutlookStep[], level: number) => steps.filter((s) => s.level === level).map((s) => s.name)

describe('looking ahead', () => {
  it('tells what every level brings, what is given and what is chosen', () => {
    const all = outlook(content, 'class.sage')
    expect(at(all, 1)).toEqual(['Weapon Training', 'Neat trick', 'Cantrips', 'Spells of level 1', 'Feat'])
    expect(all.find((s) => s.name === 'Neat trick')).toMatchObject({ is: 'choice', count: 2, text: 'A neat one.', plays: true })
    // The rulebook: a feat with every odd level, an ability score with every fourth.
    expect(all.filter((s) => s.is === 'feat').map((s) => s.level)).toEqual([1, 3, 5, 7, 9, 11, 13, 15, 17, 19])
    expect(all.filter((s) => s.is === 'raise').map((s) => s.level)).toEqual([4, 8, 12, 16, 20])
    expect([at(all, 6), at(all, 10)]).toEqual([['Tough +2'], ['Tough +3']])
    expect(all.find((s) => s.name === 'The Last Word')!.plays).toBe(false)
  })
  it('promises small magic only to those who get some', () => {
    // The rulebook: rangers and paladins cast from level 4 on, at first only with a high score, and have no cantrips or orisons.
    expect(outlook(content, 'class.warden').filter((s) => s.is === 'given').map((s) => [s.level, s.name])).toEqual([[4, 'Spells of level 1']])
  })
  it('shows what an archetype takes and what it brings', () => {
    const all = outlook(content, 'class.sage', ['archetype.hermit'])
    expect(all.filter((s) => s.out === 'Hermit').map((s) => s.name)).toEqual(['Tough', 'Tough +2', 'Tough +3', 'The Last Word'])
    expect(all.filter((s) => s.by === 'Hermit').map((s) => s.name)).toEqual(['Wall', 'Silence'])
    const doubter = outlook(content, 'class.sage', ['archetype.doubter'])
    expect(doubter.some((s) => s.name === 'Cantrips')).toBe(false)
    expect(doubter.find((s) => s.by === 'Doubter')).toMatchObject({ level: 1, choice: 'trick', count: 1 })
  })
  it('goes as far as the game does', () => {
    expect(Math.max(...outlook(content, 'class.sage', [], 6).map((s) => s.level))).toBe(6)
  })
  it('is checked', () => {
    const wrong = checkContent([CORE, pack('test', [...definitions, ...more, { id: 'archetype.odd', name: 'Odd', of: 'class.sage', ahead: [{ at: [3], name: 'A', text: 'B', instead: ['Nothing'], of: 'no-choice' }] }], handlers)]).issues.map(formatIssue).join('\n')
    expect(wrong).toContain('there is no choice "no-choice"')
    expect(wrong).toContain('Sage has nothing ahead called "Nothing"')
  })
})
