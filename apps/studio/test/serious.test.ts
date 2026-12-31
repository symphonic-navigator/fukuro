// What is serious stands over the head and is called out in red, but only on our own side.
import { begin, prepare, SceneSchema } from '@fukuro/crpg'
import { change, look } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, it } from 'vitest'
import { cuesFor } from '../src/game/cues.ts'
import { actorOf } from '../src/game/looks.ts'

const content = loadRules()
const scene = SceneSchema.parse({ name: 'Yard', size: [12, 12], creatures: [{ key: 'mira', hero: hero('cleric', 1), at: [2, 2] }, { key: 'rat', monster: 'creature.dire-rat', at: [8, 8] }] })
const prepared = prepare(scene, content, { seed: 4 })
const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
if (!begun.ok) throw new Error(begun.reason)
const [{ state }, { ids }] = [begun, prepared]
const hit = (key: string, ...features: string[]) => change(state, content, (w) => { for (const it of features) w.applyFeature(ids[key]!, it, { source: ids[key]! }) })
const over = (key: string, ...features: string[]) => look(hit(key, ...features).state, content, (w) => actorOf(w, ids[key]!, { x: 1, y: 1 }).states)
const called = (key: string, feature: string) => { const { state: after, events } = hit(key, feature); return cuesFor(events, after, content).flat().flatMap((c) => (c.type === 'text' ? [[c.text, c.tone]] : [])) }

it('stands over the head as long as it lasts, and nothing mild does', () => {
  expect(over('mira', 'feature.prone', 'feature.burning')).toEqual(['Prone', 'Burning'])
  expect(over('mira', 'feature.shaken')).toBeUndefined()
  expect(over('rat', 'feature.held')).toEqual(['Held'])
})
it('says only that somebody is dying, not also that they lie there', () => {
  expect(over('mira', 'feature.prone', 'feature.dying')).toEqual(['Dying'])
})
it('is a warning on us, and plain news on an enemy', () => {
  expect(called('mira', 'feature.prone')).toEqual([['Prone', 'grave']])
  expect(called('rat', 'feature.prone')).toEqual([['prone', 'info']])
  expect(called('mira', 'feature.shaken')).toEqual([['shaken', 'info']])
})
