// Dragging skills with the mouse ends in the same place as taking and laying down with a controller: on the desk.
import { bundle, type Ability, type BarPlace, type What } from '@fukuro/crpg'
import { Carrier } from '@fukuro/ui'
import type { Desk } from './desk.ts'

/** `join`: on the small plus above a place, which puts things together. */
export interface Landing extends BarPlace { join?: boolean }
export const nameOfPlace = ({ slot, i }: BarPlace): string => (i === undefined ? `${slot}` : `${slot} ${i}`)
export function placeNamed(name: string | undefined): BarPlace | null {
  const [slot, i] = (name || 'x').split(' ').map(Number)
  return Number.isNaN(slot) ? null : { slot: slot!, ...(i === undefined ? {} : { i }) }
}
const placeAt = (element: Element | null): Landing | null => {
  const at = placeNamed(element?.closest<HTMLElement>('[data-place]')?.dataset['place'])
  return at && { ...at, join: element!.closest('[data-join]') !== null }
}
const carriers = new WeakMap<Desk, Carrier<What, BarPlace>>()
export function carrierOf(desk: Desk): Carrier<What, BarPlace> {
  let carrier = carriers.get(desk)
  if (!carrier) {
    const made: Carrier<What, BarPlace> = new Carrier<What, BarPlace>(() => { if (made.load) desk.take(made.load.thing, made.load.from) }, placeAt)
    carriers.set(desk, (carrier = made))
  }
  return carrier
}
/** Where something dragged lands: in a place, together with what lies there, or outside, which takes it off the bar. */
export const landOn = (desk: Desk) => (to: Landing | null): void => {
  if (!to) desk.dropOutside()
  else if (to.join) desk.together({ slot: to.slot, i: to.i })
  else desk.layDown({ slot: to.slot, i: to.i })
}
/** What a drag from the book takes along. */
export const dragged = (marked: Ability[], ability: Ability): What => (marked.includes(ability) ? bundle(marked.map((a) => a.shortcut)) : null) ?? ability.shortcut
