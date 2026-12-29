import { hero, loadRules } from '@fukuro/rules-data/node'
import { prepare, SceneSchema } from '@fukuro/crpg'
import { look } from '@fukuro/rules'
import { expect, it } from 'vitest'
import { actionFacts } from '../src/gui/action-facts.ts'

const content = loadRules()
const { state, ids } = prepare(SceneSchema.parse({ name: 'T', size: [9, 9], creatures: [{ key: 'a', hero: hero('wizard', 5), at: [1, 1] }] }), content, { seed: 1 })
const facts = (id: string, casterLevel: number) => look(state, content, (w) => Object.fromEntries(actionFacts(w, content.action(id), ids['a']!, casterLevel)))

it('Web says how large it is, how long it lasts, and that spell resistance does not help', () => {
  // 10 minutes per level, a 20-foot spread, spell resistance: no.
  expect(facts('action.web', 3)).toEqual({ Area: 'Everybody within 20 feet', Lasts: '30 minutes', 'Spell resistance': 'Does not help against it' })
  expect(facts('action.web', 6)['Lasts']).toBe('1 hour')
})
it('Fireball says its damage at this caster level', () => {
  expect(facts('action.fireball', 5)).toMatchObject({ Damage: '5 to 30, 17 on average', Area: 'Everybody within 20 feet', 'Spell resistance': 'Helps against it' })
  expect(facts('action.fireball', 12)['Damage']).toBe('10 to 60, 35 on average')
})
