import { WeatherSchema } from '@fukuro/crpg'
import type { Strike } from '@fukuro/render'
import { expect, test } from 'vitest'
import { bedsOf, Sky, type Around, type Heard, type LightningLook } from '../src/game/weather.ts'

const rain = WeatherSchema.parse({ around: 'rain', loud: 0.8, storm: { every: [10, 20], thunder: { near: 'crack', middle: 'boom', far: 'rumble' } } })
const outside: Around = { weather: [rain], roofs: [{ at: [5, 5], size: [4, 4] }], place: { x: 20, y: 20 }, talking: false, state: () => undefined }
const house = { ...outside, place: { x: 5, y: 5 } }
function sky(look: LightningLook = 'full') {
  const [strikes, thunders]: [Strike[], ({ sound: string } & Required<Heard>)[]] = [[], []]
  const it = new Sky({ strike: (one) => strikes.push(one), ready: () => {}, thunder: (sound, heard) => thunders.push({ sound, ...heard }), look: () => look }, () => 0.5)
  return { it, strikes, thunders, run: (seconds: number) => { for (let i = 0; i < seconds * 20; i++) it.step(0.05) } }
}
test('rain is dull and quiet under a roof, or another recording takes over, and it steps back while people talk', () => {
  const { it } = sky()
  expect(it.follow('a', outside)).toEqual({ rain: { loud: 0.8 } })
  const within = it.follow('a', house)['rain']!
  expect(within.loud).toBeLessThan(0.8)
  expect(within.muffle).toBeLessThan(1000)
  expect(bedsOf({ ...rain, indoors: 'roof' }, true, false)).toEqual({ roof: { loud: 0.8 } })
  expect(it.follow('a', { ...outside, talking: true })['rain']!.loud).toBeLessThan(0.8)
  expect(it.follow('a', null)).toEqual({})
})
test('a landscape knows its own roofs', () => {
  const { it } = sky()
  expect(it.follow('a', { ...outside, land: { shelter: (x) => x === 20 } })['rain']!.muffle).toBeDefined()
})
test('light first, then thunder, which is dull inside', () => {
  const { it, strikes, thunders, run } = sky()
  it.follow('a', outside)
  run(8)
  expect([strikes.length, thunders.length]).toEqual([1, 0])
  run(4)
  expect([strikes.length, thunders.length]).toEqual([1, 1])
  it.follow('a', house)
  run(17)
  expect(strikes[1]).toMatchObject({ inside: true })
  expect(thunders[1]!.sound).toBe('boom')
  expect(thunders[1]!.loud).toBeLessThan(thunders[0]!.loud)
  expect(thunders[1]!.muffle).toBeLessThan(thunders[0]!.muffle)
})
test('the player can have it soft, or without any light. Thunder stays', () => {
  const [soft, off] = [sky('soft'), sky('off')]
  for (const { it, run } of [soft, off]) { it.follow('a', outside); run(12) }
  expect(soft.strikes[0]!.soft).toBe(true)
  expect(off.strikes).toEqual([])
  expect(off.thunders.length).toBe(1)
})
test('nobody hears the thunder of the place they have just left', () => {
  const { it, strikes, thunders, run } = sky()
  it.follow('a', outside)
  run(8)
  it.follow('b', { ...outside, weather: [] })
  run(10)
  expect([strikes.length, thunders.length]).toEqual([1, 0])
})
