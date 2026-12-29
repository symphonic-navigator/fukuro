// The map of a fight is handed on from state to state and never changed in place. What is worked out about it stays good that long.
import { expect, it } from 'vitest'
import { copyState, movesOf, optionsFor, space, type BattleMap } from '../src/index.ts'
import { openField } from '../src/testing.ts'
import { soldier, table } from './fixtures.ts'

const fight = (map: BattleMap = openField(10, 8)) => {
  const t = table()
  const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
  t.fight({ [mira]: [1, 1], [brute]: [8, 6] }, map).turnOf(mira)
  return { t, mira, brute }
}

it('a copy of the state has the same map, and everything else for itself', () => {
  const { t, mira } = fight()
  const copy = copyState(t.state)
  expect(copy.encounter!.map).toBe(t.state.encounter!.map)
  copy.encounter!.positions[mira]!.x = 5
  copy.creatures[mira]!.name = 'Other'
  expect(t.state.encounter!.positions[mira]!.x).toBe(1)
  expect(t.state.creatures[mira]!.name).toBe('Mira')
})
it('whoever changes the map in place hears of it', () => {
  const { t } = fight()
  expect(() => t.edit((w) => { w.state.encounter!.map.walls.push('3,3') })).toThrow(TypeError)
  expect(() => t.edit((w) => { w.state.encounter!.map.walls = [] })).toThrow(TypeError)
})
it('a new map has new ways', () => {
  const { t, mira } = fight()
  const wall = Array.from({ length: 8 }, (_, y) => `3,${y}`)
  const beyond = () => t.look((w) => space.reachable(w, mira, 30)).has('4,1')
  expect(beyond()).toBe(true)
  t.edit((w) => { w.state.encounter!.map = { ...w.state.encounter!.map, walls: wall } })
  expect(beyond()).toBe(false)
  t.edit((w) => { w.state.encounter!.map = { ...w.state.encounter!.map, walls: wall.slice(1) } })
  expect(beyond()).toBe(true)
})
it('a map that does not begin at 0,0 finds the same squares near and far', () => {
  const map: BattleMap = { ...openField(12, 9), origin: [20, 30], heights: { '24,33,1': 10 } }
  const near = [...space.floorsNear(map, [{ x: 24, y: 33, layer: 0 }], 15)]
  const all = [...space.allFloors(map)]
  expect(all).toHaveLength(12 * 9 + 1)
  // Three squares to each side, and the floor above the middle.
  expect(near).toHaveLength(7 * 7 + 1)
  expect(near).toEqual(all.filter((p) => Math.abs(p.x - 24) <= 3 && Math.abs(p.y - 33) <= 3))
})
it('walks alone are the walks among all options', () => {
  const { t, mira } = fight()
  expect(t.look((w) => movesOf(w, mira))).toEqual(t.look((w) => optionsFor(w, mira)).moves)
})
