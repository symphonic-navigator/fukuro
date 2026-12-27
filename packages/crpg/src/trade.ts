// Buying and selling. The story says what is on the shelf and by which numbers, the rules say what things are worth.
import { addItem, BAG, change, container, COPPER, itemsIn, ItemSpecSchema, worthOf, type ItemSpec } from '@fukuro/rules'
import { termsFor, type OutsideEvent, type Shelf, type Shop } from '@fukuro/story'
import { fits, keyOfSpec, moneyIn, stackOf, stacksOf, type GoodsDeps, type Stack } from './goods.ts'
import type { StoryWorld } from './story.ts'

const ROUND = 6
const SpecialSchema = ItemSpecSchema.omit({ item: true, slot: true })
/** Something one can buy. Its price is what the merchant asks for one. */
export interface Ware extends Stack {
  price: number
  /** The entry in the stock. Null: the party has sold it here, and can buy it back. */
  entry: string | null
  /** Null: there is no end. */
  left: number | null
}
/** Something one could sell. Its price is what the merchant pays for one, or null, and then there is a reason. */
export interface Bid extends Stack { because: string | null }
export type Deal = { ok: true; world: StoryWorld; event: OutsideEvent; price: number } | { ok: false; because: string }

const specOfEntry = (entry: Shelf): ItemSpec => {
  const special = SpecialSchema.safeParse(entry.as)
  return { item: entry.item, ...(special.success ? (special.data as Omit<ItemSpec, 'item'>) : {}) }
}
/** What the merchant asks for one of these, in copper pieces. Null: it has no price. */
function asks({ content }: GoodsDeps, shop: Shop, spec: ItemSpec, entry?: Shelf): number | null {
  const terms = termsFor(shop, spec.item, entry)
  const base = content.item(spec.item).price
  const worth = worthOf(content, spec)
  let copper: number | null = worth
  // A price of its own in the stock is for the thing as it is. One for an article is for the plain thing, and magic comes on top.
  if (entry && entry.price !== null) copper = entry.price * COPPER
  else if (terms.price !== null) copper = terms.price * COPPER + (worth === null ? 0 : worth - (base ?? 0) * COPPER)
  return copper === null ? null : Math.max(copper > 0 ? 1 : 0, Math.ceil(copper * terms.asks - 1e-6))
}
function pays(deps: GoodsDeps, shop: Shop, spec: ItemSpec): number | null {
  // Whatever stands on the shelf at a special price is also taken back only for that price: nobody gets rich by carrying it back and forth.
  const same = shop.shelf.filter((entry) => keyOfSpec(specOfEntry(entry)) === keyOfSpec(spec))
  const bids = (same.length > 0 ? same : [undefined]).flatMap((entry) => {
    const asked = asks(deps, shop, spec, entry)
    return asked === null ? [] : [Math.floor(asked * termsFor(shop, spec.item, entry).ratio + 1e-6)]
  })
  return bids.length === 0 ? null : Math.min(...bids)
}

const seconds = (world: StoryWorld) => world.game.clock * ROUND
/** What has been sold since the shelves were last full. */
function soldBy(world: StoryWorld, shop: Shop): { since: number; counts: Record<string, number> } {
  const sold = world.sold[shop.merchant]
  if (!sold || (shop.restock !== null && seconds(world) >= sold.since + shop.restock)) return { since: seconds(world), counts: {} }
  return sold
}
/** What the merchant has to offer right now. */
export function wares(world: StoryWorld, deps: GoodsDeps, shop: Shop): Ware[] {
  const { counts } = soldBy(world, shop)
  const shelf = shop.shelf.flatMap((entry): Ware[] => {
    const price = deps.content.has(entry.item) ? asks(deps, shop, specOfEntry(entry), entry) : null
    if (price === null) return []
    const left = entry.count === null ? null : Math.max(0, entry.count - (counts[entry.id] ?? 0))
    return left === 0 ? [] : [{ ...stackOf(deps, specOfEntry(entry), left ?? 1), price, entry: entry.id, left }]
  })
  // Bought back for what the merchant would ask anyway.
  const back = stacksOf(deps, itemsIn(world.game, shop.merchant)).flatMap((stack): Ware[] => {
    const price = asks(deps, shop, stack.spec)
    return price === null ? [] : [{ ...stack, price, entry: null, left: stack.count }]
  })
  return [...shelf, ...back]
}
/** What the party has in its bag, and what the merchant would pay for it. */
export function bids(world: StoryWorld, deps: GoodsDeps, shop: Shop): Bid[] {
  return stacksOf(deps, itemsIn(world.game, BAG)).map((stack): Bid => {
    if (deps.quest?.(stack.spec.item)) return { ...stack, price: null, because: 'This may still be needed.' }
    if (deps.content.item(stack.spec.item).fits !== undefined) return { ...stack, price: null, because: 'Nobody would pay for this.' }
    const { refuses } = termsFor(shop, stack.spec.item)
    if (refuses !== null) return { ...stack, price: null, because: refuses }
    const price = pays(deps, shop, stack.spec)
    return price === null || price === 0 ? { ...stack, price: null, because: 'Nobody would pay for this.' } : { ...stack, price, because: null }
  })
}
/** How many of it the party could buy: as many as there are, as it can pay, and as fit into the bag. */
export const mostOf = (world: StoryWorld, deps: GoodsDeps, ware: Ware): number =>
  Math.min(ware.left ?? 999, ware.price === 0 ? Infinity : Math.floor(moneyIn(world, BAG) / ware.price), fits(world, deps, ware.weight))

export function buy(world: StoryWorld, deps: GoodsDeps, shop: Shop, { key, entry }: Pick<Ware, 'key' | 'entry'>, count = 1): Deal {
  const ware = wares(world, deps, shop).find((w) => w.key === key && w.entry === entry)
  if (!ware || count < 1 || (ware.left !== null && ware.left < count)) return { ok: false, because: 'there are not that many' }
  const price = ware.price * count
  if (moneyIn(world, BAG) < price) return { ok: false, because: 'there is not enough money' }
  if (fits(world, deps, ware.weight) < count) return { ok: false, because: 'the bag is full' }
  const { state } = change(world.game, deps.content, (w) => {
    container(w, BAG).money -= price
    if (entry === null) for (const id of ware.items.slice(0, count)) w.itemState(id).where = { at: 'in', container: BAG }
    else for (let i = 0; i < count; i++) addItem(w, ware.spec, { at: 'in', container: BAG })
    w.touch()
  })
  const sold = soldBy(world, shop)
  const counts = entry === null ? sold.counts : { ...sold.counts, [entry]: (sold.counts[entry] ?? 0) + count }
  return { ok: true, price, world: { ...world, game: state, sold: { ...world.sold, [shop.merchant]: { ...sold, counts } } }, event: { type: 'bought', merchant: shop.merchant, item: ware.spec.item, count, gold: price / COPPER } }
}
export function sell(world: StoryWorld, deps: GoodsDeps, shop: Shop, key: string, count = 1): Deal {
  const bid = bids(world, deps, shop).find((b) => b.key === key)
  if (!bid || count < 1 || bid.count < count) return { ok: false, because: 'there are not that many' }
  if (bid.price === null) return { ok: false, because: bid.because ?? 'nobody wants it' }
  const price = bid.price * count
  const { state } = change(world.game, deps.content, (w) => {
    container(w, BAG).money += price
    container(w, shop.merchant)
    for (const id of bid.items.slice(0, count)) w.itemState(id).where = { at: 'in', container: shop.merchant }
    w.touch()
  })
  return { ok: true, price, world: { ...world, game: state }, event: { type: 'sold', merchant: shop.merchant, item: bid.spec.item, count, gold: price / COPPER } }
}
