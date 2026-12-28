// Dragging things from one place to another, in every window that shows some.
import { Carrier } from '@fukuro/ui'
import type { PointerEvent } from 'react'
import type { Desk, Held } from './desk.ts'

/** Every window that takes items puts a name on its places with `data-item-place` and says in `desk.itemPlaces` what may land there. */
const carriers = new WeakMap<Desk, Carrier<Held, string>>()
export function takeItem(desk: Desk, event: PointerEvent, held: Held): void {
  let carrier = carriers.get(desk)
  if (!carrier) {
    const made: Carrier<Held, string> = new Carrier(() => desk.hold(made.load?.thing ?? null), (element) => element?.closest<HTMLElement>('[data-item-place]')?.dataset['itemPlace'] ?? null)
    carriers.set(desk, (carrier = made))
  }
  carrier.press(event, held, held.from, (to, load) => desk.putDown(load.thing, to))
}
