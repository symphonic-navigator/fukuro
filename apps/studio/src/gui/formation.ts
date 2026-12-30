// What the page of the formation shows: the shapes, and who stands where in the one that is on.
import { groupsOf, lineup, OWN_SHAPES, REACH_OF_SHAPE, standing } from '@fukuro/crpg'
import type { Hero, PageOf } from '@fukuro/game'
import { jump } from '../game/book.ts'
import { formationItems } from '../game/orders.ts'
import { content, type Studio } from '../studio.ts'

export function formationOf(studio: Studio, party: readonly Hero[]): PageOf<'formation'> {
  const [tale, desk] = [studio.tale!, studio.desk!]
  const { world } = tale.game
  // Whoever is on their own has a place all the same: the one they come back to.
  const order = lineup(world, content)
  const places = standing(world, order)
  const together = groupsOf(world, content).main?.members ?? []
  const items = formationItems(tale, desk)
  return {
    data: {
      shapes: items.map(({ formation, name, on, own }) => ({ id: formation!, name, on, own: own === true })),
      people: order.flatMap((id, i) => (party.some((it) => it.id === id) ? [{ id, name: tale.nameOf(id), leads: i === 0, alone: !together.includes(id), back: places[i]![0], side: places[i]![1] }] : [])),
      reach: REACH_OF_SHAPE, room: OWN_SHAPES - items.filter((it) => it.own).length,
    },
    orders: { walkAs: (shape) => tale.form(shape), show: (who) => { jump(studio, 'hero', who) }, put: (who, back, side) => tale.putAt(who, back, side), copy: () => tale.copyShape(), drop: (shape) => tale.dropShape(shape) },
  }
}
