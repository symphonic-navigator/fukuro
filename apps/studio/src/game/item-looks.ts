// Which picture stands for which item, what magic shows on it, and how good it looks.
import type { Content, Slot } from '@fukuro/rules'
import { AURAS, hasPicture, ITEM_ART, type AuraName, type GlyphName, type ItemArtName, type Quality } from '@fukuro/ui'
import type { ItemLike } from './desk.ts'
import { shapeOf } from './looks.ts'
import { symbolOfAction } from './symbols.ts'

/** Pictures for weapons nobody has drawn, by the shape the figures hold. */
const SHAPES: Record<string, ItemArtName> = { sword: 'longsword', axe: 'battleaxe', hammer: 'warhammer', mace: 'heavy-mace', staff: 'quarterstaff', bow: 'longbow', crossbow: 'light-crossbow' }
const ARMOR: Record<string, ItemArtName> = { light: 'leather', medium: 'chainmail', heavy: 'full-plate', shield: 'light-shield' }
const PLACES: Record<string, ItemArtName> = { head: 'helmet', neck: 'amulet-of-natural-armor', cloak: 'cloak-of-resistance', belt: 'belt-of-constitution', hands: 'gloves', feet: 'boots-of-striding', ring: 'ring-of-protection' }
const nameIn = (base: string) => base.slice('item.'.length)
const known = (name: string): name is ItemArtName => Object.hasOwn(ITEM_ART, name) || hasPicture('items', name)

/** Every item has a picture: its own if there is one with its name, ours or one of the game, otherwise the closest that fits. */
export function artOf(base: string, content: Content): ItemArtName {
  const name = nameIn(base)
  if (known(name)) return name
  if (!content.has(base)) return 'bag'
  const item = content.item(base)
  if (item.weapon) { const shape = shapeOf(base, content); return SHAPES[shape] ?? (known(shape) ? shape : 'longsword') }
  if (item.armor) return ARMOR[item.armor.kind]!
  if (item.tags.includes('scroll')) return 'scroll'
  if (item.tags.includes('wand')) return 'wand'
  if (item.tags.includes('potion')) {
    // A drink of a game looks like one of ours that does the same.
    const same = item.use && content.ofKind('item').find((other) => other.use === item.use && known(nameIn(other.id)))
    return same ? nameIn(same.id) as ItemArtName : 'potion-of-invisibility'
  }
  if (item.fits) return 'brass-key'
  return PLACES[item.slot] ?? 'bag'
}
/** A scroll or a wand carries the sign of its spell, so that nobody has to read what lies in the bag. */
export function signOf(base: string, content: Content): GlyphName | null {
  const item = content.has(base) ? content.item(base) : null
  return item?.aims && item.use ? symbolOfAction(content.action(item.use)).glyph : null
}
const nameOf = (property: string) => property.replace(/^feature\.|:.*$/g, '')
export function auraOf({ properties = [], enhancement = 0 }: ItemLike): AuraName | null {
  return properties.map(nameOf).find((p): p is AuraName => p in AURAS) ?? (enhancement > 0 ? 'magic' : null)
}
export function qualityOf(item: ItemLike, content: Content): Quality {
  const features = content.has(item.base) ? content.item(item.base).features : []
  const all = [...features, ...(item.properties ?? [])].map(nameOf)
  if (all.includes('broken')) return 'broken'
  const power = (item.enhancement ?? 0) + (item.properties?.length ?? 0)
  return power >= 3 ? 'great' : power > 0 || features.length > 0 ? 'magic' : item.masterwork ? 'fine' : 'plain'
}
/** What an empty place looks like. */
export const PLACE_GLYPHS: Record<Slot, GlyphName> = {
  'main-hand': 'sword', 'off-hand': 'shield', armor: 'armor', head: 'head', neck: 'necklace', cloak: 'cloak', belt: 'belt', hands: 'glove', feet: 'step', 'ring-1': 'ring', 'ring-2': 'ring',
}
