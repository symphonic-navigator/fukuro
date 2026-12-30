// The tags of the book of skills: where something comes from, what it is good for, and what several of them leave.
import type { Ability } from '@fukuro/crpg'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { hasTags, pillsOf, tagsOf } from '../src/game/skill-tags.ts'

const content = loadRules()
const ability = (part: Partial<Ability>): Ability => ({ key: 'k', shortcut: { kind: 'order', order: 'x' } as never, group: 'ability', name: 'X', text: '', cost: 'standard', left: null, problem: null, nobody: null, on: null, range: 0, action: null, weapon: null, item: null, spell: null, ...part })

test('tags say where it comes from, what it is, and what the content says it is good for', () => {
  expect(tagsOf(ability({ action: 'action.fireball', spell: { book: 'wizard', level: 3, dc: 16, failure: 0 } }), content)).toEqual(['Spells', ...content.action('action.fireball').shelf!])
  expect(tagsOf(ability({ action: 'action.power-attack', group: 'stance', origin: 'feat' }), content)).toEqual(['Feats', 'Switch on and off', 'Damage', 'Melee'])
  expect(tagsOf(ability({ group: 'maneuver' }), content)).toEqual(['Everybody', 'Maneuver'])
  expect(tagsOf(ability({ group: 'device', action: 'action.fireball' }), content).slice(0, 2)).toEqual(['Items', 'Scroll or wand'])
})
test('several tags mean all of them, and each says how many it would leave', () => {
  const all = [{ tags: ['Spells', 'Fire'], because: null }, { tags: ['Spells', 'Cold'], because: 'no slot left' }, { tags: ['Class', 'Fire'], because: null }]
  expect(all.filter((it) => hasTags(it, ['Spells', 'Fire']))).toHaveLength(1)
  expect(pillsOf(all, []).map(({ tag, left }) => [tag, left])).toEqual([['Spells', 2], ['Class', 1], ['Possible now', 2], ['Fire', 2], ['Cold', 1]])
  expect(pillsOf(all, ['Fire']).find((it) => it.tag === 'Cold')).toEqual({ tag: 'Cold', on: false, left: 0 })
})
test('a tag that all of them have is no choice, but one that is on can always be taken off', () => {
  const all = [{ tags: ['Class', 'Fire'], because: null }, { tags: ['Class'], because: null }]
  expect(pillsOf(all, []).map((it) => it.tag)).toEqual(['Fire'])
  expect(pillsOf(all, ['Healing'])).toContainEqual({ tag: 'Healing', on: true, left: 0 })
})
