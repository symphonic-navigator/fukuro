import { hero, loadRules } from '@fukuro/rules-data/node'
import { prepare, SceneSchema } from '@fukuro/crpg'
import { look } from '@fukuro/rules'
import { expect, it } from 'vitest'
import { actionFacts, howOf } from '../src/gui/action-facts.ts'

const content = loadRules()
const { state, ids } = prepare(SceneSchema.parse({ name: 'T', size: [9, 9], creatures: [{ key: 'a', hero: hero('wizard', 5), at: [1, 1] }] }), content, { seed: 1 })
const facts = (id: string, casterLevel: number) => look(state, content, (w) => Object.fromEntries(actionFacts(w, content.action(id), ids['a']!, casterLevel)))

it('Web says how large it is, how long it lasts, and that spell resistance does not help', () => {
  // 10 minutes per level, a 20-foot spread, spell resistance: no.
  expect(facts('action.web', 3)).toEqual({ Kind: 'Area', 'To hit': 'No roll, they save', Area: 'Everybody within 20 feet', Lasts: '30 minutes', 'Spell resistance': 'Does not help against it' })
  expect(facts('action.web', 6)['Lasts']).toBe('1 hour')
})
it('Fireball says its damage at this caster level', () => {
  expect(facts('action.fireball', 5)).toMatchObject({ Damage: '5 to 30, 17 on average', Area: 'Everybody within 20 feet', 'Spell resistance': 'Helps against it' })
  expect(facts('action.fireball', 12)['Damage']).toBe('10 to 60, 35 on average')
})
it('says how a spell gets to somebody, and whether one has to roll for it', () => {
  const how = (id: string) => { const { kind, roll } = howOf(content.action(`action.${id}`)); return [kind, roll] }
  expect(how('scorching-ray')).toEqual(['Ranged touch', 'Roll to hit'])
  expect(how('magic-missile')).toEqual(['At range', 'Never misses'])
  expect(how('burning-hands')).toEqual(['Cone', 'Reflex for half'])
  expect(how('mage-armor')).toEqual(['Touch', 'No roll'])
  expect(how('shield')).toEqual(['Yourself', 'No roll'])
  // Handlers and ground cannot be read from here: the content says it.
  expect(how('sleep')).toEqual(['Area', 'Will negates'])
  expect(how('spiritual-weapon')).toEqual(['At range', 'Roll to hit'])
  expect(facts('action.ray-of-frost', 1)).toMatchObject({ Kind: 'Ranged touch', 'To hit': 'Roll against touch armor class' })
})
it('no action of ours keeps quiet about its roll', () => {
  expect(content.ofKind('action').filter((it) => howOf(it).roll === null).map((it) => it.id)).toEqual([])
})
