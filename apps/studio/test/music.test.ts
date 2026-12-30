import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineMusicScript, MusicListSchema, SceneSchema } from '@fukuro/crpg'
import { expect, test } from 'vitest'
import { gameFolder } from '../game-folder.ts'
import { musicFolderProblems, recordingsIn, scriptsIn, trackName } from '../music-folder.ts'
import { musicModule } from '../music-plugin.ts'
import { answer } from '../scenes-folder.ts'
import { readLists, writeList } from '../src/game/lists.ts'
import { DUCKED, mixOf, Music, type Playing } from '../src/game/music.ts'

const scene = SceneSchema.parse({
  name: 'Tavern', size: [20, 20], music: { calm: 'tavern', fight: 'brawl', around: 'hearth' },
  'music-areas': [{ key: 'cellar', shapes: [{ at: [15, 10], size: [6, 6] }], music: { calm: 'drip' } }],
})
const calm: Playing = { scene, clock: 0, fighting: false, talking: false, state: () => undefined, place: { x: 3, y: 3 } }

test('a scene has its music, a fight another one', () => {
  const music = new Music([])
  expect(music.mix(calm, 0.5)['tavern']).toBe(0.5)
  const fight = music.mix({ ...calm, fighting: true }, 0.5)
  expect(fight['brawl']).toBe(0.5)
  expect(fight).not.toHaveProperty('tavern')
  expect(fight).toHaveProperty('hearth')
})
test('music steps back while people talk', () => {
  const mix = mixOf({ main: 'tavern', around: 'hearth' }, { talking: true, volume: 0.5 })
  expect(mix['tavern']).toBeCloseTo(0.5 * DUCKED)
  expect(mix['hearth']!).toBeGreaterThan(0.5 * DUCKED)
  expect(mixOf({ main: 'tavern', around: null }, { talking: false, volume: 0 })).toEqual({})
})
test('the music follows the party, and a fight keeps what it began with', () => {
  const music = new Music([])
  music.mix(calm, 1)
  expect(music.mix({ ...calm, place: { x: 15, y: 10 } }, 1)).toHaveProperty('drip')
  music.mix({ ...calm, place: { x: 3, y: 3 }, fighting: true }, 1)
  expect(music.area).toBe('cellar')
  music.mix({ ...calm, place: null }, 1)
  expect(music.area).toBe('cellar')
  music.begin()
  music.mix({ ...calm, place: { x: 15, y: 10 }, fighting: true }, 1)
  expect(music.area).toBe('cellar')
})
test('while editing nothing plays, except what somebody wants to hear', () => {
  const music = new Music([])
  expect(music.mix(null, 1)).toEqual({})
  music.heard = 'brawl'
  expect(music.mix(null, 1)).toEqual({ brawl: 1 })
  music.begin()
  expect(music.mix(null, 1)).toEqual({})
})
test('a broken script is reported once', () => {
  const said: string[] = []
  const music = new Music([defineMusicScript({ name: 'broken', doc: '', params: {}, run: () => { throw new Error('oops') } })], { warn: (text) => said.push(text) })
  const broken = { ...calm, scene: { ...scene, music: { calm: { script: 'broken', params: {} } } } }
  music.mix(broken, 1)
  music.mix(broken, 1)
  expect(said).toHaveLength(1)
})

test('lists are files, and come back as they were', () => {
  const list = MusicListSchema.parse({ name: 'By night', order: 'shuffle', tracks: ['a', 'b'] })
  expect(readLists({ night: writeList(list), 'bad-one': 'order: backwards', worse: 'a: [' })).toMatchObject({ lists: { night: list }, problems: [expect.stringContaining('bad-one.yaml: order'), expect.stringContaining('worse.yaml')] })
})
test('a list can be deleted, a scene cannot', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fukuro-'))
  answer(dir, 'PUT', 'night', 'tracks: []', true)
  expect(answer(dir, 'DELETE', 'night', '').status).toBe(400)
  expect(answer(dir, 'DELETE', '../night', '', true).status).toBe(400)
  expect(answer(dir, 'DELETE', 'night', '', true).status).toBe(200)
  expect(answer(dir, 'GET', '', '').body).toEqual({})
})
test('recordings are called as their files are, only simpler', () => {
  expect(trackName('02 - Ode an die Freude (Live).mp3')).toBe('02-ode-an-die-freude-live')
  expect(trackName('Glück & Größe.OGG')).toBe('gluck-gro-e')
  const dir = mkdtempSync(join(tmpdir(), 'fukuro-'))
  for (const [file, text] of [['Old Song.mp3', ''], ['old-song.ogg', ''], ['new.mp3', ''], ['new.yaml', 'tracks: [old-song]'], ['cover.jpg', '']] as const) writeFileSync(join(dir, file), text)
  expect(Object.keys(recordingsIn(dir)).sort()).toEqual(['new', 'old-song'])
  const problems = musicFolderProblems(dir, []).join('\n')
  expect(problems).toContain('another recording is called "old-song" too')
  expect(problems).toContain('a recording is called "new" too')
  expect(musicModule(dir)).toContain('new.mp3?inline')
})
test('the lists and scripts of the engine are fine', async () => {
  const { music } = gameFolder()
  const scripts = await scriptsIn(music)
  expect(scripts.map((script) => script.name)).toContain('market-day')
  expect(musicFolderProblems(music, scripts)).toEqual([])
  const at = (day: number, hour: number) => scripts[0]!.run({ scene: '', area: null, clock: 0, fighting: false, talking: false, state: () => undefined, moment: 'calm', day, hour, params: { market: 'm', usual: 'u', every: 7 } })
  expect([at(7, 12), at(7, 21), at(8, 12), at(14, 6)]).toEqual(['m', 'u', 'u', 'm'])
})
test('a place says how loud its music is, and an area says it for itself', () => {
  const area = (more: object) => ({ key: 'den', shapes: [{ at: [5, 5], size: [4, 4] }], ...more })
  const loud = (sceneMusic: object, areaMusic: object, x: number) => new Music([]).mix({ ...calm, scene: SceneSchema.parse({ name: 'Wood', size: [20, 20], music: { calm: 'tavern', ...sceneMusic }, 'music-areas': [area({ music: areaMusic })] }), place: { x, y: 5 } }, 1)['tavern']
  expect(loud({}, {}, 5)).toBe(1)
  expect(loud({ loud: 0.4 }, {}, 5)).toBe(0.4)
  expect(loud({ loud: 0.4 }, { loud: 1.2 }, 5)).toBe(1.2)
  expect(loud({ loud: 0.4 }, { loud: 1.2 }, 15)).toBe(0.4)
})
