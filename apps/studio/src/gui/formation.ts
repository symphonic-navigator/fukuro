// What the page of the formation shows: the shapes, and who stands where in the one that is on.
import { groupsOf, placesIn } from '@fukuro/crpg'
import type { Hero, PageOf } from '@fukuro/game'
import { jump } from '../game/book.ts'
import { formationItems } from '../game/orders.ts'
import { content, type Studio } from '../studio.ts'

export function formationOf(studio: Studio, party: readonly Hero[]): PageOf<'formation'> {
  const [tale, desk] = [studio.tale!, studio.desk!]
  const { main, lone } = groupsOf(tale.game.world, content)
  // Whoever is on their own has a place all the same: the one they come back to.
  const order = [...(main?.members ?? []), ...lone.flatMap((group) => group.members)].filter((id) => party.some((it) => it.id === id))
  const places = placesIn(tale.formation, Math.max(0, order.length - 1))
  return {
    data: {
      shapes: formationItems(tale, desk).map(({ formation, name, on }) => ({ id: formation!, name, on })),
      people: order.map((id, i) => { const [back, side] = i === 0 ? [0, 0] : places[i - 1]!; return { id, name: tale.nameOf(id), leads: i === 0, alone: !main?.members.includes(id), back, side } }),
    },
    orders: { walkAs: (shape) => tale.form(shape), show: (who) => { jump(studio, 'hero', who) } },
  }
}
