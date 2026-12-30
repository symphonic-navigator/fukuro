import type { MapSpot, PlayerMap, QuestGoal } from '@fukuro/crpg'
import { expect, test } from 'vitest'
import { Atlas, CLOSEST, marksOf } from '../src/story/atlas.ts'

const spot = (kind: MapSpot['kind'], key: string, x: number, y: number): MapSpot => ({ kind, key, name: key, at: { x, y, layer: 0 } })
const goal = (quest: string, x: number, y: number, layer = 0): QuestGoal => ({ quest, main: false, objective: `${quest}-it`, text: 'Do it', name: 'There', at: { x, y, layer }, who: null, passage: null })
const map = (size: [number, number] = [40, 20]): PlayerMap => ({ size, here: 0, floors: [
  { name: 'Ground', height: 0, squares: [], hidden: [], spots: [spot('hero', 'mira', 3, 3), spot('landmark', 'well', 20, 10), spot('person', 'host', 30, 10), spot('passage', 'gate', 39, 10), spot('object', 'chest', 21, 10)] },
  { name: 'Above', height: 10, squares: [], hidden: [], spots: [] },
] })
const open = (goals: QuestGoal[] = [], size?: [number, number]) => new Atlas(map(size), marksOf(map(size), goals, (at) => at.layer), { x: 3, y: 3 }, () => {})

test('a goal takes the place of whoever is there, but not of the heroes', () => {
  const [ground, above] = marksOf(map(), [goal('q', 30, 10), goal('q', 3, 3), goal('r', 5, 5, 1)], (at) => at.layer)
  expect(ground!.map((m) => [m.kind, m.name])).toEqual([['hero', 'mira'], ['landmark', 'well'], ['passage', 'gate'], ['object', 'chest'], ['goal', 'There'], ['goal', 'There']])
  expect(above!.map((m) => m.quest)).toEqual(['r'])
})
test('two marks of the same name beside each other are one: the thing makes way for its sign, and the sign for the way out', () => {
  const named = (name: string, ...it: Parameters<typeof spot>) => ({ ...spot(...it), name })
  const names = (...spots: MapSpot[]) => marksOf({ ...map(), floors: [{ name: 'Ground', height: 0, squares: [], hidden: [], spots }] }, [], () => 0)[0]!.map((m) => m.kind)
  expect(names(named('Gate', 'object', 'gate', 30, 9), named('Gate', 'landmark', 'the-gate', 30, 8))).toEqual(['landmark'])
  expect(names(named('Gate', 'landmark', 'the-gate', 30, 8), named('Gate', 'passage', 'out', 31, 8))).toEqual(['passage'])
  expect(names(named('Chest', 'object', 'a', 30, 9), named('Chest', 'object', 'b', 30, 8), named('Chest', 'landmark', 'c', 5, 5))).toHaveLength(3)
})
test('a small map opens as a whole, a large one around the leader, but not past its edge', () => {
  expect(open().view).toEqual({ x: 20, y: 10, zoom: 1 })
  expect(open([], [288, 100]).view).toEqual({ x: 36, y: 12.5, zoom: 4 })
  const wide = open()
  wide.fit(80, 20)
  wide.pan(5, 5)
  expect(wide.view).toEqual({ x: 20, y: 10, zoom: 1 })
})
test('stepping through the marks begins with the one closest to the pointer and goes outward', () => {
  const atlas = open()
  const names = [1, 1, 1, 1, -1].map((way) => { atlas.step(way as 1 | -1); return atlas.chosen!.name })
  expect(names).toEqual(['well', 'host', 'gate', 'well', 'gate'])
  expect(atlas.pointer).toEqual({ x: 39, y: 10 })
  // After looking somewhere else it begins anew from there.
  atlas.move(-8, 0)
  expect(atlas.chosen!.name).toBe('host')
  atlas.step(1)
  expect(atlas.chosen!.name).toBe('gate')
})
test('the pointer picks a mark beside it, or the place itself, and stays on the map', () => {
  const atlas = open()
  atlas.move(18, 7)
  expect(atlas.chosen?.name).toBe('well')
  atlas.move(-14, -100)
  expect([atlas.chosen, atlas.place]).toEqual([null, { x: 7, y: 0 }])
})
test('the view comes along with the pointer once one has come closer', () => {
  const atlas = open()
  atlas.zoomBy(4, atlas.pointer)
  expect(atlas.view).toEqual({ x: 7.25, y: 4.75, zoom: 4 })
  atlas.move(15, 0)
  expect(atlas.view.x).toBeCloseTo(18 - 3.2)
})
test('coming closer keeps what the mouse is on where it is, and ends somewhere', () => {
  const atlas = open()
  atlas.zoomBy(2, { x: 30, y: 10 })
  expect(atlas.view).toEqual({ x: 25, y: 10, zoom: 2 })
  atlas.zoomBy(100)
  expect(atlas.view.zoom).toBe(CLOSEST)
  atlas.zoomBy(0.001)
  expect(atlas.view).toEqual({ x: 20, y: 10, zoom: 1 })
})
test('a quest is found on whatever floor it leads to', () => {
  const atlas = open([goal('r', 5, 5, 1)])
  atlas.show('nothing')
  expect(atlas.floor).toBe(0)
  atlas.show('r')
  expect([atlas.floor, atlas.chosen!.quest, atlas.pointer]).toEqual([1, 'r', { x: 5, y: 5 }])
  atlas.climb(-1)
  expect([atlas.floor, atlas.chosen]).toEqual([0, null])
})
test('a waypoint stands beside whatever is there, and picked marks stay picked when the marks change', () => {
  const pin = { id: 'pin:1', at: { x: 20, y: 10, layer: 0 }, before: null }
  const [plain, pinned] = [marksOf(map(), [], (at) => at.layer), marksOf(map(), [], (at) => at.layer, [pin])]
  const atlas = new Atlas(map(), plain, { x: 3, y: 3 }, () => {})
  atlas.show('pin:1')
  expect(atlas.chosen).toBeNull()
  atlas.renew(pinned, 'pin:1')
  expect(atlas.chosen).toMatchObject({ kind: 'pin', name: 'Waypoint 1' })
  expect(atlas.stops.map((m) => m.name)).toContain('well')
  // It is gone, and what one looks at is the place where it was.
  atlas.renew(plain)
  expect([atlas.chosen, atlas.place]).toEqual([null, { x: 20, y: 10 }])
  atlas.choose(atlas.marks.find((m) => m.name === 'host')!)
  atlas.renew(pinned)
  expect(atlas.chosen!.name).toBe('host')
})
