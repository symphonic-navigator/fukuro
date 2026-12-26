import { SceneSchema } from '@fukuro/crpg'
import { Catalog, type Hit } from '@fukuro/render'
import { hero, rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { begin, playOut, prepare } from '@fukuro/crpg'
import { look } from '@fukuro/rules'
import { firePillar } from '../../../code/assets/fire-pillar.ts'
import { Editor } from '../src/editor.ts'
import { itemsOfStories } from '../src/story/library.ts'
import { readScene, writeScene } from '../src/scene-file.ts'

const definitions = loadDefinitions()
// Scenes of a story may use its items.
const content = rulesContent(definitions, itemsOfStories({ tavern: { definitions: loadFolder(new URL('../../../stories/tavern', import.meta.url).pathname) } }, definitions))
// Things that the code of the game brings can be put down like the others.
const catalog = new Catalog(BASE_ASSETS, [firePillar])
const at = (x: number, y: number, more: Partial<Hit> = {}): Hit => ({ point: { x, y }, square: { x: Math.floor(x), y: Math.floor(y) }, actor: null, thing: null, ...more })
const make = () => new Editor(content, catalog, SceneSchema.parse({
  name: 'Test', size: [12, 10],
  creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 4] }, { key: 'ogre', monster: 'creature.ogre', at: [8, 4] }],
}))

test('placing, moving, undoing and redoing', () => {
  const editor = make()
  const before = editor.scene
  editor.use({ type: 'creature', entry: { monster: 'creature.goblin' } })
  editor.click(at(5.5, 5.5))
  editor.click(at(6.5, 5.5))
  expect(editor.scene.creatures.slice(2).map((c) => [c.key, c.at])).toEqual([['goblin', [5, 5]], ['goblin-2', [6, 5]]])
  editor.select(null)
  const id = editor.prepared.ids['goblin']!
  expect(editor.press(at(5.6, 5.4), id)).toBe(true)
  editor.point(at(6.1, 6))
  editor.point(at(7.6, 7.4))
  editor.release()
  expect(editor.creature).toMatchObject({ key: 'goblin', at: [7, 7] })
  editor.undo()
  expect(editor.creature!.at).toEqual([5, 5])
  editor.undo()
  editor.undo()
  expect(editor.scene).toEqual(before)
  expect(editor.dirty).toBe(false)
  expect(editor.canUndo).toBe(false)
  editor.redo()
  expect(editor.scene.creatures).toHaveLength(3)
})
test('a click that moves nothing is no step', () => {
  const editor = make()
  editor.press(at(2.5, 4.5), editor.prepared.ids['brana']!)
  editor.point(at(2.6, 4.5))
  editor.release()
  expect(editor.canUndo).toBe(false)
  expect(editor.creature?.key).toBe('brana')
})
test('walls are drawn by dragging and close their squares', () => {
  const editor = make()
  editor.use({ type: 'wall', asset: 'wall.stone' })
  editor.press(at(3.4, 1.6), null)
  editor.point(at(6.6, 1.4))
  editor.release()
  expect(editor.scene.walls).toEqual([{ asset: 'wall.stone', from: [3.5, 1.5], to: [6.5, 1.5], thickness: 1 }])
  expect(editor.map.walls).toEqual(['3,1', '4,1', '5,1', '6,1'])
})
test('rough ground is painted and wiped', () => {
  const editor = make()
  editor.use({ type: 'rough' })
  editor.press(at(1.5, 1.5), null)
  editor.point(at(2.5, 1.5))
  editor.release()
  expect(editor.scene.difficult).toEqual(['1,1', '2,1'])
  editor.press(at(2.5, 1.5), null)
  editor.release()
  expect(editor.scene.difficult).toEqual(['1,1'])
})
test('an ogre puts on armor and gets a designed sword; its other things stay', () => {
  const editor = make()
  const ac = () => look(editor.prepared.state, content, (w) => w.stat(editor.prepared.ids['ogre']!, 'ac').total)
  expect(ac()).toBe(17)
  editor.wear('ogre', 'armor', { item: 'item.full-plate' })
  // Hide +4 goes, full plate +9 comes; Dex is negative either way.
  expect(ac()).toBe(22)
  const ogre = () => editor.scene.creatures.find((c) => c.key === 'ogre')!
  editor.wear('ogre', 'main-hand', { item: 'item.longsword', enhancement: 2, properties: ['feature.flaming'], name: 'Emberling' })
  editor.wear('ogre', 'off-hand', { item: 'item.heavy-shield' })
  expect(ac()).toBe(24)
  const worn = editor.wornBy(ogre())
  expect(editor.equipmentOf(ogre())[worn['main-hand']!]!.name).toBe('Emberling')
  expect(editor.equipmentOf(ogre()).map((e) => e.item)).toContain('item.javelin')
  editor.wear('ogre', 'main-hand', { item: 'item.greataxe' })
  expect(editor.wornBy(ogre())['off-hand']).toBeUndefined()
  editor.wear('ogre', 'main-hand', null)
  expect(editor.wornBy(ogre())['armor']).toBeDefined()
})
test('removing a master frees the pet', () => {
  const editor = make()
  editor.editCreature('ogre', (entry) => { entry.belongsTo = 'brana' })
  expect(editor.prepared.state.creatures[editor.prepared.ids['ogre']!]!.side).toBe('heroes')
  editor.select({ kind: 'creature', key: 'brana' })
  editor.remove()
  expect(editor.scene.creatures).toMatchObject([{ key: 'ogre' }])
  expect(editor.scene.creatures[0]!.belongsTo).toBeUndefined()
})
const dir = new URL('../../../scenes/', import.meta.url)
test.each(readdirSync(dir))('the scene %s can be read, written and fought', (file) => {
  const read = readScene(readFileSync(new URL(file, dir), 'utf8'), content)
  if (!read.ok) throw new Error(read.problem)
  expect(readScene(writeScene(read.scene), content)).toEqual(read)
  if (read.scene.land) expect(catalog.land(read.scene.land)?.size).toEqual(read.scene.size)
  for (const { asset } of [...read.scene.walls, ...read.scene.props]) expect(catalog.assets.has(asset), asset).toBe(true)
  const prepared = prepare(read.scene, content, { seed: 3 })
  for (const c of Object.values(prepared.state.creatures)) c.controller = 'ai'
  // A scene one walks through is not one fight; story.test.ts and watchtower.test.ts look after those.
  if (read.scene.begins !== 'fight') return
  const begun = begin(read.scene, prepared, content, catalog.footprint, catalog.land)
  if (!begun.ok) throw new Error(begun.reason)
  // Everyone stands where the scene puts them.
  for (const entry of read.scene.creatures) expect(begun.state.encounter!.positions[prepared.ids[entry.key]!], entry.key).toMatchObject({ x: entry.at[0], y: entry.at[1] })
  expect(playOut(begun.state, content).winner).toBeTruthy()
  // A whole fight takes its time on a busy machine.
}, 20_000)
test('a broken scene says what is wrong', () => {
  expect(readScene('name: [', content)).toMatchObject({ ok: false })
  expect(readScene('name: X\nsize: [10, 10]\ncreatures: [{ key: a, hero: bard 2, at: [1, 1] }]', content)).toMatchObject({ problem: expect.stringContaining('bard') })
  expect(readScene('name: X\nsize: [10, 10]\ncreatures: [{ key: a, monster: creature.dragon, at: [1, 1] }]', content)).toMatchObject({ problem: expect.stringContaining('creature.dragon') })
})
test('hidden things are placed, moved, changed and removed like everything else', () => {
  const editor = make()
  editor.use({ type: 'secret' })
  editor.click(at(5.5, 5.5))
  expect(editor.selection).toEqual({ kind: 'secret', index: 0 })
  editor.use({ type: 'secret' })
  editor.click(at(6.5, 5.5))
  expect(editor.scene.secrets.map((s) => [s.key, s.at, s.skill])).toEqual([['secret', [5, 5], 'perception'], ['secret-2', [6, 5], 'perception']])
  expect(editor.press(at(5.5, 5.5), null)).toBe(true)
  editor.point(at(7.5, 7.5))
  editor.release()
  expect(editor.scene.secrets[0]!.at).toEqual([7, 7])
  expect(editor.overlays(false).squares!.found).toEqual(['7,7', '6,5'])
  editor.remove()
  expect(editor.scene.secrets.map((s) => s.key)).toEqual(['secret-2'])
  editor.undo()
  expect(readScene(writeScene(editor.scene), content)).toMatchObject({ ok: true, scene: editor.scene })
})
test('every scene of the repository hides things with skills that exist', () => {
  const folder = new URL('../../../scenes/', import.meta.url)
  for (const file of readdirSync(folder)) {
    const read = readScene(readFileSync(new URL(file, folder), 'utf8'), content)
    for (const { skill } of read.ok ? read.scene.secrets : []) expect(content.skill(skill), `${file}: ${skill}`).not.toBeNull()
  }
})
test('marks of the story are placed, moved and removed like everything else', () => {
  const editor = make()
  editor.use({ type: 'spot', opens: 'dialogue.well' })
  editor.click(at(5.5, 5.5))
  expect(editor.selection).toEqual({ kind: 'spot', index: 0 })
  expect(editor.scene.spots).toEqual([{ key: 'spot', name: 'Something', at: [5, 5], opens: 'dialogue.well' }])
  expect(editor.press(at(5.5, 5.5), null)).toBe(true)
  editor.point(at(7.5, 6.5))
  editor.release()
  expect(editor.scene.spots[0]!.at).toEqual([7, 6])
  editor.remove()
  expect(editor.scene.spots).toEqual([])
})

const drag = (editor: Editor, from: [number, number], ...to: [number, number][]) => {
  const pressed = editor.press(at(...from), null)
  for (const point of to) editor.point(at(...point))
  if (pressed) editor.release()
  return pressed
}
test('a music area is drawn, gets another piece, and is moved and stretched', () => {
  const editor = make()
  editor.use({ type: 'music' })
  drag(editor, [1.1, 0.9], [3, 3], [5.1, 4.2])
  expect(editor.scene['music-areas']).toEqual([{ key: 'music', shapes: [{ at: [3, 2.5], size: [4, 3] }], music: {} }])
  expect(editor.area?.key).toBe('music')
  expect(editor.tool).toEqual({ type: 'select' })
  expect(editor.overlays(false).squares!.target).toHaveLength(12)

  editor.use({ type: 'music', area: 'music' })
  drag(editor, [8, 6], [7, 5])
  expect(editor.area!.shapes[1]).toEqual({ at: [7.5, 5.5], size: [1, 1] })

  expect(drag(editor, [3, 2.5], [4, 2.5])).toBe(true)
  expect(editor.area!.shapes[0]!.at).toEqual([4, 2.5])
  // The corner at [6, 4] goes out, the one across from it stays.
  drag(editor, [6.1, 4.1], [8, 5])
  expect(editor.area!.shapes[0]).toEqual({ at: [5, 3], size: [6, 4] })
  for (let i = 0; i < 4; i++) editor.undo()
  expect(editor.scene['music-areas']).toEqual([])
  expect(editor.canUndo).toBe(false)
})
test('music areas are not in the way of anything else', () => {
  const editor = make()
  editor.use({ type: 'music' })
  drag(editor, [0, 0], [12, 10])
  // Whoever stands inside can still be picked, and without a selected area the ground belongs to the camera.
  editor.press(at(2.5, 4.5), editor.prepared.ids['brana']!)
  editor.release()
  expect(editor.creature?.key).toBe('brana')
  editor.select(null)
  expect(drag(editor, [6, 6], [7, 7])).toBe(false)
  expect(editor.overlays(false).squares!.zone).toEqual([])
  editor.use({ type: 'music' })
  drag(editor, [6, 6], [6, 6])
  expect(editor.scene['music-areas']).toHaveLength(1)
  editor.select({ kind: 'music', index: 0 })
  editor.remove()
  expect(editor.scene['music-areas']).toEqual([])
})
test('music areas survive being saved', () => {
  const editor = make()
  editor.use({ type: 'music' })
  drag(editor, [0, 0], [4, 4])
  editor.edit((scene) => { scene.hour = 21; scene['music-areas'][0]!.music.calm = { script: 'by-hour', params: { day: 'a', night: 'b' } } })
  const read = readScene(writeScene(editor.scene), content)
  expect(read.ok && read.scene).toEqual(editor.scene)
})
