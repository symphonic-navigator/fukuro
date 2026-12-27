// Dragging skills with the mouse ends in the same place as taking and putting with a controller: on the desk.
import type { Shortcut } from '@fukuro/crpg'
import { Carrier } from '@fukuro/ui'
import type { Desk } from './desk.ts'

const carriers = new WeakMap<Desk, Carrier<Shortcut>>()
export function carrierOf(desk: Desk): Carrier<Shortcut> {
  let carrier = carriers.get(desk)
  if (!carrier) {
    const made: Carrier<Shortcut> = new Carrier(() => { if (made.load) desk.take(made.load.thing, made.load.from); else if (desk.carried) desk.lay(null) })
    carriers.set(desk, (carrier = made))
  }
  return carrier
}
/** Where something dragged lands: in a slot, or outside, which empties the slot it came from. */
export const landOn = (desk: Desk) => (slot: number | null, load: { thing: Shortcut; from: number | null }): void => {
  if (slot !== null) desk.put(slot, load.thing, load.from)
  else if (load.from !== null) desk.clear(load.from)
}
