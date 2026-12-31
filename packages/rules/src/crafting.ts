// Things made out of spells, such as scrolls. Which feature it takes stands in the item: `madeWith`.
import { castable, useSlot } from './actions.ts'
import { addItem, spellbooks } from './build.ts'
import { container, placeFor, worthOf } from './containers.ts'
import type { Item } from './schema.ts'
import { BAG } from './state.ts'
import type { World } from './world.ts'

export interface Craft { book: string; spell: string; /** Of the slot. */ level: number; item: string }
/** What it costs to make one, in copper pieces: half of what it is worth. */
export const makingCost = (w: World, item: string): number => Math.ceil((worthOf(w.content, { item }) ?? 0) / 2)
/** What somebody knows how to make out of a spell, whether it is ready or not. */
export const makeable = (w: World, id: string, spell: string): Item[] => w.content.ofKind('item').filter((it) => it.use === spell && it.madeWith !== undefined && w.has(id, it.madeWith))
const sharesPurse = (w: World, id: string): boolean => w.state.party.some((it) => it.creature === id)

/** Why somebody cannot make it now, or null. */
export function makingProblem(w: World, id: string, { book, spell, level, item }: Craft): string | null {
  const definition = w.content.has(item) ? w.content.item(item) : null
  if (!definition?.madeWith || !definition.use) return 'is nothing that is made out of a spell'
  if (definition.use !== spell) return 'holds another spell'
  if (!w.has(id, definition.madeWith)) return `needs ${w.content.feature(definition.madeWith).name}`
  const option = castable(w, id).find((it) => it.book === book && it.spell === spell && it.level === level)
  if (!option) return 'does not have this spell ready'
  if (option.left - (option.lent ?? 0) < 1) return 'no such spell left today'
  const needs = definition.useLevel ?? 1
  if (option.casterLevel < needs) return `needs a caster of level ${needs}`
  if (!sharesPurse(w, id)) return 'has no purse'
  return makingCost(w, item) > (w.state.containers[BAG]?.money ?? 0) ? 'costs more than the purse holds' : null
}
export function makeItem(w: World, id: string, { book, spell, level, item }: Craft): void {
  w.mustWrite('make')
  const paid = makingCost(w, item)
  container(w, BAG).money -= paid
  useSlot(w, id, spellbooks(w, id).find((it) => it.id === book)!, spell, level)
  const made = addItem(w, { item }, placeFor(w, id))
  w.log({ type: 'made', who: id, item: made, base: item, name: w.content.item(item).name, spell, paid })
}
