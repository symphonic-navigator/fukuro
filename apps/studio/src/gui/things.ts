// Things ready to be shown: the tile, the card with a comparison, and which kinds of them show. For the bag, a chest and a shop.
// A thing is described by what it is, so goods on a shelf that nobody owns yet work as well as the sword in a hand.
import { CATEGORIES, differences, featsFor, FILTERS, fitOf, isFilter, kindOfWeapon, measures, nameOfItem, SORTS, tryOn, without, type Category, type Difference, type Filter, type Fit, type Sort } from '@fukuro/crpg'
import type { Sifting, SiftingOrders, Thing, ThingFit, ThingPicture, ThingSheet } from '@fukuro/game'
import type { Content, GameState, Item, ItemState } from '@fukuro/rules'
import type { GlyphName } from '@fukuro/ui'
import type { ItemLike } from '../game/desk.ts'
import { artOf, auraOf, qualityOf, signOf } from '../game/item-looks.ts'
import { nextKind, nextSort } from '../story/goods.ts'
import type { Studio } from '../studio.ts'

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
  deed: '', problem: null, marked: false, forSale: false, isNew: false, quest: more.kind === 'quest', out: false, ready: null, fit: null, ...more,
})
export const nameOfSlot = (slot: string, content: Content): string => content.slots.find((it) => it.id === `slot.${slot}`)?.name ?? slot
export const pounds = (n: number): string => `${Math.round(n * 10) / 10}`

// ---- in words ----

const HANDS = { light: 'light', one: 'one-handed', two: 'two-handed' }
const ARMORS = { light: 'Light armor', medium: 'Medium armor', heavy: 'Heavy armor', shield: 'Shield' }
function lineOf(item: Item, content: Content, kind: string | null): string {
  if (item.weapon) {
    const { training, hands } = item.weapon
    const words = `${training === 'exotic' ? 'Exotic' : training === 'martial' ? 'Martial' : 'Simple'} ${HANDS[hands]} weapon`
    return kind ? `${kind}, ${words.toLowerCase()}` : words
  }
  if (item.armor) return ARMORS[item.armor.kind]
  if (item.slot !== 'none') return content.slots.some((it) => it.id === `slot.${item.slot}`) ? `Worn: ${nameOfSlot(item.slot, content).toLowerCase()}` : item.slot.replace(/^./, (c) => c.toUpperCase()).replaceAll('-', ' ')
  if (item.goods) return 'Trade goods'
  if (item.note) return 'To read, in the library'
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
/** How much it is for somebody, worked out once for each state of the world. Its ID for what is there already, a name for what nobody owns yet. */
export const fitFor = (state: GameState, content: Content, who: string | null, item: ItemLike, id: string | null, key = id): Fit | null =>
  (!who || !state.creatures[who] ? null : once(state, `fit ${who} ${key}`, () => fitOf(state, content, who, id ? { item: id } : { spec: specOf(item) })))
/** What a page is told of it. */
export const signOfFit = (fit: Fit | null): ThingFit | null => fit && { level: fit.has ? 'has' : fit.level, mixed: fit.mixed }
/** A game can keep to itself what suits whom. */
export const showsFit = ({ tale }: Pick<Studio, 'tale'>): boolean => tale?.story?.content.settings['show-fit'] ?? true
/** In words, with everybody else of the party. */
export function verdictOf(state: GameState, content: Content, who: string, party: readonly string[], item: ItemLike, id: string | null, key = id): ThingSheet['verdict'] {
  const fit = fitFor(state, content, who, item, id, key)
  if (!fit) return null
  const name = state.creatures[who]!.name
  const title = fit.has ? `${name} has it` : fit.level === 'unfit' ? `Unsuited for ${name}` : fit.level === 'idle' ? `No gain for ${name}` : `Better for ${name}${fit.mixed ? ', at a price' : ''}`
  return { ...signOfFit(fit)!, title, why: fit.why, party: party.flatMap((one) => { const its = signOfFit(fitFor(state, content, one, item, id, key)); return its ? [{ ...its, id: one, name: state.creatures[one]!.name, on: one === who }] : [] }) }
}
/** Whose feats are for this kind of weapon. Who is looked at comes first. */
export const featsOfParty = (state: GameState, content: Content, who: string | null, party: readonly string[], base: string): ThingSheet['feats'] =>
  [...party].sort((a, b) => Number(b === who) - Number(a === who)).flatMap((id) => { const feats = featsFor(state, content, id, base); return feats.length > 0 ? [{ id, name: state.creatures[id]!.name, feats: feats.map((it) => (it.brings ? `${it.name}: ${it.brings}` : it.name)) }] : [] })
/** Everything about a thing. With `who` it says what it would do for that hero. */
export function sheetOfThing(item: ItemLike, content: Content, compare: { state: GameState; who: string; result: Changed | null } | null, facts: Fact[] = [], quest = false, verdict: ThingSheet['verdict'] = null, feats: ThingSheet['feats'] = []): ThingSheet {
  const base = content.item(item.base)
  const magic = [...new Set([...base.features, ...(item.properties ?? [])])].flatMap((p) => { const [feature, choice] = p.split(':'); const it = content.feature(feature!); return it.text && it.text !== base.text ? [{ name: `${it.name}${choice ? ` (${choice})` : ''}`, text: it.text }] : [] })
  const who = compare && compare.state.creatures[compare.who]!.name
  const result = compare?.result
  return {
    name: nameOfThing(item, content), line: [lineOf(base, content, kindOfWeapon(content, specOf(item))), item.masterwork && !item.enhancement ? 'masterwork' : '', quest ? 'quest item' : ''].filter(Boolean).join(', '), text: base.text ?? '', picture: pictureOfThing(item, content), magic, feats,
    facts: [...factsOf(base, item.charges), ...facts].map(([name, value]) => ({ name, value })),
    changes: result ? { title: result.worn ? `${who} without it` : `If ${who} wears it`, all: result.changes.map((d) => ({ name: d.name, was: d.was.text, now: d.text, better: d.better })) } : null, verdict,
  }
}

// ---- which of them show ----

const KIND_GLYPHS: Record<Category, GlyphName> = { weapons: 'sword', armor: 'shield', worn: 'star', usable: 'potion', quest: 'scroll', other: 'bag', goods: 'tag' }
const ABOUT: Record<Filter, { glyph: GlyphName; letter: string; first: boolean; note: (name: string) => string }> = {
  usables: { glyph: 'hand', letter: 'U', first: true, note: (name) => `Only what ${name} can use up: potions, and scrolls and wands with a spell of theirs` },
  wearable: { glyph: 'robe', letter: 'F', first: false, note: (name) => `Only what ${name} can wear or hold, the best first` },
}
export interface Sifted { kind: Category | Filter | null; sort: Sort; turned: boolean }
/** `passing`: how many kinds of things pass each filter, and for whom. */
export const siftingOf = (kinds: ReadonlySet<Category>, { kind, sort, turned }: Sifted, passing: { name: string; count: Record<Filter, number>; hidden: number }): Sifting => ({
  kinds: CATEGORIES.map(({ id, name }) => ({ id, name, glyph: KIND_GLYPHS[id], there: kinds.has(id) })), kind, order: SORTS.find((s) => s.id === sort)!.name, turned,
  filters: FILTERS.map(({ id, name }) => ({ id, name, glyph: ABOUT[id].glyph, letter: ABOUT[id].letter, first: ABOUT[id].first, note: ABOUT[id].note(passing.name), count: passing.count[id] })), hidden: passing.hidden,
})
/** What passes the filter, the best first, and how many pass each. Without a filter all of it. */
export function sifted<T>(list: readonly T[], kind: Category | Filter | null, passes: (it: T, filter: Filter) => boolean, rank: (it: T) => number): { shown: T[]; count: Record<Filter, number>; hidden: number } {
  const of = (filter: Filter) => list.filter((it) => passes(it, filter))
  const count = { usables: of('usables').length, wearable: of('wearable').length }
  const shown = isFilter(kind) ? of(kind).map((it) => ({ it, at: rank(it) })).sort((a, b) => a.at - b.at).map(({ it }) => it) : [...list]
  return { shown, count, hidden: list.length - shown.length }
}
export const siftingOrders = (kinds: ReadonlySet<Category>, { kind, sort, turned }: Sifted, look: (view: Partial<Sifted>) => void): SiftingOrders => ({
  sift: (to) => look({ kind: to as Category | Filter | null }), nextKind: (way) => look({ kind: nextKind(kinds, kind, way) }), nextOrder: (way) => look({ sort: nextSort(sort, way), turned: false }), turnAround: () => look({ turned: !turned }),
})
