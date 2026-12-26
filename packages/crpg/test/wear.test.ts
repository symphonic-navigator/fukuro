import { change, equip, giveItem } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { differences, measures, prepare, SceneSchema, tryOn, without } from '../src/index.ts'

const content = loadRules()
/** A wizard with 14 Dexterity and nothing on, so that every number comes from the thing itself. */
function bare(kind = 'wizard') {
  const spec = { ...hero(kind, 1), equipment: [] }
  const scene = SceneSchema.parse({ name: 'T', size: [8, 8], creatures: [{ key: 'a', hero: { ...spec, scores: { ...spec.scores, dex: 14 } }, at: [1, 1] }] })
  const { state, ids } = prepare(scene, content, { seed: 1 })
  return { state, id: ids['a']! }
}
const changesOf = (item: string, more: object = {}, kind?: string) => {
  const { state, id } = bare(kind)
  const after = tryOn(state, content, id, { spec: { item, ...more } })!
  return Object.fromEntries(differences(measures(state, content, id), measures(after.state, content, id)).map((d) => [d.key, { by: d.value - d.was.value, better: d.better }]))
}

test('full plate: +9, but only one point of Dexterity counts, it slows, and arcane spells fail', () => {
  const by = changesOf('item.full-plate')
  const dex = (() => { const { state, id } = bare(); return Math.floor((measures(state, content, id).find((m) => m.key === 'score.dex')!.value - 10) / 2) })()
  expect(by['ac']).toEqual({ by: 9 - (dex - 1), better: true })
  expect(by['touch']).toEqual({ by: -(dex - 1), better: false })
  expect(by['flat']!.by).toBe(9)
  expect(by['speed']!.better).toBe(false)
  expect(by['spell-failure']).toEqual({ by: 35, better: false })
})
test('nobody without arcane spells hears about their failure', () => {
  expect(changesOf('item.full-plate', {}, 'fighter')['spell-failure']).toBeUndefined()
})
test('a ring of protection also helps against touches, a cloak of resistance helps every save', () => {
  const ring = changesOf('item.ring-of-protection')
  expect(['ac', 'touch', 'flat'].map((k) => ring[k]?.by)).toEqual([1, 1, 1])
  const cloak = changesOf('item.cloak-of-resistance')
  expect(['save.fort', 'save.ref', 'save.will'].map((k) => cloak[k]?.by)).toEqual([1, 1, 1])
})
test('trying on changes nothing, and what cannot be worn is null', () => {
  const { state, id } = bare()
  const before = JSON.stringify(state)
  expect(tryOn(state, content, id, { spec: { item: 'item.longsword' } })?.slot).toBe('main-hand')
  expect(tryOn(state, content, id, { spec: { item: 'item.potion-of-cure-light-wounds' } })).toBeNull()
  expect(tryOn(state, content, id, { spec: { item: 'item.longsword' } }, 'head')).toBeNull()
  expect(tryOn(state, content, id, { item: 'nobody-has-this' })).toBeNull()
  expect(JSON.stringify(state)).toBe(before)
})
test('the second ring goes to the free hand, the second weapon replaces the first', () => {
  const { state, id } = bare()
  const { state: dressed, result } = change(state, content, (w) => {
    const ring = giveItem(w, id, { item: 'item.ring-of-protection' }), sword = giveItem(w, id, { item: 'item.longsword' })
    equip(w, id, ring, 'ring-1')
    equip(w, id, sword, 'main-hand')
    return ring
  })
  expect(tryOn(dressed, content, id, { spec: { item: 'item.ring-of-protection' } })?.slot).toBe('ring-2')
  expect(tryOn(dressed, content, id, { spec: { item: 'item.dagger' } })?.slot).toBe('main-hand')
  const ac = (s: typeof state) => measures(s, content, id).find((m) => m.key === 'ac')!.value
  expect(ac(dressed) - ac(without(dressed, content, result))).toBe(1)
})
