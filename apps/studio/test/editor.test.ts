import { SceneSchema } from '@fukuro/crpg'
import { Catalog, type Hit } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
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
  expect(readScene('name: X\nsize: [10, 10]\ncreatures: [{ key: a, hero: juggler 2, at: [1, 1] }]', content)).toMatchObject({ problem: expect.stringContaining('juggler') })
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

test('a trigger is drawn as a rectangle, square by square, or corner by corner', () => {
  const editor = make()
  editor.use({ type: 'trigger', with: 'box' })
  drag(editor, [1.1, 0.9], [5.1, 4.2])
  expect(editor.scene.triggers).toEqual([{ key: 'trigger', shapes: [{ at: [3, 2.5], size: [4, 3] }], squares: [], outline: [], times: 'every' }])
  expect(editor.selection).toEqual({ kind: 'trigger', index: 0 })
  expect(editor.overlays(false).squares!.target).toHaveLength(12)

  // More of the same one. Beginning on one of its own squares takes them away.
  editor.use({ type: 'trigger', with: 'squares', area: 'trigger' })
  drag(editor, [7.5, 5.5], [8.5, 5.5], [8.5, 6.5])
  expect(editor.trigger!.squares).toEqual(['7,5', '8,5', '8,6'])
  drag(editor, [8.5, 5.5], [8.5, 6.5])
  expect(editor.trigger!.squares).toEqual(['7,5'])

  // It is moved as a whole, and only by whole squares.
  editor.select({ kind: 'trigger', index: 0 })
  expect(drag(editor, [3, 2.5], [4.2, 2.5])).toBe(true)
  expect(editor.trigger).toMatchObject({ squares: ['8,5'], shapes: [{ at: [4, 2.5] }] })

  editor.use({ type: 'trigger', with: 'squares' })
  drag(editor, [1.5, 7.5], [2.5, 7.5], [3.5, 7.5])
  expect(editor.scene.triggers[1]).toMatchObject({ key: 'trigger-2', squares: ['1,7', '2,7', '3,7'] })
  editor.remove()

  editor.use({ type: 'trigger', with: 'outline' })
  for (const [x, y] of [[1, 6], [4, 6.1], [1, 9]] as const) editor.click(at(x, y))
  expect(editor.trigger!.outline).toEqual([[1, 6], [4, 6], [1, 9]])
  expect(editor.scene.triggers).toHaveLength(2)
  editor.undo()
  expect(editor.scene.triggers[1]!.outline).toHaveLength(2)
  editor.use({ type: 'trigger', with: 'outline', area: editor.scene.triggers[1]!.key })
  const read = readScene(writeScene(editor.scene), content)
  expect(read.ok && read.scene).toEqual(editor.scene)
})

const top = { on: (height: number) => height < 5 }
test('a floor above, the stairs to it and a door are drawn, chosen and moved like walls', () => {
  const editor = make()
  editor.use({ type: 'floor', asset: 'deck.planks' })
  expect(editor.press(at(4.1, 1), null)).toBe(true)
  editor.point(at(10, 6.1))
  editor.release()
  // Without another floor the first one is 10 feet above the ground.
  expect(editor.scene.floors).toMatchObject([{ asset: 'deck.planks', at: [7, 3.5], size: [6, 5], height: 10 }])
  expect(editor.selection).toEqual({ kind: 'floor', index: 0 })
  editor.use({ type: 'stairs', asset: 'stairs.stone' })
  editor.press(at(1, 5), null)
  editor.point(at(4, 5))
  editor.release()
  expect(editor.scene.stairs).toMatchObject([{ from: [1, 5], to: [4, 5], bottom: 0, top: 10 }])
  editor.use({ type: 'door', asset: 'door.oak' })
  editor.press(at(2, 8), null)
  editor.point(at(4, 8))
  editor.release()
  expect(editor.selection).toEqual({ kind: 'object', index: 0 })
  // Back to the hand: the door is taken hold of and carried away. One step takes it back.
  editor.select(null)
  expect(editor.press(at(3, 8), null, top)).toBe(true)
  editor.point(at(3, 9))
  editor.release()
  expect(editor.scene.objects[0]).toMatchObject({ from: [2, 9], to: [4, 9] })
  editor.undo()
  expect(editor.scene.objects[0]).toMatchObject({ from: [2, 8], to: [4, 8] })
})
test('what is added goes to the floor somebody works on', () => {
  const editor = make()
  editor.lookAt(10)
  editor.use({ type: 'object', kind: 'chest', asset: 'prop.chest' })
  editor.click(at(5.2, 5.8))
  editor.use({ type: 'creature', entry: { monster: 'creature.goblin' } })
  editor.click(at(6.5, 5.5))
  expect(editor.scene.objects).toMatchObject([{ kind: 'chest', key: 'chest', at: [5.5, 5.5], height: 10 }])
  expect(editor.scene.creatures.at(-1)).toMatchObject({ at: [6, 5], height: 10 })
  expect(SceneSchema.safeParse(editor.scene).success).toBe(true)
})
test('somebody gets a round, and every click adds a point to it', () => {
  const editor = make()
  editor.sendOut('ogre')
  editor.click(at(9.5, 8.5))
  editor.click(at(2.5, 8.5))
  expect(editor.scene.patrols).toMatchObject([{ who: ['ogre'], points: [{ at: [8, 4] }, { at: [11, 4] }, { at: [9, 8] }, { at: [2, 8] }] }])
  editor.select(null)
  // Only the map shows its points.
  expect(editor.press(at(9.5, 8.5), null)).toBe(false)
  expect(editor.press(at(9.5, 8.5), null, top)).toBe(true)
  editor.point(at(7.5, 7.5))
  editor.release()
  expect(editor.scene.patrols[0]!.points[2]!.at).toEqual([7, 7])
})
test('nobody asks for somebody who has been removed', () => {
  const editor = make()
  editor.sendOut('ogre')
  editor.makeGroup('ogre')
  editor.use({ type: 'place', means: 'hold' })
  editor.press(at(5.5, 5.5), null)
  editor.release()
  expect(editor.scene.places).toMatchObject([{ key: 'hold', means: ['hold'], at: [5.5, 5.5], size: [1, 1] }])
  editor.edit((s) => { s.places[0]!.post = ['ogre'] })
  editor.select({ kind: 'creature', key: 'ogre' })
  editor.remove()
  expect(editor.scene).toMatchObject({ patrols: [], groups: [], places: [{ post: [] }] })
})

test('a way to another scene is put down, moved, and removed again', () => {
  const editor = make()
  editor.use({ type: 'passage', to: 'cave', name: 'The cave' })
  editor.click(at(5.5, 5.5))
  expect(editor.scene.passages).toEqual([{ key: 'to-cave', name: 'The cave', at: [5.5, 5.5], to: 'cave' }])
  editor.select({ kind: 'passage', index: 0 })
  editor.select(null)
  expect(editor.press(at(5.5, 5.5), null)).toBe(true)
  editor.point(at(7.5, 6.5))
  editor.release()
  expect(editor.scene.passages[0]!.at).toEqual([7.5, 6.5])
  editor.remove()
  expect(editor.scene.passages).toEqual([])
})

const camp = () => new Editor(content, catalog, SceneSchema.parse({
  name: 'Camp', size: [12, 10],
  creatures: [{ key: 'orc', monster: 'creature.orc', at: [2, 2] }, { key: 'wolf', monster: 'creature.wolf', at: [3, 3], belongsTo: 'orc' }, { key: 'ogre', monster: 'creature.ogre', at: [9, 8] }],
  props: [{ asset: 'prop.table', at: [2.25, 3.75] }, { asset: 'prop.table', at: [8, 8] }],
  walls: [{ asset: 'wall.stone', from: [1, 1], to: [4, 1] }, { asset: 'wall.stone', from: [1, 1], to: [11, 1] }],
  objects: [{ kind: 'door', key: 'gate', asset: 'door.oak', from: [1, 4], to: [2, 4] }, { kind: 'lever', key: 'winch', at: [3.5, 1.5], does: [{ set: 'gate', to: 'open' }] }],
  places: [{ key: 'post', means: ['hold'], at: [2, 2], size: [2, 2], post: ['orc'] }],
  patrols: [{ key: 'round', who: ['wolf'], points: [{ at: [3, 3] }, { at: [4, 3] }] }],
}))
/** A frame on the ground. */
const box = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1
test('a frame chooses what lies in it as a whole', () => {
  const editor = camp()
  editor.frame(box(0, 0, 5, 5))
  // Not the long wall, and nothing that only the map shows.
  expect(editor.several).toEqual([{ kind: 'creature', key: 'orc' }, { kind: 'creature', key: 'wolf' }, { kind: 'wall', index: 0 }, { kind: 'prop', index: 0 }, { kind: 'object', index: 0 }, { kind: 'object', index: 1 }])
  expect(editor.selection).toBeNull()
  editor.frame(box(0, 0, 5, 5), { drawn: true })
  expect(editor.several.map((it) => it.kind)).toEqual(expect.arrayContaining(['place', 'patrol']))
  editor.frame(box(7, 7, 8.2, 8.2))
  expect(editor.selection).toEqual({ kind: 'prop', index: 1 })
  expect(editor.several).toEqual([])
  editor.frame(box(9, 8, 10, 9), { also: editor.chosen })
  expect(editor.several).toEqual([{ kind: 'prop', index: 1 }, { kind: 'creature', key: 'ogre' }])
  editor.select(null)
  expect(editor.several).toEqual([])
})
test('several things move together, by whole squares, in one step', () => {
  const editor = camp()
  const before = editor.scene
  editor.frame(box(0, 0, 5, 5), { drawn: true })
  const { several } = editor
  expect(editor.press(at(2.5, 2.5), editor.prepared.ids['orc']!)).toBe(true)
  editor.point(at(4.6, 4.4))
  editor.point(at(5.4, 4.6))
  editor.release()
  const { creatures, props, walls, objects, places, patrols } = editor.scene
  expect(creatures.map((c) => c.at)).toEqual([[5, 4], [6, 5], [9, 8]])
  expect(props.map((p) => p.at)).toEqual([[5.25, 5.75], [8, 8]])
  expect(walls[0]).toMatchObject({ from: [4, 3], to: [7, 3] })
  expect(walls[1]).toMatchObject({ from: [1, 1] })
  expect(objects).toMatchObject([{ from: [4, 6], to: [5, 6] }, { at: [6.5, 3.5] }])
  expect(places[0]!.at).toEqual([5, 4])
  expect(patrols[0]!.points.map((p) => p.at)).toEqual([[6, 5], [7, 5]])
  expect(editor.several).toEqual(several)
  // As far as the scene goes, and not out of shape.
  editor.press(at(5.5, 4.5), editor.prepared.ids['orc']!)
  editor.point(at(-20.5, 4.5))
  editor.release()
  expect(editor.scene.walls[0]).toMatchObject({ from: [0, 3], to: [3, 3] })
  expect(editor.scene.creatures[0]!.at).toEqual([1, 4])
  editor.undo()
  editor.undo()
  expect(editor.scene).toEqual(before)
  expect(editor.canUndo).toBe(false)
})
test('one of several, clicked without a move, is meant alone', () => {
  const editor = camp()
  editor.frame(box(0, 0, 5, 5))
  editor.press(at(2.5, 2.5), editor.prepared.ids['orc']!)
  editor.release()
  expect(editor.creature?.key).toBe('orc')
  expect(editor.several).toEqual([])
  expect(editor.canUndo).toBe(false)
})
test('Shift + click adds and takes out, and the tool does the same', () => {
  const editor = camp()
  const [orc, ogre] = [editor.prepared.ids['orc']!, editor.prepared.ids['ogre']!]
  expect(editor.toggle(at(2.5, 2.5), orc)).toBe(true)
  expect(editor.creature?.key).toBe('orc')
  editor.toggle(at(9.5, 8.5), ogre)
  expect(editor.several).toHaveLength(2)
  expect(editor.holds(at(9.5, 8.5), ogre)).toBe(true)
  editor.toggle(at(2.5, 2.5), orc)
  expect(editor.creature?.key).toBe('ogre')
  expect(editor.toggle(at(6.5, 6.5), null)).toBe(false)
  editor.use({ type: 'several' })
  expect(editor.creature?.key).toBe('ogre')
  editor.frame(box(0, 0, 5, 5))
  expect(editor.tool.type).toBe('several')
  expect(editor.press(at(6.5, 6.5), null)).toBe(false)
  editor.press(at(2.5, 2.5), orc)
  editor.release()
  expect(editor.several.some((it) => it.kind === 'creature' && it.key === 'orc')).toBe(false)
  expect(editor.several).toHaveLength(5)
})
test('several things go in one step, with everything that asked for them', () => {
  const editor = camp()
  const before = editor.scene
  editor.choose([{ kind: 'creature', key: 'orc' }, { kind: 'creature', key: 'wolf' }, { kind: 'wall', index: 0 }, { kind: 'wall', index: 1 }, { kind: 'object', index: 0 }, { kind: 'patrol', index: 0 }])
  editor.remove()
  expect(editor.scene).toMatchObject({ walls: [], patrols: [], places: [{ post: [] }], objects: [{ key: 'winch', does: [] }], creatures: [{ key: 'ogre' }] })
  expect(editor.chosen).toEqual([])
  editor.undo()
  expect(editor.scene).toEqual(before)
})
test('copies of several things keep to each other', () => {
  const editor = camp()
  editor.choose([{ kind: 'creature', key: 'orc' }, { kind: 'creature', key: 'wolf' }, { kind: 'object', index: 0 }, { kind: 'object', index: 1 }, { kind: 'place', index: 0 }])
  editor.duplicate()
  expect(editor.several).toHaveLength(5)
  expect(editor.scene.creatures.slice(3)).toMatchObject([{ key: 'orc-2', at: [3, 3] }, { key: 'wolf-2', at: [4, 4], belongsTo: 'orc-2' }])
  expect(editor.scene.objects.slice(2)).toMatchObject([{ key: 'gate-2', from: [2, 5] }, { key: 'winch-2', does: [{ set: 'gate-2' }] }])
  expect(editor.scene.places[1]).toMatchObject({ key: 'post-2', post: ['orc-2'] })
  editor.undo()
  expect(editor.chosen).toEqual([])
  // What stays behind is not cut out either.
  editor.choose([{ kind: 'prop', index: 0 }, { kind: 'patrol', index: 0 }])
  expect(editor.cut()).toBe(true)
  expect(editor.scene.props).toHaveLength(1)
  expect(editor.scene.patrols).toHaveLength(1)
})
test('copies come to the floor somebody works on, and stay as far above each other', () => {
  const editor = new Editor(content, catalog, SceneSchema.parse({ name: 'Tower', size: [12, 10], props: [{ asset: 'prop.table', at: [2, 2] }, { asset: 'prop.table', at: [2, 2], height: 10 }], floors: [{ at: [2, 2], size: [2, 2], height: 10 }] }))
  editor.choose([{ kind: 'prop', index: 0 }, { kind: 'prop', index: 1 }, { kind: 'floor', index: 0 }])
  editor.copy()
  editor.lookAt(20)
  editor.paste({ x: 7, y: 7 })
  expect(editor.scene.props.slice(2)).toMatchObject([{ at: [7, 7], height: 20 }, { at: [7, 7], height: 30 }])
  expect(editor.scene.floors[1]).toMatchObject({ at: [7, 7], height: 30 })
})
test('hills are drawn, chosen on their ground, moved and turned', () => {
  const editor = make()
  editor.use({ type: 'hill', shape: 'bluff' })
  drag(editor, [2, 1], [9, 5], [10, 7])
  expect(editor.scene.hills).toMatchObject([{ at: [6, 4], size: [8, 6], round: false, height: 10, slope: [0, 0, 6, 0] }])
  // A small one stays low enough to walk up.
  editor.use({ type: 'hill', shape: 'mound' })
  drag(editor, [8, 7], [10, 9])
  expect(editor.scene.hills[1]).toMatchObject({ at: [9, 8], size: [2, 2], round: true, height: 3, slope: 1 })
  editor.select(null)
  editor.click(at(9.5, 5.5))
  expect(editor.selection).toEqual({ kind: 'hill', index: 0 })
  // In the picture the camera turns there; on the map it is taken hold of.
  expect(drag(editor, [6, 4], [7, 5])).toBe(false)
  editor.press(at(6, 4), null, { on: () => true })
  editor.point(at(7, 5))
  editor.release()
  expect(editor.scene.hills[0]!.at).toEqual([7, 5])
  editor.turn(90)
  expect(editor.scene.hills[0]!.turn).toBe(90)
  // Who stands on it is chosen before the hill.
  editor.select(null)
  editor.press(at(8.5, 4.5), editor.prepared.ids['ogre']!)
  editor.release()
  expect(editor.selection).toEqual({ kind: 'creature', key: 'ogre' })
  expect(readScene(writeScene(editor.scene), content)).toMatchObject({ ok: true, scene: editor.scene })
})
describe('sitting down', () => {
  const inn = () => new Editor(content, catalog, SceneSchema.parse({
    name: 'Inn', size: [12, 10], props: [{ asset: 'prop.bench', at: [6.5, 4.5] }, { asset: 'prop.chair', at: [2.5, 7.5] }],
    creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 4] }, { key: 'ogre', monster: 'creature.ogre', at: [8, 7] }],
  }))
  const drag = (editor: Editor, key: string, x: number, y: number) => {
    const { at: [fx, fy] } = editor.scene.creatures.find((c) => c.key === key)!
    editor.press(at(fx + 0.5, fy + 0.5), editor.prepared.ids[key]!)
    editor.point(at(x, y))
    editor.release()
  }
  const who = (editor: Editor, key: string) => editor.scene.creatures.find((c) => c.key === key)!
  test('somebody dragged onto a bench takes the closest free seat, and gets up when dragged away', () => {
    const editor = inn()
    drag(editor, 'brana', 5.9, 4.5)
    expect(who(editor, 'brana')).toMatchObject({ at: [5, 4], sits: { on: 'bench', seat: 1 } })
    expect(editor.scene.props[0]!.key).toBe('bench')
    drag(editor, 'ogre', 5.95, 4.5)
    expect(who(editor, 'ogre').sits).toBeUndefined()
    drag(editor, 'ogre', 7.1, 4.5)
    expect(who(editor, 'ogre').sits).toEqual({ on: 'bench', seat: 3 })
    drag(editor, 'brana', 3.5, 2.5)
    expect(who(editor, 'brana').sits).toBeUndefined()
    editor.undo()
    expect(who(editor, 'brana').sits).toEqual({ on: 'bench', seat: 1 })
  })
  test('whoever sits comes along with the thing, and stands up when it is taken away', () => {
    const editor = inn()
    drag(editor, 'brana', 2.5, 7.5)
    expect(who(editor, 'brana')).toMatchObject({ at: [2, 7], sits: { on: 'chair', seat: 1 } })
    editor.edit((scene) => { scene.props[1]!.at = [9.5, 2.5] })
    expect(who(editor, 'brana').at).toEqual([9, 2])
    editor.edit((scene) => { scene.props.splice(1, 1) })
    expect(who(editor, 'brana').sits).toBeUndefined()
  })
})

test('a territory is drawn like a trigger, and squares without a danger are shown', () => {
  const editor = make()
  editor.use({ type: 'territory', with: 'outline' })
  for (const [x, y] of [[0, 0], [4, 0], [4, 4], [0, 4]] as const) editor.click(at(x, y))
  expect(editor.scene.territories).toEqual([{ key: 'territory', shapes: [], squares: [], outline: [[0, 0], [4, 0], [4, 4], [0, 4]] }])
  expect(editor.overlays(false).squares!.target).toHaveLength(16)
  const [width, height] = editor.scene.size
  expect(editor.overlays(false).squares!.far).toHaveLength(width * height)
  editor.edit((s) => { s.territories[0]!.danger = 2 })
  expect(editor.overlays(false).squares!.far).toHaveLength(width * height - 16)
  editor.select({ kind: 'territory', index: 0 })
  expect(drag(editor, [2, 2], [3, 2])).toBe(true)
  expect(editor.territory!.outline[0]).toEqual([1, 0])
  const read = readScene(writeScene(editor.scene), content)
  expect(read.ok && read.scene).toEqual(editor.scene)
  editor.remove()
  expect(editor.scene.territories).toEqual([])
  expect(editor.scene.triggers).toEqual([])
})
