import { FORMATIONS } from '@fukuro/crpg'
import { expect, test } from 'vitest'
import { WHEEL_SIZE } from '../src/game/desk.ts'
import { orderItems } from '../src/game/orders.ts'
import type { Tale } from '../src/story/tale.ts'

/** A story as far as orders know it. */
function told({ roaming = true } = {}) {
  const tale = {
    roaming, leader: 'ada', sneaking: false, inRounds: false, armed: false, formation: 'wedge', alone: [] as string[],
    nameOf: (id: string) => id, isAlone: (id: string) => tale.alone.includes(id),
    arm: () => { tale.armed = !tale.armed }, sneak: () => { tale.sneaking = !tale.sneaking }, setRounds: () => { tale.inRounds = !tale.inRounds },
    stay: (id: string, on: boolean) => { tale.alone = on ? [id] : [] }, form: (shape: string) => { tale.formation = shape },
  }
  return tale
}
const wheel = (tale: ReturnType<typeof told>, party = ['ada', 'bo']) => orderItems(tale as unknown as Tale, { party })

test('the orders fill the wheel, and none of them ever moves', () => {
  const tale = told()
  const places = wheel(tale).map((it) => it.id)
  expect(places).toEqual(['attack', 'sneak', 'rounds', 'wait', ...Object.keys(FORMATIONS)])
  expect(places).toHaveLength(WHEEL_SIZE)
  for (const it of wheel(tale)) it.run()
  expect(wheel(tale).map((it) => it.id)).toEqual(places)
  expect(wheel(told({ roaming: false }), ['ada']).map((it) => it.id)).toEqual(places)
})
test('an order lights up while it holds, and says how to take it back', () => {
  const tale = told()
  const lit = () => wheel(tale).filter((it) => it.on).map((it) => it.name)
  expect(lit()).toEqual(['Wedge'])
  wheel(tale).find((it) => it.id === 'sneak')!.run()
  wheel(tale).find((it) => it.id === 'wait')!.run()
  wheel(tale).find((it) => it.id === 'column')!.run()
  expect(lit()).toEqual(['Walk upright', 'Come along again', 'Column'])
  wheel(tale).find((it) => it.id === 'wait')!.run()
  expect(lit()).toEqual(['Walk upright', 'Column'])
})
test('whoever is alone has nobody to wait for, but can sneak', () => {
  expect(wheel(told(), ['ada']).filter((it) => it.problem === null).map((it) => it.id)).toEqual(['attack', 'sneak', 'rounds'])
  expect(wheel(told({ roaming: false })).every((it) => it.problem === 'Not now')).toBe(true)
})
