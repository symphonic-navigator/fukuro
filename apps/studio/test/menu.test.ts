import { shapesOf } from '@fukuro/crpg'
import { wheelIndex } from '@fukuro/ui'
import { expect, test } from 'vitest'
import type { Studio } from '../src/studio.ts'
import { WHEEL_SIZE } from '../src/game/desk.ts'
import { formationWheel, heroPlaces, heroWheel, menuItems, orderWheel, pickWheel } from '../src/game/menu.ts'
import { addChapters } from '../src/game/book.ts'

const PARTS = [{ id: 'stars', page: { name: 'Stars', glyph: 'star', wheel: ['rounds', 'score'] } }, { id: 'camp', page: { name: 'Fire', glyph: 'flame' } }]
const DRINKS = [{ name: 'Potion of Haste', left: 1, shortcut: { kind: 'potion' } }, { name: 'Potion of Cure Light Wounds', left: 3, shortcut: { kind: 'potion' } }, { name: 'Scroll of Fly', left: 1, shortcut: { kind: 'device' } }]
function table(fighting: boolean, { parts = PARTS as unknown[], spells = true, preparing = true } = {}) {
  const tale = { fighting, roaming: !fighting, map: null, company: false, leader: null, sneaking: false, inRounds: false, armed: false, isSplit: false, formation: 'line', shapes: shapesOf({ march: { formation: 'line' } } as never) }
  const desk = {
    selected: 'a', party: ['a', 'b'], select(id: string) { desk.selected = id }, heroes: ['a', 'b'], spells: { isThere: spells }, preparing: { isThere: preparing, hasPage: preparing }, wheel: null as unknown, said: '', page: null as string | null, trail: [] as unknown[], bestiary: { isFoe: () => false },
    setWheel(wheel: unknown) { desk.wheel = wheel }, complain(words: string) { desk.said = words }, open(id: string) { desk.page = id },
  }
  return { parts, tale, desk, commander: { hit: null, kitOf: () => DRINKS }, session: { snapshot: { shown: { creatures: { a: { name: 'Ada' }, b: { name: 'Bo' } } } } } } as unknown as Studio
}
type Items = readonly ({ name: string; problem?: string | null | undefined } | null)[]
const said = (items: Items) => items.map((it) => it && `${it.name}${it.problem ? ` (${it.problem})` : ''}`)
/** With the pages of the game in the book. */
function within<T>(run: () => T, open = true): T {
  addChapters(PARTS as never, () => open)
  try { return run() } finally { addChapters([], () => true) }
}
test('the menu leads straight to eight pages, and none of them ever moves', () => {
  expect(said(menuItems(table(false, { parts: [] })))).toEqual(['Map', 'Journal', 'Hero', 'Gear', 'Skills', 'Spells', 'Preparations', 'Party'])
  expect(said(menuItems(table(false, { parts: [], spells: false, preparing: false }))).slice(5)).toEqual(['Spells (Nobody here prepares spells)', 'Preparations (Nobody can prepare anything)', 'Party'])
})
test('in a fight the journal and the pages of the hero stand where they do on the road', () => {
  const [road, fight] = [false, true].map((fighting) => said(menuItems(table(fighting, { parts: [] }))))
  expect(fight!.slice(1, 5)).toEqual(road!.slice(1, 5))
  expect(fight).toEqual(['Creature', 'Journal', 'Hero', 'Gear', 'Skills', 'Combat log', 'Find who acts', 'Score'])
})
test('the wheel of orders has the formation as one entry, and it leads to the shapes', () => {
  const studio = table(false, { parts: [] })
  const orders = orderWheel(studio)
  expect(said(orders)).toEqual(['Attack somebody', 'Sneak', 'Round by round', 'Split up', 'Formation', 'Get ready', 'Camp', 'Potions'])
  expect(orders).toHaveLength(WHEEL_SIZE)
  expect(orders[4]!.note).toBe('Now: Line')
  studio.desk!.setWheel({ kind: 'orders', picked: 4 })
  pickWheel(studio, 4)
  expect(studio.desk!.wheel).toEqual({ kind: 'formation', picked: null })
  expect(said(formationWheel(studio))).toEqual(['Wedge', 'Column', 'Line', 'Guard', null, null, null, 'Look at it'])
  pickWheel(studio, 7)
  expect([studio.desk!.wheel, studio.desk!.page]).toEqual([null, 'formation'])
})
test('a page of the game takes the place it asks for on either wheel, and all the others keep theirs', () => within(() => {
  expect(said(orderWheel(table(false)))).toEqual(['Attack somebody', 'Sneak', 'Stars', 'Split up', 'Formation', 'Get ready', 'Fire', 'Potions'])
  expect(said(menuItems(table(true))).at(-1)).toBe('Stars')
}))
test('a page of the game that is closed now says so', () => within(() => {
  expect(said(orderWheel(table(false)))[2]).toBe('Stars (Not now)')
}, false))

test('the potions stand last on the wheel of RT, on the road and in a fight, and lead to their page', () => {
  const road = table(false, { parts: [] })
  expect(orderWheel(road)[7]!.note).toBe('4 in the bag, for Ada')
  road.desk!.setWheel({ kind: 'orders', picked: 7 })
  pickWheel(road, 7)
  expect([road.desk!.wheel, road.desk!.page]).toEqual([null, 'potions'])
  const fight = table(true, { parts: [] })
  expect(heroWheel(fight).map((it) => it?.id ?? null)).toEqual(['a', 'b', null, null, null, null, null, 'potions'])
  fight.desk!.setWheel({ kind: 'party', picked: 7 })
  pickWheel(fight, 7)
  expect([fight.desk!.selected, fight.desk!.page]).toEqual(['a', 'potions'])
})
test('in a fight the same push as on the road finds the potions, however many heroes there are', () => {
  const push = { x: Math.sin((7 * Math.PI) / 4), y: -Math.cos((7 * Math.PI) / 4) }
  for (let count = 1; count <= 8; count++) {
    const places = heroPlaces({ party: Array.from({ length: count }, (_, i) => String(i)) })
    expect(places).toBe(Math.max(count + 1, WHEEL_SIZE))
    expect(wheelIndex(push, places)).toBe(places - 1)
  }
})
