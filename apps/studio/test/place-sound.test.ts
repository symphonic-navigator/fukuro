import { SceneSchema } from '@fukuro/crpg'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { mixesOf, soundFolderProblems } from '../sounds-folder.ts'
import { echoOf, frontOf, mixOnTop, PlaceSound, readMix, together } from '../src/game/place-sound.ts'

const power = (line: Float32Array) => Math.sqrt(line.reduce((sum, it) => sum + it * it, 0) / line.length)

test('an echo dies away, and is the same each time', () => {
  const [left, right] = echoOf({ seconds: 2, bright: 5000 }, 48000)
  expect(left.length).toBe(96000)
  expect(echoOf({ seconds: 2, bright: 5000 }, 48000)[0]).toEqual(left)
  expect(left).not.toEqual(right)
  // Sixty decibels in all, so half of the time takes about thirty.
  const fallen = 20 * Math.log10(power(left.slice(2000, 6000)) / power(left.slice(50000, 54000)))
  expect(fallen).toBeGreaterThan(27)
  expect(fallen).toBeLessThan(40)
})
test('earth swallows what is high', () => {
  const edges = (line: Float32Array) => power(line.slice(1).map((it, i) => it - line[i]!)) / power(line)
  expect(edges(echoOf({ seconds: 1, bright: 1000 }, 48000)[0])).toBeLessThan(edges(echoOf({ seconds: 1, bright: 8000 }, 48000)[0]) / 2)
})
test('a sound is in front as long as it is strong', () => {
  const line = new Float32Array(48000 * 4)
  line.fill(0.8, 0, 48000)
  line.fill(0.05, 48000)
  expect(frontOf(line, 48000)).toBeCloseTo(1, 1)
})
test('a game says only what is different', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'mix')), 'sounds')
  mkdirSync(dir)
  writeFileSync(join(dir, 'mix.yaml'), 'rooms: { cave: { reverb: 0.9 }, attic: { high: -4 } }\nducking: { up: 2 }')
  const { rooms, ducking } = mixOnTop(mixesOf(dir))
  expect(rooms['cave']).toEqual({ reverb: 0.9 })
  expect(rooms['attic']).toEqual({ high: -4 })
  expect(rooms['cellar']).toBeDefined()
  // Those of the engine: voices, and thunder right here. Calls in a fight would make the music pump.
  expect(ducking).toMatchObject({ up: 2, voices: true, calls: false, by: ['thunder-near'] })
  expect(soundFolderProblems(dir)).toEqual([])
  writeFileSync(join(dir, 'mix.yaml'), 'ducking: { release: 2 }')
  expect(soundFolderProblems(dir).join()).toMatch(/mix\.yaml.*release/)
  expect(readMix('rooms: [').problems).toHaveLength(1)
})
test('it follows the leader, steps back while people talk, and is silent while nobody plays', () => {
  const scene = SceneSchema.parse({ name: 'Wood', size: [20, 20], sound: { beds: { wind: 0.5 }, noises: [{ sound: 'owl', every: [1, 1], loud: 1 }] }, 'music-areas': [{ key: 'den', shapes: [{ at: [5, 5], size: [4, 4] }], sound: { room: 'cave' } }] })
  const heard: string[] = []
  const place = new PlaceSound({ cave: { reverb: 0.5 } }, (sound) => heard.push(sound), () => 0.5)
  const now = { scene, place: { x: 15, y: 15 }, clock: 0, fighting: false, talking: false }
  expect(place.follow(scene, now)).toEqual({ wind: { loud: 0.5 } })
  expect(place.room.reverb).toBe(0)
  place.follow(scene, { ...now, place: { x: 5, y: 5 } })
  expect(place.room.reverb).toBe(0.5)
  // Nobody on their feet: it stays as it was.
  expect(place.follow(scene, { ...now, place: null, talking: true })['wind']!.loud).toBeLessThan(0.5)
  expect(place.room.reverb).toBe(0.5)
  place.step(2)
  expect(heard).toEqual(['owl'])
  expect(place.follow(undefined, null)).toEqual({})
  place.step(5)
  expect(heard).toHaveLength(1)
  expect(place.room.reverb).toBe(0)
})
test('of the same sound the louder one counts', () => {
  expect(together({ rain: { loud: 0.2 } }, { rain: { loud: 0.6, muffle: 700 }, wind: { loud: 0.1 } })).toEqual({ rain: { loud: 0.6, muffle: 700 }, wind: { loud: 0.1 } })
})
test('the mixer of a game lies on top of that of the engine, name by name', () => {
  const [engine, game] = [readMix('groups: { steps: 0.5 }\nsounds: { rain: 0.8, owl: 0.5 }').mix, readMix('sounds: { rain: 1.5 }\ntracks: { tavern: 0.7 }\nvoices: { hedda: 1.2 }').mix]
  expect(mixOnTop([engine, game])).toMatchObject({ groups: { steps: 0.5 }, sounds: { rain: 1.5, owl: 0.5 }, tracks: { tavern: 0.7 }, voices: { hedda: 1.2 } })
  expect(readMix('groups: { drums: 1 }').problems.join()).toMatch(/drums/)
  expect(readMix('sounds: { rain: 9 }').problems).toHaveLength(1)
})
