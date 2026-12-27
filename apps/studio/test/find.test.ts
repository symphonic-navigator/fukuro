// The list of what can be put down, the search in it, and carrying things from scene to scene.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { SceneSchema } from '@fukuro/crpg'
import { Catalog, wishKey, type Wish } from '@fukuro/render'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { partsOf, placeOf } from '../src/blocks.ts'
import { Editor } from '../src/editor.ts'
import { find } from '../src/find.ts'
import { Snapshots } from '../src/snapshots.ts'
import { GROUPS, thingsToPlace } from '../src/things.ts'

const content = loadRules()
const catalog = new Catalog(BASE_ASSETS)
const things = thingsToPlace({ content, catalog, story: null, level: 3 })
const names = (search: string, limit = 99) => find(search, things, limit).map((it) => it.name)

test('names count more than words beside them, and beginnings more than middles', () => {
  const list = [{ name: 'Broken oak door' }, { name: 'Cloak' }, { name: 'Oak' }, { name: 'Oaken Table' }, { name: 'Table', words: 'made of oak' }, { name: 'Pine' }]
  expect(find('oak', list).map((it) => it.name)).toEqual(['Oak', 'Oaken Table', 'Broken oak door', 'Cloak', 'Table'])
  expect(find('table OAK', list).map((it) => it.name)).toEqual(['Oaken Table', 'Table'])
  expect(find('  ', list, 2)).toHaveLength(2)
  expect(find('Élan', [{ name: 'elan' }])).toHaveLength(1)
})
test('every asset, creature and hero can be found, also by what it is', () => {
  expect(new Set(things.map((it) => it.key)).size).toBe(things.length)
  for (const asset of catalog.list('prop', 'light', 'tree', 'wall', 'door', 'deck')) expect(things.some((it) => JSON.stringify(it.tool).includes(`"${asset.id}"`)), asset.id).toBe(true)
  for (const { id, name } of content.ofKind('creature')) expect(names(name), id).toContain(name)
  expect(names('furniture')).toEqual(expect.arrayContaining(['Long Table', 'Stool']))
  expect(names('undead')).toEqual(expect.arrayContaining(['Skeleton', 'Zombie', 'Ghoul']))
  expect(names('undead')).not.toContain('Orc')
  expect(names('CR 3')).toContain('Ogre')
  for (const it of things) expect(Object.keys(GROUPS)).toContain(it.group)
})
test('whoever carries something is shown with it', () => {
  const wish = things.find((it) => it.key === 'hero:two-handed-fighter')!.wish!() as { look: Record<string, unknown> }
  expect(wish.look['weapon']).toBe('greataxe')
})
test('a picture is taken once, and not when nobody looks any more', async () => {
  const taken: Wish[] = []
  const shelf = new Map<string, string>()
  const camera = { take: async (wish: Wish, wanted: () => boolean = () => true) => { if (!wanted()) return null; taken.push(wish); return 'data:x' } }
  const make = () => new Snapshots(catalog, camera, { get: async (key) => shelf.get(key), put: async (key, picture) => { shelf.set(key, picture) } })
  const first = make()
  const wish = { asset: 'prop.table' }
  expect(await first.of(wish, () => false)).toBeNull()
  expect(await Promise.all([first.of(wish, () => true), first.of(wish, () => true)])).toEqual(['data:x', 'data:x'])
  expect(await make().of(wish, () => true)).toBe('data:x')
  expect(taken).toHaveLength(1)
  expect(wishKey({ asset: 'prop.table' }, catalog)).not.toBe(wishKey({ asset: 'prop.chair' }, catalog))
})
test('things are carried to another scene, under a key that is free there', () => {
  const [a, b] = ['A', 'B'].map((name) => SceneSchema.parse({ name, size: [10, 10], creatures: [{ key: 'orc', monster: 'creature.orc', at: [2, 2] }], objects: [{ kind: 'door', key: 'gate', asset: 'door.oak', from: [3, 3], to: [5, 3] }], walls: [{ asset: 'wall.stone', from: [0.5, 1], to: [4.5, 1] }] }))
  const editor = new Editor(content, catalog, a!)
  for (const [selection, list] of [[{ kind: 'creature', key: 'orc' }, 'creatures'], [{ kind: 'object', index: 0 }, 'objects'], [{ kind: 'wall', index: 0 }, 'walls']] as const) {
    editor.open(a!, null)
    editor.select(selection)
    expect(editor.copy()).toBe(true)
    editor.open(b!, null)
    editor.paste({ x: 6, y: 7 })
    expect(editor.scene[list]).toHaveLength(2)
  }
  // There is no room for all of it from there on. It moves back and keeps its length.
  expect(editor.scene.walls[1]).toMatchObject({ from: [6, 7], to: [10, 7] })
  editor.undo()
  expect(editor.dirty).toBe(false)
  editor.select({ kind: 'object', index: 0 })
  editor.duplicate()
  expect(editor.scene.objects.map((o) => o.key)).toEqual(['gate', 'gate-2'])
  expect(editor.scene.objects[1]).toMatchObject({ from: [4, 4], to: [6, 4] })
  editor.cut()
  expect(editor.scene.objects).toHaveLength(1)
  expect(editor.selection).toBeNull()
})
test('what has a name can be found in the scene and leads there', () => {
  const scene = SceneSchema.parse({ name: 'A', size: [10, 10], creatures: [{ key: 'orc', monster: 'creature.orc', at: [2, 2] }], places: [{ key: 'high-ground', means: ['high-ground'], at: [4, 4], size: [2, 2] }] })
  const parts = partsOf(scene, (key) => key.toUpperCase())
  expect(parts.map((it) => it.name)).toEqual(['ORC', 'high ground'])
  for (const { where } of parts) expect(placeOf(scene, where)?.selection).toBeDefined()
})
