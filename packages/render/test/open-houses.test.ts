import { expect, test } from 'vitest'
import { openHouses, outsideHouse, type HousePerson } from '../src/land/index.ts'

const inn = { at: [10, 10], size: [8, 6], turn: 0 } as const
const mira = (x: number, y: number, more: Partial<HousePerson> = {}): HousePerson => ({ x, y, leads: true, ours: true, ...more })
const friend = (x: number, y: number): HousePerson => ({ x, y, ours: true })
const low = (it: ReturnType<ReturnType<typeof openHouses<typeof inn>>>) => { const found = it.get(inn); return found && [...found.low].sort() }

test('a house is closed until one of the party is in it', () => {
  const open = openHouses([inn])
  expect(low(open([mira(10, 15)], 0))).toBeUndefined()
  expect(low(open([{ x: 10, y: 10 }, mira(10, 15)], 0)), 'the innkeeper does not count').toBeUndefined()
  expect(low(open([mira(10, 10)], 0))).toEqual(['front'])
  expect(low(openHouses([inn])([mira(10, 15), friend(10, 10)], 0))).toEqual(['front'])
})
test('it does not close on the doorstep, nor while a friend is still in there, and then it does', () => {
  const open = openHouses([inn])
  open([mira(10, 12), friend(10, 11)], 0)
  expect(low(open([mira(10, 20), friend(10, 12)], 0))).toEqual(['front'])
  expect(low(open([mira(10, 20), friend(10, 14)], 0))).toEqual(['front'])
  expect(low(open([mira(10, 20), friend(10, 15)], 0))).toBeUndefined()
  expect(low(open([mira(10, 20), friend(10, 14)], 0)), 'passing by outside opens nothing').toBeUndefined()
})
test('walking about in it changes nothing, only turning the camera does', () => {
  const open = openHouses([inn])
  for (const [x, y] of [[10, 10], [6.3, 12.5], [13.7, 7.4], [6.3, 7.4]] as const) expect(low(open([mira(x, y)], 0.1))).toEqual(['front'])
  expect(low(open([mira(10, 10)], 0.35)), 'a second wall goes down at once').toEqual(['front', 'right'])
  expect(low(open([mira(10, 10)], 0.2)), 'and does not come up again for a little').toEqual(['front', 'right'])
  expect(low(open([mira(10, 10)], Math.PI / 2))).toEqual(['right'])
  expect(low(open([mira(10, 10)], Math.PI))).toEqual(['back'])
})
test('a house that stands askew', () => {
  const askew = { ...inn, turn: Math.PI / 2 }
  // Its front looks toward the smaller x now.
  expect([...openHouses([askew])([mira(10, 10)], -Math.PI / 2).get(askew)!.low]).toEqual(['front'])
  expect(outsideHouse(askew, 10, 13.5)).toBeCloseTo(-0.5)
  expect(outsideHouse(askew, 13.5, 10)).toBeCloseTo(0.5)
})
test('whoever it hides is seen through it: both the wall before them and the one behind the house', () => {
  const open = openHouses([inn])
  const hides = () => true
  expect(low(open([mira(10, 5)], 0, hides))).toEqual(['back', 'front'])
  expect(low(open([mira(10, 5)], 0, () => false))).toBeUndefined()
})
test('the floor one stands on is the one that is looked at', () => {
  const tower = { ...inn, floors: [0, 2, 4] }
  const open = openHouses([tower])
  const storey = (up: number) => open([mira(10, 10, { up })], 0).get(tower)!.storey
  expect([0, 1.2, 1.7, 2, 4.3].map(storey)).toEqual([0, 0, 1, 1, 2])
  expect(openHouses([inn])([mira(10, 10, { up: 3 })], 0).get(inn)!.storey).toBe(0)
})
