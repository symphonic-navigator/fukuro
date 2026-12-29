// The lines of the combat log: what a roll is made of, and what the moment gave.
import type { CountedPart, GameEvent, GameState } from '@fukuro/rules'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { describe as say } from '../src/log.ts'

const content = loadRules()
const state = { creatures: { mira: { name: 'Mira', side: 'heroes' }, brute: { name: 'Brute', side: 'monsters' } }, items: {}, encounter: null } as unknown as GameState
const part = (label: string, value: number, more: Partial<CountedPart> = {}): CountedPart => ({ label, value, type: 'untyped', source: 'x', counts: true, ...more })
const attack = (more: object = {}) => ({ seq: 1, type: 'attack', attacker: 'mira', target: 'brute', label: 'Sword', natural: 12, bonus: 7, total: 19, ac: 16, touch: false, outcome: 'hit', opportunity: false, confirm: null,
  parts: [part('Base attack', 5), part('flanking', 2, { source: 'situation/flanking' })], acParts: [part('Base', 10), part('Armor', 2, { type: 'armor' }), part('cover', 4, { source: 'situation/cover' })], ...more }) as unknown as GameEvent

test('an attack has its die, its goal, and what the moment gave', () => {
  const line = say(attack(), state, content)!
  expect(line).toMatchObject({ short: 'Mira hits Brute: Sword', roll: { natural: 12, total: 19, goal: 16, against: 'AC', good: true }, because: ['flanking +2', 'cover: AC +4'] })
  expect(line.text).toBe('Mira hits Brute (Sword: 12 +7 = 19 vs AC 16)')
  expect(line.details).toMatchObject([{ title: 'Attack +7', die: 12, total: 19 }, { title: 'AC 16', total: 16 }])
  // The die and the parts that count come to the total.
  const [first] = line.details
  expect(first!.die! + first!.parts.reduce((sum, p) => sum + (p.counts ? p.value : 0), 0)).toBe(first!.total)
})
test('what does not count gave nothing', () => {
  expect(say(attack({ parts: [part('flanking', 2, { source: 'situation/flanking', counts: false })], acParts: [] }), state, content)).not.toHaveProperty('because')
})
test('the roll that confirms a critical hit stands by itself', () => {
  const with_ = (outcome: string) => say(attack({ outcome, natural: 20, total: 27, confirm: { natural: 9, total: 16 } }), state, content)!.details.at(-1)
  expect(with_('critical')).toMatchObject({ title: 'Confirmed: a critical hit', die: 9, total: 16 })
  expect(with_('hit')).toMatchObject({ title: 'Not confirmed: no critical hit' })
})
test('a miss is no good roll, and an automatic save has none', () => {
  expect(say(attack({ outcome: 'miss', natural: 2, total: 9 }), state, content)!.roll!.good).toBe(false)
  expect(say({ seq: 2, type: 'save', saver: 'mira', save: 'will', natural: 0, bonus: 3, total: 3, dc: 15, against: 'Fear', success: true, parts: [] } as unknown as GameEvent, state, content)).not.toHaveProperty('roll')
})
test('a round is a heading', () => {
  expect(say({ seq: 3, type: 'round', round: 2, surprise: false } as unknown as GameEvent, state, content)).toMatchObject({ kind: 'round', text: 'Round 2' })
})
