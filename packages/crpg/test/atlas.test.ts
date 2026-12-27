import { expect, test } from 'vitest'
import { loadRules } from '@fukuro/rules-data/node'
import { Atlas, drawPicture, drawText, groundOf, SceneSchema, storeysOf, type FootprintOf } from '../src/index.ts'

const content = loadRules()
const footprint: FootprintOf = (asset) => (asset.startsWith('wall') ? { blocks: 'sight', x: 0.5, y: 0.5 } : { blocks: 'none', x: 0, y: 0 })

const scene = SceneSchema.parse({
  name: 'Two floors', size: [14, 8], mood: 'night', 'ground-name': 'Yard',
  walls: [{ asset: 'wall.brick', from: [6.5, 0], to: [6.5, 8], thickness: 1 }],
  floors: [{ name: 'Loft', at: [3, 2], size: [6, 4], height: 10 }],
  stairs: [{ from: [1, 7], to: [1, 4], bottom: 0, top: 10 }],
  creatures: [
    { key: 'guard', monster: 'creature.orc', at: [3, 5], side: 'monsters' }, { key: 'up', monster: 'creature.goblin', at: [4, 1], height: 10, side: 'monsters' },
    { key: 'far', monster: 'creature.goblin', at: [12, 4], side: 'monsters' },
  ],
  places: [{ key: 'nest', means: ['shoot'], at: [4.5, 1.5], height: 10 }],
})
const atlas = () => new Atlas(scene, groundOf(scene, footprint), content, footprint)
const signs = (marks: { x: number; y: number; sign: string }[], x: number, y: number) => marks.find((m) => m.x === x && m.y === y)?.sign

test('a scene has floors, with names for the map', () => {
  expect(storeysOf(scene).map((s) => [s.name, s.height])).toEqual([['Yard', 0], ['Loft', 10]])
  const it = atlas()
  expect(it.squares(1).filter((s) => s.kind === 'free').length).toBeGreaterThanOrEqual(18)
  expect(it.squares(1).every((s) => s.height > 5)).toBe(true)
  expect(it.squares(0).find((s) => s.x === 6 && s.y === 3)?.kind).toBe('wall')
})
test('light, sight and rooms are what the engine makes of them', () => {
  const it = atlas()
  const light = it.overlay('light', { storey: 0 })
  // Moonlight outside, darkness under the loft.
  expect([signs(light, 10, 4), signs(light, 3, 1)]).toEqual(['-', '#'])
  expect(signs(it.overlay('light', { storey: 0, light: 'day' }), 10, 4)).toBe('+')
  const sight = it.overlay('sight', { storey: 0, of: 'far' })
  expect(signs(sight, 3, 5)).toBe('.')
  expect(sight.filter((m) => m.sign !== '.').every((m) => m.x > 6)).toBe(true)
  expect(it.overlay('places', { storey: 1 }).map((m) => [m.x, m.y])).toEqual([[4, 1]])
  expect(it.overlay('places', { storey: 0 })).toEqual([])
})
test('text and picture tell the same', () => {
  const it = atlas()
  const text = drawText(it, { storey: 1 })
  expect(text).toContain('Two floors: Loft, 10 ft.')
  expect(text).toMatch(/up at 4,1/)
  expect(text).not.toMatch(/guard at/)
  const picture = drawPicture(it, { storey: 1, overlay: 'places' })
  expect(picture).toContain('data-creature="up"')
  expect(picture).not.toContain('data-creature="guard"')
})
