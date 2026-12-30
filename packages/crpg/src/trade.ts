// Buying and selling. The story says what is on the shelf and by which numbers, the rules say what things are worth.
import { addItem, BAG, change, container, COPPER, itemsIn, ItemSpecSchema, worthOf, type ItemSpec } from '@fukuro/rules'
import { termsFor, type OutsideEvent, type Shelf, type Shop } from '@fukuro/story'
import { burden, fits, keeping, keptBy, keyOfSpec, load, moneyIn, mustStay, stackOf, stacksOf, untag, type GoodsDeps, type Stack } from './goods.ts'
import type { StoryWorld } from './story.ts'

const ROUND = 6
const NOBODY = 'Nobody would pay for this.'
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
    if (asked === null) return []
    const { goods } = deps.content.item(spec.item)
    const terms = termsFor(shop, spec.item, entry, goods ? shop.goods : shop.ratio)
    // Goods bring all they are worth, but no more: otherwise they could be carried from a cheap merchant to a dear one, again and again.
    const most = goods && terms.price === null ? worthOf(deps.content, spec) ?? asked : asked
    return [Math.floor(Math.min(asked, most) * terms.ratio + 1e-6)]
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
  return stacksOf(deps, itemsIn(world.game, BAG), keeping(world.game)).map((stack): Bid => {
    if (stack.keeper) return { ...stack, price: null, because: keptBy(world.game, stack.keeper) }
    if (mustStay(deps, stack.spec.item)) return { ...stack, price: null, because: 'This may still be needed.' }
    if (deps.content.item(stack.spec.item).fits !== undefined) return { ...stack, price: null, because: NOBODY }
    const { refuses } = termsFor(shop, stack.spec.item)
    if (refuses !== null) return { ...stack, price: null, because: refuses }
    const price = pays(deps, shop, stack.spec)
    return price === null || price === 0 ? { ...stack, price: null, because: NOBODY } : { ...stack, price, because: null }
  })
}

/** What lies on the counter: what the party would get, and what it would give for it. */
export interface Offer { buys: readonly (Pick<Ware, 'key' | 'entry'> & { count: number })[]; sells: readonly { key: string; count: number }[] }
export interface Quote {
  /** What the things of the merchant cost, and what those of the party bring, in copper pieces. */
  get: number
  give: number
  /** What would be in the purse then. Below zero: that much is missing. */
  after: number
  /** Pounds in the bag then. */
  weight: number
  most: number | null
  problem: 'money' | 'weight' | null
}
/** What a deal would come to. The screen shows it, and `trade` keeps to it. */
export function quote(world: StoryWorld, deps: GoodsDeps, shop: Shop, { buys, sells }: Offer): Quote {
  const [shelf, bag] = [wares(world, deps, shop), bids(world, deps, shop)]
  const sum = (list: readonly { stack: Stack | undefined; count: number }[], of: (stack: Stack) => number) => list.reduce((total, { stack, count }) => total + (stack ? of(stack) * count : 0), 0)
  const theirs = buys.map(({ key, entry, count }) => ({ stack: shelf.find((w) => w.key === key && w.entry === entry), count }))
  const ours = sells.map(({ key, count }) => ({ stack: bag.find((b) => b.key === key), count }))
  const [get, give] = [sum(theirs, (s) => s.price ?? 0), sum(ours, (s) => s.price ?? 0)]
  const { now, most } = load(world, deps)
  const after = moneyIn(world, BAG) + give - get
  const weight = now + sum(theirs, (s) => burden(deps.content, s.spec.item)) - sum(ours, (s) => s.weight)
  // Whoever carries too much already may still make it less.
  return { get, give, after, weight, most, problem: after < 0 ? 'money' : most !== null && weight > most + 1e-9 && weight > now + 1e-9 ? 'weight' : null }
}
/** Both sides hand over what lies on the counter, all of it or nothing. The party gives first, so what it sells pays for what it buys. */
export function trade(world: StoryWorld, deps: GoodsDeps, shop: Shop, offer: Offer): { ok: true; world: StoryWorld; events: OutsideEvent[]; /** What the party pays. Below zero: what it gets. */ price: number } | { ok: false; because: string } {
  const no = (because: string) => ({ ok: false as const, because })
  if (offer.buys.length + offer.sells.length === 0) return no('nothing lies on the counter')
  const [shelf, bag] = [wares(world, deps, shop), bids(world, deps, shop)]
  const sells: { bid: Bid; count: number }[] = []
  const buys: { ware: Ware; count: number }[] = []
  for (const { key, count } of offer.sells) {
    const bid = bag.find((b) => b.key === key)
    if (!bid || count < 1 || bid.count < count) return no('there are not that many')
    if (bid.price === null) return no(bid.because ?? 'nobody wants it')
    sells.push({ bid, count })
  }
  for (const { key, entry, count } of offer.buys) {
    const ware = shelf.find((w) => w.key === key && w.entry === entry)
    if (!ware || count < 1 || (ware.left !== null && ware.left < count)) return no('there are not that many')
    buys.push({ ware, count })
  }
  const { get, give, problem } = quote(world, deps, shop, offer)
  if (problem) return no(problem === 'money' ? 'there is not enough money' : 'the bag is full')
  const { state } = change(world.game, deps.content, (w) => {
    container(w, BAG).money += give - get
    if (sells.length > 0) container(w, shop.merchant)
    for (const { bid, count } of sells) for (const id of bid.items.slice(0, count)) w.itemState(id).where = { at: 'in', container: shop.merchant }
    for (const { ware, count } of buys) {
      if (ware.entry === null) for (const id of ware.items.slice(0, count)) w.itemState(id).where = { at: 'in', container: BAG }
      else for (let i = 0; i < count; i++) addItem(w, ware.spec, { at: 'in', container: BAG })
    }
    w.touch()
  })
  const sold = soldBy(world, shop)
  const counts = { ...sold.counts }
  for (const { ware: { entry }, count } of buys) if (entry !== null) counts[entry] = (counts[entry] ?? 0) + count
  const event = (type: 'bought' | 'sold', { spec, price }: Stack, count: number): OutsideEvent => ({ type, merchant: shop.merchant, item: spec.item, count, gold: ((price ?? 0) * count) / COPPER })
  return {
    ok: true, price: get - give, world: untag({ ...world, game: state, ...(buys.length > 0 ? { sold: { ...world.sold, [shop.merchant]: { ...sold, counts } } } : {}) }),
    events: [...sells.map(({ bid, count }) => event('sold', bid, count)), ...buys.map(({ ware, count }) => event('bought', ware, count))],
  }
}
const one = (deal: ReturnType<typeof trade>): Deal => (deal.ok ? { ok: true, world: deal.world, price: Math.abs(deal.price), event: deal.events[0]! } : deal)
/** Only one thing, at once. */
export const buy = (world: StoryWorld, deps: GoodsDeps, shop: Shop, { key, entry }: Pick<Ware, 'key' | 'entry'>, count = 1): Deal => one(trade(world, deps, shop, { buys: [{ key, entry, count }], sells: [] }))
export const sell = (world: StoryWorld, deps: GoodsDeps, shop: Shop, key: string, count = 1): Deal => one(trade(world, deps, shop, { buys: [], sells: [{ key, count }] }))
