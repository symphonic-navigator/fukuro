import { expect, test } from 'vitest'
import { DUCKED, mixOf } from '../src/game/music.ts'

const music = { calm: 'tavern', fight: 'brawl', around: 'hearth' }
const calm = { music, fighting: false, talking: false, volume: 0.5 }

test('a scene has its music, a fight another one', () => {
  expect(mixOf(calm)['tavern']).toBe(0.5)
  const fight = mixOf({ ...calm, fighting: true })
  expect(fight['brawl']).toBe(0.5)
  expect(fight).not.toHaveProperty('tavern')
  expect(fight).toHaveProperty('hearth')
})
test('music steps back while people talk', () => {
  expect(mixOf({ ...calm, talking: true })['tavern']).toBeCloseTo(0.5 * DUCKED)
  expect(mixOf({ ...calm, talking: true })['hearth']!).toBeGreaterThan(0.5 * DUCKED)
})
test('without music for fights the calm one goes on, and silence is silence', () => {
  expect(mixOf({ ...calm, music: { calm: 'tavern' }, fighting: true })).toEqual({ tavern: 0.5 })
  expect(mixOf({ ...calm, volume: 0 })).toEqual({})
  expect(mixOf({ ...calm, music: undefined })).toEqual({})
})
