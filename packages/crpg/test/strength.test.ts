import { rulesContent } from '@fukuro/rules-data'
import { loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { strengthOf } from '../src/index.ts'

const content = loadRules()
const of = (...names: string[]) => names.map((name) => strengthOf(`action.${name}`, content))

test('what does the same in several strengths is counted from the weakest, by the level of the spell', () => {
  expect(of('cure-light-wounds', 'cure-moderate-wounds', 'cure-serious-wounds')).toEqual([1, 2, 3])
  expect(of('inflict-light-wounds', 'inflict-moderate-wounds', 'inflict-serious-wounds')).toEqual([1, 2, 3])
  expect(of('summon-monster-1', 'summon-monster-2', 'summon-monster-3')).toEqual([1, 2, 3])
})
test('no name in common is needed where the effect is the same', () => {
  expect(of('sleep', 'deep-slumber')).toEqual([1, 2])
  expect(of('vanish-from-sight', 'invisibility')).toEqual([1, 2])
})
test('what only looks alike, or has the same level, has no strength', () => {
  expect(of('lesser-restoration', 'doom', 'fireball', 'hold-person', 'hold-animal')).toEqual([null, null, null, null, null])
  expect(of('protection-from-evil', 'protection-from-good', 'magic-circle-against-evil')).toEqual([null, null, null])
})
test('what a game brings and is no spell goes by its dice', () => {
  const brew = (id: string, name: string, dice: string) => ({ source: `${id}.yaml`, data: { id: `action.${id}`, name, target: { kind: 'self' }, heal: { dice }, glyph: 'mug' } })
  const game = rulesContent([...loadDefinitions(), brew('strong', 'Strong Brew', '3d6'), brew('weak', 'Weak Brew', '1d4+1')])
  expect([strengthOf('action.weak', game), strengthOf('action.strong', game)]).toEqual([1, 2])
})
test('two skills never look the same: they have a sign of their own, or a number that tells them apart', () => {
  const seen = new Map<string, string[]>()
  for (const { data } of loadDefinitions()) {
    const { id, like, glyph } = data as { id: string; like?: string; glyph?: string }
    // What is made from another skill is that skill once more. Without a sign it belongs to a creature or a trap.
    if (!id.startsWith('action.') || like || !glyph) continue
    const sign = `${glyph} ${strengthOf(id, content) ?? ''}`
    seen.set(sign, [...(seen.get(sign) ?? []), id])
  }
  // Every way to tear oneself loose is a lock. They come and go with what holds somebody.
  const locks = seen.get('lock ')
  seen.delete('lock ')
  expect([...seen].filter(([, ids]) => ids.length > 1)).toEqual([])
  expect(locks).toEqual(['action.break-free', 'action.crush', 'action.pry-loose', 'action.pull-free', 'action.tear-loose'])
})
