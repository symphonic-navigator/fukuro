import { shapesOf } from '@fukuro/crpg'
import { FORMATIONS } from '@fukuro/crpg'
import { expect, test } from 'vitest'
import { aloneItem, formationItems, orderItems } from '../src/game/orders.ts'
import type { Tale } from '../src/story/tale.ts'

/** A story as far as orders know it. */
function told({ roaming = true } = {}) {
  const tale = {
    roaming, leader: 'ada', sneaking: false, inRounds: false, armed: false, formation: 'wedge', shapes: shapesOf({ march: { formation: 'wedge' } } as never), alone: [] as string[], get isSplit(): boolean { return tale.alone.length > 0 },
    nameOf: (id: string) => id, isAlone: (id: string) => tale.alone.includes(id),
    arm: () => { tale.armed = !tale.armed }, sneak: () => { tale.sneaking = !tale.sneaking }, setRounds: () => { tale.inRounds = !tale.inRounds },
    split: () => { tale.alone = tale.isSplit ? [] : ['ada', 'bo'] }, stay: (id: string, on: boolean) => { tale.alone = on ? [id] : [] }, form: (shape: string) => { tale.formation = shape },
  }
  return tale
}
const wheel = (tale: ReturnType<typeof told>, party = ['ada', 'bo']) => orderItems(tale as unknown as Tale, { party, heroes: party })

test('the orders keep their order, whatever is on', () => {
  const tale = told()
  const places = wheel(tale).map((it) => it.id)
  expect(places).toEqual(['attack', 'sneak', 'rounds', 'split'])
  for (const it of wheel(tale)) it.run()
  expect(wheel(tale).map((it) => it.id)).toEqual(places)
  expect(wheel(told({ roaming: false }), ['ada']).map((it) => it.id)).toEqual(places)
})
test('an order lights up while it holds, and says how to take it back', () => {
  const tale = told()
  const lit = () => wheel(tale).filter((it) => it.on).map((it) => it.name)
  expect(lit()).toEqual([])
  wheel(tale).find((it) => it.id === 'sneak')!.run()
  wheel(tale).find((it) => it.id === 'split')!.run()
  expect(lit()).toEqual(['Walk upright', 'All together again'])
  wheel(tale).find((it) => it.id === 'split')!.run()
  expect(lit()).toEqual(['Walk upright'])
})
test('the shapes are a list of their own, and the one that is on says so', () => {
  const tale = told()
  const shapes = (party = ['ada', 'bo']) => formationItems(tale as unknown as Tale, { party })
  expect(shapes().map((it) => it.formation)).toEqual(Object.keys(FORMATIONS))
  shapes().find((it) => it.formation === 'column')!.run()
  expect(shapes().filter((it) => it.on).map((it) => it.name)).toEqual(['Column'])
  expect(shapes(['ada'])[0]!.problem).toBe('Nobody else is here')
})
test('one of them can go alone, and go back to the others', () => {
  const tale = told()
  const item = () => aloneItem(tale as unknown as Tale, { heroes: ['ada', 'bo'] })
  expect([item().name, item().on, item().problem]).toEqual(['ada goes alone', false, null])
  item().run()
  expect([item().name, item().on, tale.alone]).toEqual(['ada joins the others', true, ['ada']])
  expect(wheel(tale).find((it) => it.id === 'sneak')!.note).toBe('ada alone on tiptoe, at half the pace')
  item().run()
  expect(tale.alone).toEqual([])
  expect(aloneItem(tale as unknown as Tale, { heroes: ['ada'] }).problem).toBe('Nobody else is here')
})
test('whoever is alone has nobody to part from, but can sneak', () => {
  expect(wheel(told(), ['ada']).filter((it) => it.problem === null).map((it) => it.id)).toEqual(['attack', 'sneak', 'rounds'])
  expect(wheel(told({ roaming: false })).every((it) => it.problem === 'Not now')).toBe(true)
})
