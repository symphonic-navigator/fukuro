// What a player has set stays as it was meant, also when something is added later. And the turns of others may go faster than one's own.
import { begin, prepare, SceneSchema } from '@fukuro/crpg'
import { currentActor } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { DEFAULTS, marchOf, paceOf, settingsFrom } from '../src/settings.ts'

const content = loadRules()

test('whoever once turned voices and dice down with one line finds both as quiet as before', () => {
  expect(settingsFrom({})).toEqual(DEFAULTS)
  expect(settingsFrom({ volume: 0.2 })).toMatchObject({ volume: 0.2, dice: 0.2, music: DEFAULTS.music })
  expect(settingsFrom({ volume: 0.2, dice: 1 })).toMatchObject({ volume: 0.2, dice: 1 })
})
test('only turns that nobody steers by hand go faster', () => {
  const scene = SceneSchema.parse({ name: 'T', size: [12, 12], creatures: [{ key: 'fighter', hero: hero('fighter', 1), at: [2, 2] }, { key: 'wolf', monster: 'creature.wolf', at: [8, 8] }] })
  const begun = begin(scene, prepare(scene, content, { seed: 3 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const { state } = begun
  const settings = { speed: 2, others: 1.5 }
  expect(paceOf(settings, undefined, content)).toBe(2)
  const seen = new Set<string>()
  for (let turn = 0; turn < 2; turn++) {
    const now = { ...state, encounter: { ...state.encounter!, current: turn } }
    const { side } = now.creatures[currentActor(now.encounter)!]!
    seen.add(side)
    expect(paceOf(settings, now, content)).toBe(side === 'heroes' ? 2 : 3)
    expect(paceOf({ speed: 2, others: 1 }, now, content)).toBe(2)
  }
  expect(seen.size).toBe(2)
})
test('whom the camera follows was yes or no once', () => {
  expect(settingsFrom({ follow: true }).follow).toBe(DEFAULTS.follow)
  expect(settingsFrom({ follow: false }).follow).toBe('never')
  expect(settingsFrom({ follow: 'mine' }).follow).toBe('mine')
})
test('in a fight everybody walks as fast as on the road, until the player wants it otherwise', () => {
  // The usual pace is two squares in a second.
  expect(marchOf(settingsFrom({ haste: 2 }))).toBeCloseTo(4)
  expect(marchOf(settingsFrom({ haste: 3 }))).toBeCloseTo(6)
  expect(marchOf(settingsFrom({ haste: 3, battleHaste: 1 }))).toBeCloseTo(2)
  expect(marchOf(settingsFrom({ haste: 1, battleHaste: 2.5 }))).toBeCloseTo(5)
})
