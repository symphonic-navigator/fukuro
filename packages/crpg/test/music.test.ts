import { expect, test } from 'vitest'
import { loadRules } from '@fukuro/rules-data/node'
import { beginsAt, chooseMusic, defineMusicScript, hourOf, Jukebox, MUSIC_SCRIPTS, musicAreaAt, musicFaults, MusicListSchema, SceneSchema, type MusicSituation, type Scene } from '../src/index.ts'

const make = (more: object = {}): Scene => SceneSchema.parse({ name: 'Fair', size: [30, 20], ...more })
const now = (scene: Scene, more: Partial<MusicSituation> = {}): MusicSituation => ({ scene, area: null, clock: 0, fighting: false, talking: false, state: () => undefined, ...more })
const areas = [
  { key: 'fair', shapes: [{ at: [10, 10], size: [20, 10] }], music: { calm: 'pipes' } },
  { key: 'tent', shapes: [{ at: [5, 10], size: [4, 4] }, { at: [8, 10], size: [2, 2] }], music: { calm: 'drums', fight: 'brawl' } },
]

test('the smallest area around somebody counts, and it may have several pieces', () => {
  const list = make({ 'music-areas': areas })['music-areas']
  expect(musicAreaAt(list, { x: 25, y: 10 }, null)).toBeNull()
  expect(musicAreaAt(list, { x: 15, y: 10 }, null)).toBe('fair')
  expect(musicAreaAt(list, { x: 5, y: 10 }, null)).toBe('tent')
  expect(musicAreaAt(list, { x: 8.5, y: 10.5 }, null)).toBe('tent')
  expect(musicAreaAt(list, { x: 8.5, y: 11.5 }, null)).toBe('fair')
})
test('on the edge the music does not flicker', () => {
  const list = make({ 'music-areas': areas })['music-areas']
  expect(musicAreaAt(list, { x: 20.4, y: 10 }, null)).toBeNull()
  expect(musicAreaAt(list, { x: 20.4, y: 10 }, 'fair')).toBe('fair')
  expect(musicAreaAt(list, { x: 21.5, y: 10 }, 'fair')).toBeNull()
})
test('an area can be on one floor only', () => {
  const list = make({ 'music-areas': [{ ...areas[0], heights: [8, 20] }] })['music-areas']
  expect(musicAreaAt(list, { x: 10, y: 10 }, null)).toBeNull()
  expect(musicAreaAt(list, { x: 10, y: 10, height: 10 }, null)).toBe('fair')
})

test('an area comes before the scene, and leaves to it what it does not say', () => {
  const scene = make({ music: { calm: 'birds', fight: 'war', around: 'wind' }, 'music-areas': areas })
  expect(chooseMusic(now(scene))).toEqual({ main: 'birds', around: 'wind', loud: 1 })
  expect(chooseMusic(now(scene, { area: 'fair' }))).toEqual({ main: 'pipes', around: 'wind', loud: 1 })
  expect(chooseMusic(now(scene, { area: 'fair', fighting: true })).main).toBe('war')
  expect(chooseMusic(now(scene, { area: 'tent', fighting: true })).main).toBe('brawl')
  expect(chooseMusic(now(make({ 'music-areas': [areas[0]] }), { area: 'fair', fighting: true })).main).toBe('pipes')
  expect(chooseMusic(now(make()))).toEqual({ main: null, around: null, loud: 1 })
})
test('silence is a choice', () => {
  const scene = make({ music: { calm: 'birds' }, 'music-areas': [{ ...areas[0], music: { calm: 'silence' } }] })
  expect(chooseMusic(now(scene, { area: 'fair' })).main).toBeNull()
})

const content = loadRules()
test('the hour comes from the clock and from the hour at which the game begins', () => {
  expect(hourOf(20, 0)).toEqual({ hour: 20, day: 1 })
  expect(hourOf(20, 5.5 * 3600)).toEqual({ hour: 1.5, day: 2 })
  // Without a word about it: noon, and in a scene at night eleven o'clock.
  expect(beginsAt(make(), content)).toBe(12)
  expect(beginsAt(make({ mood: 'night' }), content)).toBe(23)
})
test('by night another music than by day, without any code', () => {
  const scene = make({ hour: 12, music: { calm: { script: 'by-hour', params: { day: 'metal', night: 'pop' } } } })
  const at = (hours: number) => chooseMusic(now(scene, { clock: hours * 3600 })).main
  expect([at(0), at(7.9), at(8), at(17.9), at(18)]).toEqual(['metal', 'metal', 'pop', 'pop', 'metal'])
  const late = make({ hour: 1, music: { calm: { script: 'by-hour', params: { day: 'metal', night: 'pop', 'day-begins': 22, 'night-begins': 4 } } } })
  expect(chooseMusic(now(late)).main).toBe('metal')
  expect(chooseMusic(now(late, { clock: 4 * 3600 })).main).toBe('pop')
})
test('a script of the game decides by whatever it wants, and may leave it to the scene', () => {
  const script = defineMusicScript({ name: 'after-the-win', doc: 'Party.', params: { music: { kind: 'music', doc: 'What.' } }, run: ({ state, params, area, moment }) => (state('state.won') === true && area === 'fair' && moment === 'calm' ? String(params['music']) : null) })
  const scene = make({ music: { calm: 'birds' }, 'music-areas': [{ ...areas[0], music: { calm: { script: 'after-the-win', params: { music: 'party' } } } }] })
  expect(chooseMusic(now(scene, { area: 'fair' }), [script]).main).toBe('birds')
  expect(chooseMusic(now(scene, { area: 'fair', state: (id) => id === 'state.won' }), [script]).main).toBe('party')
})
test('a broken or missing script stops no game', () => {
  const said: string[] = []
  const broken = defineMusicScript({ name: 'broken', doc: '', params: {}, run: () => { throw new Error('oops') } })
  const scene = (script: string) => make({ music: { calm: 'birds' }, 'music-areas': [{ ...areas[0], music: { calm: { script } } }] })
  for (const name of ['broken', 'nobody']) expect(chooseMusic(now(scene(name), { area: 'fair' }), [broken], (problem) => said.push(problem)).main).toBe('birds')
  expect(said.join()).toMatch(/broken.*oops.*nobody/)
})

test('one after the other goes round', () => {
  const box = new Jukebox({ fair: MusicListSchema.parse({ tracks: ['a', 'b', 'c'] }) })
  expect([box.now('fair'), box.peek('fair'), box.next('fair'), box.next('fair'), box.next('fair')]).toEqual(['a', 'b', 'b', 'c', 'a'])
  expect(box.now('fair')).toBe('a')
})
test('shuffled, every track comes once in each round and never twice in a row', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const box = new Jukebox({ fair: MusicListSchema.parse({ order: 'shuffle', tracks: ['a', 'b', 'c', 'd'] }) }, { random })
  const played = [box.now('fair')!]
  for (let i = 1; i < 400; i++) {
    expect(box.peek('fair')).toBe(box.next('fair'))
    played.push(box.now('fair')!)
  }
  for (let i = 0; i < 400; i += 4) expect(new Set(played.slice(i, i + 4)).size).toBe(4)
  expect(played.every((track, i) => track !== played[i + 1])).toBe(true)
  expect(new Set(Array.from({ length: 100 }, (_, i) => played.slice(i * 4, i * 4 + 4).join(''))).size).toBeGreaterThan(10)
})
test('what is no list is a track that repeats itself, and what is not there is left out', () => {
  const box = new Jukebox({ some: MusicListSchema.parse({ tracks: ['gone', 'a'] }), none: MusicListSchema.parse({ tracks: ['gone'] }) }, { has: (track) => track !== 'gone' })
  expect([box.now('a'), box.next('a')]).toEqual(['a', 'a'])
  expect([box.now('some'), box.next('some')]).toEqual(['a', 'a'])
  expect([box.now('none'), box.next('none'), box.now('gone')]).toEqual([null, null, null])
})
test('a list may change while it plays', () => {
  const box = new Jukebox({ fair: MusicListSchema.parse({ tracks: ['a', 'b'] }) })
  box.now('fair')
  box.lists = { fair: MusicListSchema.parse({ tracks: ['x', 'y'] }) }
  expect(box.now('fair')).toBe('x')
  expect(box.next('fair')).toBe('y')
})

test('faults are said in sentences', () => {
  const scene = make({ music: { calm: { script: 'by-hour', params: { day: 'metal', from: 3, 'day-begins': 'six' } }, fight: { script: 'nobody' } }, 'music-areas': [areas[0], areas[0]] })
  const said = musicFaults(scene, MUSIC_SCRIPTS).join('\n')
  expect(said).toContain('needs "night"')
  expect(said).toContain('knows no "from"')
  expect(said).toContain('"day-begins" has to be a number')
  expect(said).toContain('no music script "nobody"')
  expect(said).toContain('Two music areas have the key "fair"')
  expect(musicFaults(make({ 'music-areas': areas }), MUSIC_SCRIPTS)).toEqual([])
})
