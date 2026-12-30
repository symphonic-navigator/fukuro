import { expect, test } from 'vitest'
import { chooseSound, joined, musicAreaAt, OPEN_AIR, roomOf, Scatter, SceneSchema, soundAreasAt, soundFaults, type Noise } from '../src/index.ts'

const rooms = { cave: { name: 'Cave', reverb: 0.5, seconds: 3 }, cellar: { high: -12 } }
const scene = SceneSchema.parse({
  name: 'The wood', size: [40, 40], hour: 21, music: { calm: 'wood' },
  sound: { beds: { wind: 0.4, crickets: { loud: 0.5, hours: [20, 6] }, birds: { loud: 0.5, hours: [6, 20] } }, noises: [{ sound: 'owl', every: [10, 20] }, { sound: 'creak', every: [5, 5], fights: true }], room: 'open-air' },
  'music-areas': [
    { key: 'glade', shapes: [{ at: [10, 10], size: [12, 12] }], music: { calm: 'glade' } },
    { key: 'den', shapes: [{ at: [10, 10], size: [4, 4] }], sound: { room: { like: 'cave', high: -3 }, beds: {} } },
  ],
})
const now = { scene, areas: [] as string[], clock: 0, fighting: false }

test('a place has its beds, by night others than by day', () => {
  expect(chooseSound(now, rooms).beds).toEqual({ wind: { loud: 0.4 }, crickets: { loud: 0.5 } })
  expect(Object.keys(chooseSound({ ...now, clock: 12 * 3600 }, rooms).beds)).toEqual(['wind', 'birds'])
})
test('an owl keeps quiet in a fight, and a beam does not', () => {
  expect(chooseSound(now, rooms).noises.map((it) => it.sound)).toEqual(['owl', 'creak'])
  expect(chooseSound({ ...now, fighting: true }, rooms).noises.map((it) => it.sound)).toEqual(['creak'])
})
test('an area says some things anew, and the rest is as in the scene', () => {
  const den = chooseSound({ ...now, areas: ['den'] }, rooms)
  expect(den.beds).toEqual({})
  expect(den.noises).toHaveLength(2)
  expect(den.room).toEqual({ ...OPEN_AIR, reverb: 0.5, seconds: 3, high: -3 })
})
test('an area that only says how it sounds leaves the music of the larger one alone', () => {
  const at = { x: 10, y: 10 }
  expect(musicAreaAt(scene['music-areas'], at, null)).toBe('glade')
  expect(soundAreasAt(scene['music-areas'], at, [])).toEqual(['den'])
  // One step outside it still counts for whoever was inside, or it would flicker along the edge.
  expect(soundAreasAt(scene['music-areas'], { x: 12.4, y: 10 }, [])).toEqual([])
  expect(soundAreasAt(scene['music-areas'], { x: 12.4, y: 10 }, ['den'])).toEqual(['den'])
})
test('a room is a name, a name with something on top, or its own', () => {
  expect(roomOf('cellar', rooms)).toEqual({ ...OPEN_AIR, high: -12 })
  expect(roomOf({ low: 3 }, rooms)).toEqual({ ...OPEN_AIR, low: 3 })
  expect(roomOf(undefined, rooms)).toEqual(OPEN_AIR)
  expect(soundFaults(scene, rooms)).toEqual(['sound: there is no room "open-air". There are: cave, cellar.'])
  expect(soundFaults(scene, { ...rooms, 'open-air': {} })).toEqual([])
})
test('noises keep their distance, and none of them sounds at once', () => {
  const noises = [{ sound: 'owl', every: [10, 20], loud: 1, fights: false }] as Noise[]
  const scatter = new Scatter(() => 0.5)
  const heard: number[] = []
  for (let t = 1; t <= 60; t++) if (scatter.step(1, noises).length > 0) heard.push(t)
  expect(heard).toEqual([10, 25, 40, 55])
  // Shorter times count at once, and nobody waits for the old ones.
  expect(new Scatter(() => 1).step(1, [{ ...noises[0]!, every: [1, 1] }])).toHaveLength(1)
})
test('a region keeps its sound inside of a larger scene', () => {
  const large = SceneSchema.parse({ name: 'All', size: [80, 80], regions: [{ scene: 'wood', at: [20, 20] }] })
  const all = joined(large, (file) => (file === 'wood' ? scene : null))
  const keys = soundAreasAt(all['music-areas'], { x: 50, y: 50 }, [])
  expect(keys).toHaveLength(1)
  expect(Object.keys(chooseSound({ scene: { ...all, hour: 21 }, areas: keys, clock: 0, fighting: false }, rooms).beds)).toEqual(['wind', 'crickets'])
})
