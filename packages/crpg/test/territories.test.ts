// How dangerous a place is, and who says so.
import { expect, it } from 'vitest'
import { loadRules } from '@fukuro/rules-data/node'
import { Atlas, dangerGaps, groundOf, inspectScene, joined, placeKind, SceneSchema, sceneFaults } from '../src/index.ts'

const make = (more: object) => SceneSchema.parse({ name: 'x', size: [20, 10], ...more })
const box = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
const at = (scene: ReturnType<typeof make>, x: number, y: number) => { const { danger, from, territory } = placeKind(scene, { x, y }); return [danger, from, territory] }

it('a territory says how dangerous it is, and the smallest one counts', () => {
  const scene = make({ danger: 1, territories: [{ key: 'wood', danger: 3, tags: ['forest'], outline: box(0, 0, 10, 10) }, { key: 'den', danger: 5, outline: box(2, 2, 3, 3) }, { key: 'glade', tags: ['meadow'], outline: box(6, 6, 2, 2) }] })
  expect(at(scene, 9, 9)).toEqual([3, 'territory', 'wood'])
  expect(at(scene, 3, 3)).toEqual([5, 'territory', 'den'])
  // What the smaller one does not say, it takes from the larger one.
  expect(placeKind(scene, { x: 3, y: 3 }).tags).toEqual(['forest'])
  expect(at(scene, 7, 7)).toEqual([3, 'territory', 'glade'])
  expect(placeKind(scene, { x: 7, y: 7 }).tags).toEqual(['meadow'])
  // And in the end the scene says it.
  expect(at(scene, 15, 5)).toEqual([1, 'scene', null])
  expect(dangerGaps(scene)).toEqual([])
})
it('where nobody says anything, the lowest danger beside it counts', () => {
  // wood 4 | gap | moor 2 | gap without a neighbour but moor
  const scene = make({ territories: [{ key: 'wood', danger: 4, outline: box(0, 0, 5, 10) }, { key: 'moor', danger: 2, outline: box(8, 0, 4, 10) }, { key: 'marsh', outline: box(12, 0, 4, 10) }] })
  expect(at(scene, 6, 5)).toEqual([2, 'beside', null])
  expect(at(scene, 13, 5)).toEqual([2, 'beside', 'marsh'])
  // Beside it lies only the marsh, which says nothing either: so the next one further out.
  expect(at(scene, 18, 5)).toEqual([2, 'beside', null])
  expect(dangerGaps(scene).map((gap) => [gap.territory, gap.squares.length, gap.danger])).toEqual([[null, 30, 2], ['marsh', 40, 2], [null, 40, 2]])
})
it('safe is an answer too, and nothing at all is none', () => {
  expect(at(make({ territories: [{ key: 'chapel', danger: 0, outline: box(0, 0, 3, 3) }] }), 10, 5)).toEqual([0, 'beside', null])
  expect(at(make({}), 10, 5)).toEqual([null, null, null])
  expect(at(make({ danger: 2 }), 99, -4)).toEqual([2, 'scene', null])
})
it('across the seam of joined scenes', () => {
  const village = make({ size: [10, 10], danger: 1, tags: ['village'] })
  const wood = make({ size: [10, 10], territories: [{ key: 'deep', danger: 6, squares: ['9,9'] }] })
  const whole = joined(SceneSchema.parse({ name: 'All', size: [20, 10], regions: [{ scene: 'village', at: [0, 0] }, { scene: 'wood', at: [10, 0] }] }), (name) => (name === 'village' ? village : wood))
  expect(at(whole, 5, 5)).toEqual([1, 'territory', 'region 0 0'])
  expect(placeKind(whole, { x: 5, y: 5 }).tags).toEqual(['village'])
  expect(at(whole, 15, 5)).toEqual([1, 'beside', null])
  expect(at(whole, 19.5, 9.5)).toEqual([6, 'territory', 'deep'])
})
it('says what is wrong with it', () => {
  const scene = make({ territories: [{ key: 'a' }, { key: 'a', outline: [[0, 0], [1, 1]] }] })
  expect(sceneFaults(scene, groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })))).toEqual(['Territory "a" covers nothing. Give it "shapes", "squares" or an "outline".', 'Two territories have the key "a". Nobody would know which one is meant.', 'Territory "a": an outline needs at least three corners.'])
})
it('a gap where one can walk is a hint, and says what counts there', () => {
  const content = loadRules()
  const free = () => ({ blocks: 'none', x: 0, y: 0 }) as const
  const hints = (more: object) => { const scene = make(more); return inspectScene(new Atlas(scene, groundOf(scene, free), content, free)).filter((it) => it.code === 'no-danger').map((it) => [it.where, it.text]) }
  expect(hints({})).toEqual([])
  expect(hints({ danger: 1 })).toEqual([])
  expect(hints({ territories: [{ key: 'wood', danger: 4, outline: box(0, 0, 18, 10) }, { key: 'marsh', outline: box(18, 0, 2, 10) }] })).toEqual([['territories.marsh', 'The territory "marsh" does not say how dangerous it is, on 20 squares around 18,5. In the game the lowest danger beside it counts: 4.']])
  expect(hints({ territories: [{ key: 'marsh', tags: ['swamp'], outline: box(0, 0, 20, 10) }] })[0]![1]).toContain('Nobody beside it has said it either')
})
