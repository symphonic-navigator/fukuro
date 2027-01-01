// What lies in the hand before it stands in the scene: turned, colored, strewn, dragged out of the list.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { SceneSchema } from '@fukuro/crpg'
import { Catalog, type Hit, type PropAsset } from '@fukuro/render'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Editor } from '../src/editor.ts'
import { gapFor, propAt } from '../src/hand.ts'
import { canCarry, taggedWith, tagsFor, thingsToPlace, type Thing } from '../src/things.ts'

const [content, catalog] = [loadRules(), new Catalog(BASE_ASSETS)]
const at = (x: number, y: number): Hit => ({ point: { x, y }, square: { x: Math.floor(x), y: Math.floor(y) }, actor: null, thing: null })
/** Always the same chance. */
function dice(): () => number {
  let seed = 7
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
function make(): Editor {
  const editor = new Editor(content, catalog, SceneSchema.parse({ name: 'Test', size: [20, 20] }))
  editor.chance = dice()
  return editor
}
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)

test('the thing in the hand is turned and seen before it is put down', () => {
  const editor = make()
  editor.use({ type: 'prop', asset: 'prop.table' })
  expect(editor.held).toBeNull()
  editor.point(at(3.2, 4.9))
  editor.turn(45)
  expect(editor.held).toEqual({ asset: 'prop.table', at: [3.5, 4.5], turn: 45, scale: 1 })
  editor.setHand({ free: true, scale: 1.5, tint: '#aa3322' })
  const { held } = editor
  editor.click(at(3.2, 4.9))
  expect(editor.scene.props).toEqual([held])
  expect(held).toEqual({ asset: 'prop.table', at: [3.2, 4.9], turn: 45, scale: 1.5, tint: '#aa3322' })
  // Another thing begins as it is, and how it is put down stays.
  editor.use({ type: 'prop', asset: 'prop.chair' })
  expect(editor.hand).toEqual({ turn: 0, scale: 1, free: true, mixed: false, strew: null })
  expect(() => SceneSchema.parse(editor.scene)).not.toThrow()
  editor.setHand({ mixed: true, strew: { gap: 1, around: 2 } })
  editor.use({ type: 'prop', asset: 'prop.table' })
  expect(editor.hand).toEqual({ turn: 0, scale: 1, free: false, mixed: false, strew: null })
})
test('several kinds in the hand: chance takes one, and what is shown is what is put down', () => {
  const editor = make()
  editor.use({ type: 'prop', asset: 'prop.table' })
  editor.alsoUse('prop.chair')
  editor.alsoUse('prop.crate')
  editor.setHand({ mixed: true })
  for (let i = 0; i < 12; i++) {
    editor.point(at(i + 0.5, 2.5))
    const { held } = editor
    expect(editor.held).toEqual(held)
    editor.click(at(i + 0.5, 2.5))
    expect(editor.scene.props.at(-1)).toEqual(held)
  }
  const { props } = editor.scene
  expect(new Set(props.map((it) => it.asset)).size).toBe(3)
  expect(new Set(props.map((it) => it.turn)).size).toBeGreaterThan(5)
  for (const { scale } of props) expect(scale).toBeGreaterThanOrEqual(0.8)
  for (const { scale } of props) expect(scale).toBeLessThanOrEqual(1.2)
  editor.alsoUse('prop.table')
  expect(editor.tool).toEqual({ type: 'prop', asset: 'prop.chair', also: ['prop.crate'] })
  editor.alsoUse('prop.chair')
  editor.alsoUse('prop.crate')
  expect(editor.tool).toEqual({ type: 'select' })
})
test('strewing fills a place, never too close, and is one step back', () => {
  const editor = make()
  editor.edit((scene) => { scene.props.push({ asset: 'prop.table', at: [5, 5], turn: 0, scale: 1 }) })
  editor.use({ type: 'prop', asset: 'tree.oak' })
  editor.setHand({ free: true, mixed: true, strew: { gap: 1.5, around: 3 } })
  expect(editor.press(at(4, 5), null)).toBe(true)
  editor.point(at(16, 5))
  editor.release()
  const { props } = editor.scene
  // A band of 12 by 6 squares and its round ends: about a hundred squares.
  expect(props.length).toBeGreaterThan(20)
  for (const [i, one] of props.entries()) {
    for (const other of props.slice(i + 1)) expect(far(one.at, other.at)).toBeGreaterThanOrEqual(1.5 - 1e-6)
    expect(Math.abs(one.at[1] - 5)).toBeLessThanOrEqual(3.05)
  }
  editor.undo()
  expect(editor.scene.props).toHaveLength(1)
})
test('strewing without width follows the pointer', () => {
  const editor = make()
  editor.use({ type: 'prop', asset: 'prop.crate' })
  editor.setHand({ strew: { gap: 2, around: 0 } })
  editor.press(at(1.5, 1.5), null)
  editor.point(at(9.5, 1.5))
  editor.release()
  expect(editor.scene.props.map((it) => it.at)).toEqual([[1.5, 1.5], [3.5, 1.5], [5.5, 1.5], [7.5, 1.5], [9.5, 1.5]])
})
test('dragged out of the list and let go: it stands there and is chosen', () => {
  const editor = make()
  editor.carry({ type: 'prop', asset: 'prop.table' })
  editor.point(at(2.5, 2.5))
  expect(editor.held).toMatchObject({ asset: 'prop.table' })
  editor.drop(at(2.5, 2.5))
  expect(editor.selection).toEqual({ kind: 'prop', index: 0 })
  expect(editor.tool).toEqual({ type: 'select' })
  editor.carry({ type: 'creature', entry: { monster: 'creature.goblin' } })
  editor.drop(at(6.5, 2.5))
  expect(editor.creature).toMatchObject({ at: [6, 2] })
  // What was in the hand already can be dragged as well.
  editor.use({ type: 'prop', asset: 'prop.chair' })
  editor.carry({ type: 'prop', asset: 'prop.chair' })
  editor.drop(null)
  expect(editor.scene.props).toHaveLength(1)
  expect([editor.tool, editor.carrying]).toEqual([{ type: 'select' }, false])
})
test('on the map a large thing is taken by its corner, and what stands on it comes first', () => {
  const sizes: Record<string, { x: number; y: number }> = { house: { x: 4, y: 2 }, stool: { x: 0.2, y: 0.2 } }
  const thing = (asset: string, x: number, y: number, turn = 0) => ({ asset, at: [x, y] as [number, number], turn, scale: 1 })
  const props = [thing('house', 10, 10), thing('stool', 12, 11), thing('house', 30, 10, 90)]
  const on = (x: number, y: number) => propAt(props, (asset) => sizes[asset]!, x, y)
  expect([on(13.9, 11.9), on(14.1, 10), on(12.1, 11), on(30, 13.9), on(33.9, 10)]).toEqual([0, -1, 1, 2, -1])
})
test('several tags at once, and only those that lead somewhere', () => {
  const thing = (name: string, ...tags: string[]) => ({ name, tags }) as unknown as Thing
  const things = [thing('Bench', 'furniture', 'castle', 'wood'), thing('Throne', 'furniture', 'castle', 'noble'), thing('Table', 'furniture', 'wood'), thing('Shelf', 'furniture', 'wood'), thing('Gate', 'castle', 'stone')]
  expect(tagsFor(things, [])).toEqual([{ tag: 'furniture', count: 4 }, { tag: 'castle', count: 3 }, { tag: 'wood', count: 3 }])
  expect(taggedWith(things, ['castle', 'furniture']).map((it) => it.name)).toEqual(['Bench', 'Throne'])
  expect(tagsFor(things, ['furniture'])).toEqual([{ tag: 'furniture', count: 4 }, { tag: 'wood', count: 3 }, { tag: 'castle', count: 2 }])
})
test('houses and plants have groups of their own, and a file that is missing is named', () => {
  const like = (id: string, ...tags: string[]) => ({ ...BASE_ASSETS.find((it) => it.id === 'prop.crate')!, id, name: id, tags }) as PropAsset
  const own = new Catalog(BASE_ASSETS, [like('prop.cottage', 'building'), like('prop.fern', 'plant'), { ...like('prop.urn', 'stone'), missing: () => true }])
  const things = thingsToPlace({ content, catalog: own, story: null, level: 1 })
  const of = (key: string) => things.find((it) => it.key === `prop:${key}`)!
  expect([of('prop.cottage').group, of('prop.fern').group, of('prop.urn').group, of('prop.urn').extra, of('prop.cottage').extra]).toEqual(['Buildings', 'Plants', 'Things', 'no file', undefined])
  expect(things.filter((it) => !canCarry(it)).some((it) => it.tool.type === 'prop')).toBe(false)
})
test('to begin with, things are strewn as far apart as they need', () => {
  expect(gapFor([{ group: 'tree', height: 4, footprint: { blocks: 'movement', x: 0.3, y: 0.3 } }])).toBe(2.5)
  expect(gapFor([{ group: 'prop', footprint: { blocks: 'none', x: 0, y: 0 } }])).toBe(0.75)
  expect(gapFor([{ group: 'prop', footprint: { blocks: 'sight', x: 3, y: 2 } }, { group: 'prop', footprint: { blocks: 'movement', x: 0.4, y: 0.4 } }])).toBe(7.5)
})
