// The picture is lost and made anew: whoever draws it learns everything it has to show, and every order leaves a trace.
import { readFileSync } from 'node:fs'
import { begin, groundOf, prepare, SceneSchema } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog, type ActorView } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { expect, test } from 'vitest'
import { Editor } from '../src/editor.ts'
import { Session } from '../src/game/session.ts'
import { readScene } from '../src/scene-file.ts'
import { itemsOfStories, Library } from '../src/story/library.ts'
import { Tale } from '../src/story/tale.ts'

const definitions = loadDefinitions()
const folders = { tavern: { definitions: loadFolder(new URL('../../../stories/tavern', import.meta.url).pathname) } }
const content = rulesContent(definitions, itemsOfStories(folders, definitions))
const catalog = new Catalog(BASE_ASSETS)
const seen = { actors: [] as ActorView[], states: null as Record<string, string> | null }
const screen = { setActors: (views: ActorView[]) => { seen.actors = views }, play: async () => {}, skip() {}, roll: async () => {}, pose() {}, setStates: (states: Readonly<Record<string, string>>) => { seen.states = { ...states } } }

const scene = SceneSchema.parse({ name: 'Test', size: [14, 12], creatures: [{ key: 'a', hero: hero('fighter', 3), at: [2, 4], controller: 'ai' }, { key: 'c', monster: 'creature.orc', at: [9, 4] }] })
function fight() {
  const prepared = prepare(scene, content, { seed: 4 })
  const begun = begin(scene, prepared, content, catalog.footprint)
  if (!begun.ok) throw new Error(begun.reason)
  return new Session(content, { ...screen, roll: undefined } as never, { scene, ids: prepared.ids, state: begun.state })
}
test('a fight shows its figures again when it is asked to', async () => {
  const session = fight()
  await session.start()
  const before = seen.actors
  expect(before).toHaveLength(2)
  seen.actors = []
  session.redraw()
  expect(seen.actors).toEqual(before)
})
test('a story shows figures and doors again', () => {
  const read = readScene(readFileSync(new URL('../../../scenes/dry-cellar-tavern.yaml', import.meta.url), 'utf8'), content)
  if (!read.ok) throw new Error(read.problem)
  const prepared = prepare(read.scene, content, { seed: 5 })
  const session = new Session(content, screen as never, { scene: { ...read.scene, creatures: [] }, ids: prepared.ids, state: prepared.state })
  const tale = new Tale({ story: new Library(folders, content).find('tavern')!, scene: read.scene, ids: prepared.ids, ground: groundOf(read.scene, catalog.footprint, catalog.land), content, session, screen, leader: () => null, changed: () => {} })
  tale.redraw()
  expect(seen.actors.map((a) => a.id).sort()).toEqual([...tale.people].sort())
  expect(seen.actors.length).toBeGreaterThan(1)
  expect(seen.states).toEqual(tale.now.world.objects)
})
test('every order, also of the AI, is told before it is carried out', async () => {
  const session = fight()
  const told: string[] = []
  session.watch = (command, work) => { told.push(command.type); return work() }
  await session.start()
  expect(told).toEqual(expect.arrayContaining(['think', 'charge']))
})
test('a scene that was open with changes opens with these changes still to be saved', () => {
  const editor = new Editor(content, catalog, scene)
  editor.open({ ...scene, name: 'Changed' }, 'test', scene)
  expect([editor.scene.name, editor.file, editor.dirty]).toEqual(['Changed', 'test', true])
  editor.open(scene, 'test')
  expect(editor.dirty).toBe(false)
})
