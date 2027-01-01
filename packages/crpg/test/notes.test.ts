// What the party has found to read: out of the bag, and in order.
import { expect, test } from 'vitest'
import { addItem, BAG, change, container, itemsIn, NOTES } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { fileNotes, groundOf, libraryOf, load, moveItems, notesOf, prepare, readNote, SceneSchema, sceneWorld, type StoryWorld } from '../src/index.ts'

const definitions = loadDefinitions()
const note = (id: string, more: object = {}) => ({ data: { id: `item.${id}`, name: id, text: `This is ${id}.`, slot: 'none', note: true, ...more } })
const content = rulesContent([...definitions, note('a'), note('b'), note('c', { weight: 5000 })])
const scene = SceneSchema.parse({ name: 'Cellar', size: [8, 8], creatures: [{ key: 'mira', hero: hero('fighter', 1), at: [2, 5] }] })
const deps = { scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })) }
const world = sceneWorld(deps, prepare(scene, content, { seed: 4 }))
const give = (to: StoryWorld, item: string, into = BAG): StoryWorld => ({ ...to, game: change(to.game, content, (w) => { container(w, into); addItem(w, { item: `item.${item}` }, { at: 'in', container: into }) }).state })
const lines = (of: StoryWorld) => notesOf(of, content).map((it) => [it.place, it.name, it.read, it.held])

test('places come with the newest first, and so do the notes in each of them', () => {
  let now = fileNotes(give(world, 'a'), content, 'Cellar')
  now = fileNotes(give(now, 'b'), content, 'Attic')
  expect(lines(now)).toEqual([['Attic', 'b', false, true], ['Cellar', 'a', false, true]])
  now = fileNotes(give(now, 'c'), content, 'Cellar')
  expect(lines(readNote(now, 'item.a')).map((it) => it.slice(0, 3))).toEqual([['Cellar', 'c', false], ['Cellar', 'a', true], ['Attic', 'b', false]])
  expect([itemsIn(now.game, NOTES).length, itemsIn(now.game, BAG).some((it) => it.base === 'item.a')]).toEqual([3, false])
})
test('nothing changes where nothing is to do, and a second copy is the same note', () => {
  const now = fileNotes(give(world, 'a'), content, 'Cellar')
  expect(fileNotes(now, content, 'Attic')).toBe(now)
  expect(readNote(readNote(now, 'item.a'), 'item.a').notes).toHaveLength(1)
  expect(lines(fileNotes(give(readNote(now, 'item.a'), 'a'), content, 'Attic'))).toEqual([['Cellar', 'a', true, true]])
})
test('the heaviest book fits, for it does not stay in the bag', () => {
  const lying = give(world, 'c', 'chest:box')
  const moved = moveItems(lying, deps, BAG, itemsIn(lying.game, 'chest:box').map((it) => it.id))
  if (!moved.ok) throw new Error(moved.because)
  expect(moved.left).toBe(0)
  expect(load(fileNotes(moved.world, content, 'Cellar'), deps).now).toBe(load(world, deps).now)
})
test('the library has them by acts, the newest one first, and leaves out those without any', () => {
  const acts = { prologue: 'Prologue', war: 'The Long War', peace: 'Peace' }
  const read = (of: StoryWorld, by: Record<string, string> = acts) => libraryOf(of, content, by).map((act) => [act.name, act.notes.map((it) => it.name)])
  let now = fileNotes(give(world, 'a'), content, 'Cellar')
  expect(read(now)).toEqual([['Prologue', ['a']]])
  now = fileNotes(give({ ...now, act: 'war' }, 'b'), content, 'Cellar')
  expect(read(now)).toEqual([['The Long War', ['b']], ['Prologue', ['a']]])
  // A game without acts has one list, and an act that is gone counts as the first one.
  expect(read(now, {})).toEqual([[null, ['b', 'a']]])
  expect(read(now, { prologue: 'Before' })).toEqual([['Before', ['b', 'a']]])
  expect(read(world)).toEqual([])
})
test('what an older save knows nothing of was found in the first act', () => {
  const now = fileNotes(give(world, 'a'), content, 'Cellar')
  const old = { ...now, notes: now.notes.map(({ act: _, ...it }) => it) }
  expect(libraryOf(old, content, { prologue: 'Prologue' }).map((it) => it.name)).toEqual(['Prologue'])
})
