// Items in words, and which of them go where.
import type { ItemSpec, Slot } from '@fukuro/rules'
import { content } from '../studio.ts'

export const SLOT_NAMES: Record<Slot, string> = {
  'main-hand': 'Main hand', 'off-hand': 'Off hand', armor: 'Armor', head: 'Head', neck: 'Neck', cloak: 'Cloak', belt: 'Belt', hands: 'Hands', feet: 'Feet', 'ring-1': 'Ring', 'ring-2': 'Ring',
}
export function fitsInto(item: string, slot: Slot): boolean {
  const { slot: kind, weapon } = content.item(item)
  if (kind === 'weapon') return slot === 'main-hand' || (slot === 'off-hand' && weapon!.hands !== 'two')
  if (kind === 'shield') return slot === 'off-hand'
  if (kind === 'ring') return slot === 'ring-1' || slot === 'ring-2'
  return kind === slot
}
export const itemsFor = (slot: Slot) => content.ofKind('item').filter((i) => fitsInto(i.id, slot)).sort((a, b) => (a.name < b.name ? -1 : 1))
export function describeItem(spec: ItemSpec): string {
  if (spec.name) return spec.name
  const words = (spec.properties ?? []).map((p) => { const [id, choice] = p.split(':'); return content.feature(id!).name + (choice ? ` (${choice})` : '') })
  return [spec.enhancement ? `+${spec.enhancement}` : spec.masterwork ? 'Masterwork' : '', ...words, content.item(spec.item).name].filter(Boolean).join(' ')
}
const inItems = new Set(content.ofKind('item').flatMap((i) => i.features.map((f) => f.split(':')[0]!)))
/** Properties made for weapons, and those that otherwise come with rings, belts and cloaks. */
export const PROPERTIES = content.ofKind('feature').filter((f) => f.kind === 'item-property' && !inItems.has(f.id))
export const ODD_PROPERTIES = content.ofKind('feature').filter((f) => f.kind === 'item-property' && inItems.has(f.id) && f.id !== 'feature.broken')
export const CREATURE_TYPES = [...new Set(content.ofKind('creature').flatMap((c) => [c.type, ...c.subtypes]))].sort()
