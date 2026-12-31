// Things ready to be shown: the tile, the card with a comparison, and which kinds of them show. For the bag, a chest and a shop.
// A thing is described by what it is, so goods on a shelf that nobody owns yet work as well as the sword in a hand.
import { CATEGORIES, differences, measures, nameOfItem, SORTS, tryOn, without, type Category, type Difference, type Sort } from '@fukuro/crpg'
import type { Sifting, SiftingOrders, Thing, ThingPicture, ThingSheet } from '@fukuro/game'
import type { Content, GameState, Item, ItemState } from '@fukuro/rules'
import type { GlyphName } from '@fukuro/ui'
import type { ItemLike } from '../game/desk.ts'
import { artOf, auraOf, qualityOf, signOf } from '../game/item-looks.ts'
import { nextKind, nextSort } from '../story/goods.ts'

/** What does not change until something is done is worked out once. */
const known = new WeakMap<GameState, Map<string, unknown>>()
export function once<T>(state: GameState, key: string, make: () => T): T {
  let all = known.get(state)
  if (!all) known.set(state, (all = new Map()))
  if (!all.has(key)) all.set(key, make())
  return all.get(key) as T
}
export const likeOf = ({ base, name, enhancement, masterwork, properties, charges }: ItemState): ItemLike => ({ base, name, enhancement, masterwork, properties, charges })
const specOf = ({ base, name, enhancement, masterwork, properties, charges }: ItemLike) => ({ item: base, ...(name ? { name } : {}), ...(enhancement ? { enhancement } : {}), ...(masterwork ? { masterwork } : {}), ...(properties?.length ? { properties } : {}), ...(charges === undefined ? {} : { charges }) })
export const nameOfThing = (item: ItemLike, content: Content): string => nameOfItem(content, specOf(item))
export const pictureOfThing = (item: ItemLike, content: Content): ThingPicture => ({ art: artOf(item.base, content), aura: auraOf(item), sign: signOf(item.base, content), quality: qualityOf(item, content) })
/** Money, beside things. */
export const COINS: ThingPicture = { art: 'coins', aura: null, sign: null, quality: 'plain' }
/** A thing as a tile. What can be done with it is said by whoever shows it. */
export const thingOf = (item: ItemLike, content: Content, more: Pick<Thing, 'id'> & Partial<Thing>): Thing => ({
  base: item.base, name: nameOfThing(item, content), kind: 'other', count: 1, picture: pictureOfThing(item, content), corner: item.enhancement ? `+${item.enhancement}` : (item.charges ?? content.item(item.base).charges)?.toString() ?? null,
  deed: '', problem: null, marked: false, forSale: false, isNew: false, quest: more.kind === 'quest', out: false, ready: null, ...more,
})
export const nameOfSlot = (slot: string, content: Content): string => content.slots.find((it) => it.id === `slot.${slot}`)?.name ?? slot
export const pounds = (n: number): string => `${Math.round(n * 10) / 10}`

// ---- in words ----

const HANDS = { light: 'light', one: 'one-handed', two: 'two-handed' }
const ARMORS = { light: 'Light armor', medium: 'Medium armor', heavy: 'Heavy armor', shield: 'Shield' }
function lineOf(item: Item, content: Content): string {
  if (item.weapon) return `${item.weapon.training === 'exotic' ? 'Exotic' : item.weapon.training === 'martial' ? 'Martial' : 'Simple'} ${HANDS[item.weapon.hands]} weapon`
  if (item.armor) return ARMORS[item.armor.kind]
  if (item.slot !== 'none') return content.slots.some((it) => it.id === `slot.${item.slot}`) ? `Worn: ${nameOfSlot(item.slot, content).toLowerCase()}` : item.slot.replace(/^./, (c) => c.toUpperCase()).replaceAll('-', ' ')
  if (item.goods) return 'Trade goods'
  if (item.note) return 'To read, in the journal'
  return item.charges ? 'Loses a charge when used' : item.use ? 'Used up when used' : 'Item'
}
export type Fact = [string, string]
function factsOf({ weapon, armor, charges, aims, useLevel }: Item, left = charges): Fact[] {
  const list: Fact[] = []
  if (charges) list.push(['Charges', `${left} of ${charges}`])
  if (aims) list.push(['Caster level', String(useLevel ?? 1)])
  if (weapon) {
    const [from, times] = weapon.crit
    list.push(['Damage', `${weapon.damage} ${weapon.types.join(', ')}`], ['Critical', `${from < 20 ? `${from}–20, ` : ''}×${times}`])
    if (weapon.range) list.push(['Range', `${weapon.range} ft`])
    if (weapon.reach) list.push(['Reach', 'Long'])
    if (weapon.load !== 'none') list.push(['Loading', weapon.load === 'move' ? 'Move action' : 'Full round'])
  }
  if (armor) {
    list.push(['Armor bonus', `+${armor.bonus}`])
    if (armor.maxDex !== undefined) list.push(['Highest Dexterity bonus', `+${armor.maxDex}`])
    if (armor.checkPenalty) list.push(['Skills', `−${-armor.checkPenalty}`])
    if (armor.spellFailure) list.push(['Arcane spells fail', `${armor.spellFailure}%`])
    if (armor.slows) list.push(['Speed', 'Slower'])
  }
  return list
}
export interface Changed { state: GameState; worn: boolean; changes: Difference[] }
/** What would change for somebody, or null if it is nothing to wear. For what they wear already: what they would lose. */
export function changesFor(state: GameState, content: Content, who: string, item: ItemLike, id: string | null = null): Changed | null {
  const where = id ? state.items[id]?.where : null
  const worn = where?.at === 'worn' && where.creature === who
  const after = worn ? without(state, content, id!) : tryOn(state, content, who, id ? { item: id } : { spec: specOf(item) })?.state
  return after ? { state: after, worn, changes: differences(measures(state, content, who), measures(after, content, who)) } : null
}
const better = new WeakMap<GameState, Map<string, boolean>>()
/** Whether somebody would only gain by wearing it. `key` names things that are the same. */
export function isBetter(state: GameState, content: Content, who: string | null, key: string, item: ItemLike): boolean {
  if (!who || !state.creatures[who]) return false
  let known = better.get(state)
  if (!known) better.set(state, (known = new Map()))
  const name = `${who} ${key}`
  if (!known.has(name)) {
    const changes = changesFor(state, content, who, item)?.changes ?? []
    known.set(name, changes.length > 0 && changes.every((d) => d.better))
  }
  return known.get(name)!
}
/** Everything about a thing. With `who` it says what it would do for that hero. */
export function sheetOfThing(item: ItemLike, content: Content, compare: { state: GameState; who: string; result: Changed | null } | null, facts: Fact[] = [], quest = false): ThingSheet {
  const base = content.item(item.base)
  const magic = [...new Set([...base.features, ...(item.properties ?? [])])].flatMap((p) => { const [feature, choice] = p.split(':'); const it = content.feature(feature!); return it.text && it.text !== base.text ? [{ name: `${it.name}${choice ? ` (${choice})` : ''}`, text: it.text }] : [] })
  const who = compare && compare.state.creatures[compare.who]!.name
  const result = compare?.result
  return {
    name: nameOfThing(item, content), line: [lineOf(base, content), item.masterwork && !item.enhancement ? 'masterwork' : '', quest ? 'quest item' : ''].filter(Boolean).join(', '), text: base.text ?? '', picture: pictureOfThing(item, content), magic,
    facts: [...factsOf(base, item.charges), ...facts].map(([name, value]) => ({ name, value })),
    changes: result ? { title: result.worn ? `${who} without it` : `If ${who} wears it`, all: result.changes.map((d) => ({ name: d.name, was: d.was.text, now: d.text, better: d.better })) } : null,
  }
}

// ---- which of them show ----

const KIND_GLYPHS: Record<Category, GlyphName> = { weapons: 'sword', armor: 'shield', worn: 'star', usable: 'potion', quest: 'scroll', other: 'bag', goods: 'tag' }
export interface Sifted { kind: Category | null; sort: Sort; turned: boolean }
export const siftingOf = (kinds: ReadonlySet<Category>, { kind, sort, turned }: Sifted): Sifting => ({ kinds: CATEGORIES.map(({ id, name }) => ({ id, name, glyph: KIND_GLYPHS[id], there: kinds.has(id) })), kind, order: SORTS.find((s) => s.id === sort)!.name, turned })
export const siftingOrders = (kinds: ReadonlySet<Category>, { kind, sort, turned }: Sifted, look: (view: Partial<Sifted>) => void): SiftingOrders => ({
  sift: (to) => look({ kind: to as Category | null }), nextKind: (way) => look({ kind: nextKind(kinds, kind, way) }), nextOrder: (way) => look({ sort: nextSort(sort, way), turned: false }), turnAround: () => look({ turned: !turned }),
})
