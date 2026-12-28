import { begin, prepare, SceneSchema, type Scene } from '@fukuro/crpg'
import { pictureId, type Portrait } from '@fukuro/portraits'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Album, type Store } from '../src/album.ts'
import { kinOf } from '../src/game/kin.ts'
import { readSave, Session } from '../src/game/session.ts'
import { readScene, writeScene } from '../src/scene-file.ts'

const content = loadRules()
const [ONE, TWO] = ['data:image/webp;base64,AAAA', 'data:image/jpeg;base64,/9j/AAA=']
const frame = { x: 0.2, y: 0.1, side: 0.5 }
const portrait: Portrait = { picture: await pictureId(ONE), frame, looks: { wounded: await pictureId(TWO) }, wearing: 'wounded', words: 'a braid' }
const find = (id: string) => ({ [portrait.picture]: ONE, [portrait.looks!['wounded']!]: TWO })[id]
const scene: Scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: [{ key: 'b', hero: hero('fighter', 3), at: [3, 3], portrait }, { key: 'o', monster: 'creature.orc', at: [9, 3] }] })

function fight() {
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  return new Session(content, { setActors() {}, async play() {}, skip() {} }, { scene, ids: prepared.ids, state: begun.state, portraits: { [prepared.ids['b']!]: portrait } })
}
/** A store that remembers, like that of a browser. */
function store(): Store & { tables: Record<string, Map<string, unknown>> } {
  const tables: Record<string, Map<string, unknown>> = { pictures: new Map(), entries: new Map() }
  return { tables, all: async (t) => [...tables[t]!], put: async (t, k, v) => { tables[t]!.set(k, structuredClone(v)) }, drop: async (t, k) => { tables[t]!.delete(k) } }
}

test('a scene file carries its portraits with all their pictures', () => {
  const text = writeScene(scene, find)
  const read = readScene(text, content)
  if (!read.ok) throw new Error(read.problem)
  expect(read.scene).toEqual(scene)
  expect(read.pictures).toEqual({ [portrait.picture]: ONE, [portrait.looks!['wounded']!]: TWO })
  // Without portraits a file looks as it always did.
  const { portrait: _gone, ...plain } = scene.creatures[0]!
  expect(writeScene({ ...scene, creatures: [plain] }, find)).not.toContain('pictures')
})
test('a saved fight is complete by itself, or leaves the pictures to the album', () => {
  const session = fight()
  const whole = readSave(session.save(find), content)
  if (!whole.ok) throw new Error(whole.problems[0])
  expect(whole.portraits).toEqual(session.portraits)
  expect(Object.keys(whole.pictures)).toHaveLength(2)
  const small = readSave(session.save(), content)
  expect(small).toMatchObject({ ok: true, portraits: session.portraits, pictures: {} })
})
test('a default portrait is only wishes, in the scene and in a save', () => {
  const wishes = { expression: 'grim', turn: -30, tilt: -14, back: { color: '#5a1018', to: '#000000' }, light: { around: -90, color: '#ff6a2a' } }
  expect(SceneSchema.parse({ ...scene, creatures: [{ ...scene.creatures[0]!, portrait: wishes }] }).creatures[0]!.portrait).toEqual(wishes)
  const session = fight()
  const id = session.ids['b']!
  session.setPortrait(id, wishes)
  const read = readSave(session.save(), content)
  expect(read).toMatchObject({ ok: true, portraits: { [id]: wishes }, pictures: {} })
})
test('a save from before there were portraits, or with broken ones, still opens', () => {
  const raw = JSON.parse(fight().save()) as Record<string, unknown>
  const { portraits: _p, pictures: _q, ...old } = raw
  expect(readSave(JSON.stringify(old), content)).toMatchObject({ ok: true, portraits: {}, pictures: {} })
  expect(readSave(JSON.stringify({ ...raw, portraits: { x: { picture: '../../evil' } }, pictures: { x: 'javascript:' } }), content)).toMatchObject({ ok: true, portraits: {}, pictures: {} })
})
test('a portrait changes no number, and everybody who watches hears of it', () => {
  const session = fight()
  const before = session.snapshot.state
  let heard = 0
  session.subscribe(() => heard++)
  const id = session.ids['o']!
  session.setPortrait(id, portrait)
  expect([session.portraits[id], heard, session.snapshot.state]).toEqual([portrait, 1, before])
  session.setPortrait(id, null)
  expect(session.portraits).not.toHaveProperty(id)
})
test('the album keeps each picture once, and is there again after a restart', async () => {
  const kept = store()
  const album = new Album(kept)
  expect([await album.add(ONE), await album.add(ONE)]).toEqual([portrait.picture, portrait.picture])
  await album.takeIn({ [portrait.looks!['wounded']!]: TWO, ['0'.repeat(32)]: ONE })
  expect(kept.tables['pictures']!.size).toBe(2)
  await album.remember('Brana', portrait)
  await album.remember('Brana', { ...portrait, looks: {} })
  const next = new Album(kept)
  await next.open()
  expect(next.find(portrait.picture)).toBe(ONE)
  // What somebody wears is a matter of the fight, not of the album.
  expect(next.entries).toMatchObject([{ name: 'Brana', portrait: { picture: portrait.picture, looks: {}, words: 'a braid' } }])
  expect(next.entries[0]!.portrait).not.toHaveProperty('wearing')
  await next.forget(next.entries[0]!.id)
  expect([next.entries, next.pictures.size]).toEqual([[], 2])
  await expect(next.add('data:image/svg+xml;base64,AAAA')).rejects.toThrow('no picture')
})
test('without a store the album lives as long as the page', async () => {
  const album = new Album({ ...store(), put: async () => { throw new Error('full') } })
  await album.open()
  expect(album.lasting).toBe(true)
  expect(album.find(await album.add(ONE))).toBe(ONE)
  expect(album.lasting).toBe(false)
})
test('the painter hears what a hero is and wears, but not the name', () => {
  const { state, ids } = prepare(scene, content)
  const kin = kinOf(state, ids['b']!, content)
  expect(kin).toMatch(/^human fighter in .+, with a .+$/)
  expect(kin).not.toContain('brana')
  expect(kinOf(state, ids['o']!, content)).toMatch(/^orc/)
})
