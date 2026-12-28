// Items in words, and which of them go where.
import { nameOfItem } from '@fukuro/crpg'
import type { ItemSpec, Slot, SlotDef } from '@fukuro/rules'
import { slotsTaking } from '@fukuro/rules'
import { content } from '../studio.ts'

export const slotDef = (slot: Slot): SlotDef | undefined => content.slots.find((it) => it.id === `slot.${slot}`)
export const nameOfSlot = (slot: Slot): string => slotDef(slot)?.name ?? slot
export function fitsInto(item: string, slot: Slot): boolean {
  const { slot: kind, weapon } = content.item(item)
  return slotsTaking(content, kind).includes(slot) && !(slot === 'off-hand' && weapon?.hands === 'two')
}
export const itemsFor = (slot: Slot) => content.ofKind('item').filter((i) => fitsInto(i.id, slot)).sort((a, b) => (a.name < b.name ? -1 : 1))
export const describeItem = (spec: ItemSpec): string => nameOfItem(content, spec)
const inItems = new Set(content.ofKind('item').flatMap((i) => i.features.map((f) => f.split(':')[0]!)))
/** Properties made for weapons, and those that otherwise come with rings, belts and cloaks. */
export const PROPERTIES = content.ofKind('feature').filter((f) => f.kind === 'item-property' && !inItems.has(f.id))
export const ODD_PROPERTIES = content.ofKind('feature').filter((f) => f.kind === 'item-property' && inItems.has(f.id) && f.id !== 'feature.broken')
export const CREATURE_TYPES = [...new Set(content.ofKind('creature').flatMap((c) => [c.type, ...c.subtypes]))].sort()
