// What lies in the bag, in a chest, on the ground or on a shelf: sorted into stacks, and moved from one to the other.
import { BAG, NOTES, bagSize, change, container, itemsIn, keeperOf, look, takeBack, weaponKind, weightIn, worthOf, type Content, type GameState, type ItemSpec, type ItemState, type Keeper, type World } from '@fukuro/rules'
import type { StoryWorld } from './story.ts'

/** What the party has left at home. */
export const STASH = 'stash'
export const chestOf = (key: string): string => `chest:${key}`
/** The container behind a chest of the scene. */
export const containerOf = (chest: { key: string; stash?: boolean }): string => (chest.stash ? STASH : chestOf(chest.key))

/** In the bag, in the journal, at home, or on somebody of the party. */
export const belongsToParty = (game: GameState, { where }: ItemState): boolean =>
  where.at === 'in' ? where.container === BAG || where.container === NOTES || where.container === STASH : where.at !== 'ground' && game.party.some((m) => m.creature === where.creature)

export interface GoodsDeps {
  content: Content
  /** False: the bag holds everything. */
  limit?: boolean
  /** What players see as a quest item: it has a category and a mark of its own. Without it, what the rules say. */
  quest?: (base: string) => boolean
  /** What does not leave the party. Without it, what the rules say. */
  stays?: (base: string) => boolean
}
export const isQuest = ({ content, quest }: GoodsDeps, base: string): boolean => (quest ? quest(base) : content.item(base).quest !== false)
/** Whether something can neither be sold nor put down. */
export const mustStay = ({ content, stays }: GoodsDeps, base: string): boolean => (stays ? stays(base) : content.item(base).quest === true)

// ---- stacks ----

export const CATEGORIES = [
  { id: 'weapons', name: 'Weapons' }, { id: 'armor', name: 'Armor and shields' }, { id: 'worn', name: 'Worn' }, { id: 'usable', name: 'Potions, scrolls and wands' }, { id: 'quest', name: 'Quest' }, { id: 'other', name: 'Other' }, { id: 'goods', name: 'Goods' },
] as const
export type Category = (typeof CATEGORIES)[number]['id']
export const SORTS = [
  { id: 'category', name: 'Category' }, { id: 'name', name: 'Name' }, { id: 'price', name: 'Price per item' }, { id: 'stack', name: 'Price of the stack' }, { id: 'weight', name: 'Weight' },
] as const
export type Sort = (typeof SORTS)[number]['id']

/** Things that are the same in every way. */
export interface Stack {
  /** The same for the same kind of thing, wherever it lies. */
  key: string
  spec: ItemSpec
  name: string
  category: Category
  /** The items in it. Empty for something on a shelf that nobody has made yet. */
  items: string[]
  count: number
  /** Of one, in copper pieces. Null: nobody would pay for it. On a shelf it is the price. */
  price: number | null
  /** Of one, in pounds. */
  weight: number
  /** Whose weapon sets need it. It lies alone then, and does not leave the bag. */
  keeper?: Keeper
}

export const specOf = (item: ItemState): ItemSpec => ({
  item: item.base, ...(item.name === null ? {} : { name: item.name }), ...(item.enhancement ? { enhancement: item.enhancement } : {}), ...(item.masterwork ? { masterwork: true } : {}), ...(item.properties.length > 0 ? { properties: item.properties } : {}), ...(item.charges === undefined ? {} : { charges: item.charges }),
})
export const keyOfSpec = (spec: ItemSpec): string => JSON.stringify([spec.item, spec.name ?? '', spec.enhancement ?? 0, spec.masterwork ?? false, [...(spec.properties ?? [])].sort(), ...(spec.charges === undefined ? [] : [spec.charges])])
/** An item in words, such as "+1 Flaming Longsword". */
export function nameOfItem(content: Content, spec: ItemSpec): string {
  const { charges } = content.item(spec.item)
  const left = charges !== undefined && spec.charges !== undefined && spec.charges < charges ? ` (${spec.charges} of ${charges})` : ''
  if (spec.name) return spec.name + left
  const words = (spec.properties ?? []).map((p) => { const [id, choice] = p.split(':'); return content.feature(id!).name + (choice ? ` (${choice})` : '') })
  return [spec.enhancement ? `+${spec.enhancement}` : spec.masterwork ? 'Masterwork' : '', ...words, content.item(spec.item).name].filter(Boolean).join(' ') + left
}
/** What a weapon is if its name does not say so: "Heavy Mace" for an old bell clapper. Null: there is nothing to add. */
export function kindOfWeapon(content: Content, spec: Pick<ItemSpec, 'item' | 'name'>): string | null {
  const own = content.item(spec.item)
  if (!own.weapon) return null
  const kind = content.item(weaponKind(content, spec.item)).name
  const words = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
  return words(spec.name ?? own.name).includes(words(kind)) ? null : kind
}
export function categoryOf(deps: GoodsDeps, base: string): Category {
  const item = deps.content.item(base)
  if (isQuest(deps, base)) return 'quest'
  if (item.goods) return 'goods'
  if (item.weapon) return 'weapons'
  if (item.armor || item.slot === 'armor' || item.slot === 'shield') return 'armor'
  if (item.slot !== 'none') return 'worn'
  return item.use ? 'usable' : 'other'
}
export const stackOf = (deps: GoodsDeps, spec: ItemSpec, count: number, items: string[] = []): Stack => ({
  key: keyOfSpec(spec), spec, name: nameOfItem(deps.content, spec), category: categoryOf(deps, spec.item), items, count, price: worthOf(deps.content, spec), weight: deps.content.item(spec.item).weight,
})
/** Whose weapon sets need a thing, for `stacksOf`. */
export const keeping = (game: GameState) => (item: ItemState): Keeper | null => keeperOf(game, item.id)
/** `keeps`: things that belong to a weapon set lie on their own then, each with its keeper. */
export function stacksOf(deps: GoodsDeps, items: readonly ItemState[], keeps: (item: ItemState) => Keeper | null = () => null): Stack[] {
  const stacks = new Map<string, Stack>()
  for (const item of items) {
    const spec = specOf(item)
    const keeper = keeps(item)
    if (keeper) { const key = `${keyOfSpec(spec)}#${item.id}`; stacks.set(key, { ...stackOf(deps, spec, 1, [item.id]), key, keeper }); continue }
    const known = stacks.get(keyOfSpec(spec))
    if (known) { known.items.push(item.id); known.count++ } else stacks.set(keyOfSpec(spec), stackOf(deps, spec, 1, [item.id]))
  }
  return [...stacks.values()]
}
/** Prices and weights begin with the highest, names and categories with the first. `turned`: the other way round. What has no price comes last. */
export function sortStacks<T extends Stack>(stacks: readonly T[], by: Sort, turned = false): T[] {
  const place = (s: Stack) => CATEGORIES.findIndex((c) => c.id === s.category)
  const byName = (a: Stack, b: Stack) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.key < b.key ? -1 : 1)
  const value = (s: Stack): number | null => (by === 'price' ? s.price : by === 'stack' ? (s.price === null ? null : s.price * s.count) : s.weight * s.count)
  const sign = turned ? -1 : 1
  return [...stacks].sort((a, b) => {
    if (by === 'name') return sign * byName(a, b)
    if (by === 'category') return sign * (place(a) - place(b)) || byName(a, b)
    const [x, y] = [value(a), value(b)]
    if (x === null || y === null) return x === y ? byName(a, b) : x === null ? 1 : -1
    return sign * (y - x) || byName(a, b)
  })
}
/** Weapon sets are counted in Roman numbers, from I. */
export const roman = (index: number): string => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][index] ?? String(index + 1)
/** Why something of a weapon set stays where it is. */
export const whyKept = (game: GameState, { creature, sets }: Keeper): string => `it belongs to ${sets.length > 1 ? 'the sets' : 'set'} ${sets.map(roman).join(', ').replace(/, (?=[^,]*$)/, ' and ')} of ${game.creatures[creature]?.name ?? 'somebody'}`
/** The same as a sentence. */
export const keptBy = (game: GameState, keeper: Keeper): string => { const why = whyKept(game, keeper); return `${why[0]!.toUpperCase()}${why.slice(1)}.` }
/** Whoever has lost something out of their hands takes it back as soon as it lies in the bag. */
export function allTakeBack(w: World): void {
  if (!w.state.encounter) for (const { creature } of w.state.party) if (w.state.creatures[creature]) takeBack(w, creature)
}
/** Which categories have something in them. The others are shown grey. */
export const filled = (stacks: readonly Stack[]): Set<Category> => new Set(stacks.map((s) => s.category))
/** The same for a bag: with something for sale in it, there are goods too. */
export const kindsOf = <T extends Stack>(stacks: readonly T[], sale: (stack: T) => boolean): Set<Category> => new Set([...filled(stacks), ...(stacks.some(sale) ? ['goods' as const] : [])])
/** Whether something shows while only one kind does. What is for sale shows with the goods as well as with its own kind. */
export const showsAs = (stack: Stack, kind: Category | null, sale: boolean): boolean => kind === null || stack.category === kind || (kind === 'goods' && sale)

/** Money in words, such as "12 gp 5 sp", in the coins of the game. What is smaller than its smallest coin counts as one of those. */
export function coins(money: number, { coins: known }: Pick<Content, 'coins'>): string {
  const smallest = known.at(-1)
  if (!smallest) return money.toLocaleString('en')
  let left = Math.ceil(money / smallest.worth) * smallest.worth
  const parts = known.flatMap(({ short, worth }) => {
    const n = Math.floor(left / worth)
    left -= n * worth
    return n > 0 ? [`${n.toLocaleString('en')} ${short}`] : []
  })
  return parts.join(' ') || `0 ${known[0]!.short}`
}

// ---- how much fits ----

export const moneyIn = (world: StoryWorld, id: string): number => world.game.containers[id]?.money ?? 0
/** Pounds in the bag, and how many fit into it. Null: there is no limit. */
export function load(world: StoryWorld, { content, limit = true }: GoodsDeps): { now: number; most: number | null } {
  return { now: weightIn(world.game, content, BAG), most: limit ? look(world.game, content, bagSize) : null }
}
/** How many of something still fit into the bag. */
export function fits(world: StoryWorld, deps: GoodsDeps, weight: number): number {
  const { now, most } = load(world, deps)
  return most === null || weight <= 0 ? Infinity : Math.max(0, Math.floor((most - now) / weight + 1e-9))
}

// ---- moving ----

export type Moved = { ok: true; world: StoryWorld; /** What did not fit. */ left: number } | { ok: false; because: string }

/** What something adds to the bag. Notes go on into the library: notes.ts. */
export const burden = (content: Content, base: string): number => { const { note, weight } = content.item(base); return note ? 0 : weight }
/** From one container into another. What does not fit into the bag any more stays where it is. */
export function moveItems(world: StoryWorld, deps: GoodsDeps, to: string, items: readonly string[]): Moved {
  const moving = items.flatMap((id) => { const item = world.game.items[id]; return item?.where.at === 'in' && item.where.container !== to ? [item] : [] })
  if (moving.length === 0) return { ok: false, because: 'there is nothing to move' }
  if (to !== BAG && to !== STASH && moving.some((i) => mustStay(deps, i.base))) return { ok: false, because: 'this may still be needed' }
  const kept = to === BAG ? null : moving.map((i) => keeperOf(world.game, i.id)).find((it) => it !== null)
  if (kept) return { ok: false, because: whyKept(world.game, kept) }
  let room = Infinity
  if (to === BAG) { const { now, most } = load(world, deps); if (most !== null) room = most - now }
  const fitting = moving.filter((item) => {
    const weight = burden(deps.content, item.base)
    // A story may have put more into the bag than fits. What weighs nothing still finds room.
    if (weight > 0 && weight > room + 1e-9) return false
    room -= weight
    return true
  })
  if (fitting.length === 0) return { ok: false, because: 'the bag is full' }
  const { state } = change(world.game, deps.content, (w) => {
    container(w, to)
    for (const { id } of fitting) w.itemState(id).where = { at: 'in', container: to }
    w.touch()
    if (to === BAG) allTakeBack(w)
  })
  return { ok: true, world: tidy({ ...world, game: state }), left: moving.length - fitting.length }
}
/** All of it, or so much of it. Money has no weight. */
export function moveMoney(world: StoryWorld, deps: GoodsDeps, from: string, to: string, copper = moneyIn(world, from)): StoryWorld {
  const sum = Math.min(Math.max(0, Math.floor(copper)), moneyIn(world, from))
  if (sum === 0) return world
  const { state } = change(world.game, deps.content, (w) => { container(w, from).money -= sum; container(w, to).money += sum })
  return tidy({ ...world, game: state })
}
/** Pieces of something broken and the like: nobody takes them unless they ask for them. */
export const isJunk = (content: Content, base: string): boolean => content.item(base).tags.includes('junk')
/** Everything in these containers that is good for something, as much as fits. */
export function takeAll(world: StoryWorld, deps: GoodsDeps, from: readonly string[]): { world: StoryWorld; left: number } {
  const next = from.reduce((w, id) => moveMoney(w, deps, id, BAG), world)
  const items = from.flatMap((id) => itemsIn(next.game, id).filter((i) => !isJunk(deps.content, i.base)).map((i) => i.id))
  const moved = moveItems(next, deps, BAG, items)
  return moved.ok ? { world: moved.world, left: moved.left } : { world: next, left: items.length }
}
/** Marks things in the bag for the next merchant, or takes the mark away. Trade goods need no mark: of them it is remembered which the player wants to keep. */
export function forSale(world: StoryWorld, { content }: GoodsDeps, keys: readonly string[], on: boolean): StoryWorld {
  const goods = new Set(itemsIn(world.game, BAG).filter((item) => content.item(item.base).goods).map((item) => keyOfSpec(specOf(item))))
  const without = (list: readonly string[]) => list.filter((key) => !keys.includes(key))
  const some = (of: boolean) => [...new Set(keys)].filter((key) => goods.has(key) === of)
  return { ...world, sale: [...without(world.sale), ...(on ? some(false) : [])], kept: [...without(world.kept), ...(on ? [] : some(true))] }
}
/** Whether the next merchant is shown something: the player has said so, or it is only there to be sold. */
export const isForSale = (world: StoryWorld, deps: GoodsDeps, { key, spec }: Pick<Stack, 'key' | 'spec'>): boolean =>
  world.sale.includes(key) || (deps.content.item(spec.item).goods && !world.kept.includes(key) && unsellable(deps, spec) === null)
/** Why no merchant would take something, or null. */
export function unsellable(deps: GoodsDeps, spec: ItemSpec): string | null {
  const { content } = deps
  if (mustStay(deps, spec.item)) return 'This may still be needed.'
  return content.item(spec.item).fits !== undefined || !worthOf(content, spec) ? 'Nobody would pay for this.' : null
}
/** What is no longer in the bag is not for sale either. */
export function untag(world: StoryWorld): StoryWorld {
  if (world.sale.length === 0) return world
  const there = new Set(itemsIn(world.game, BAG).map((item) => keyOfSpec(specOf(item))))
  return world.sale.every((key) => there.has(key)) ? world : { ...world, sale: world.sale.filter((key) => there.has(key)) }
}

// ---- new things ----

/** Whatever has come into the bag since `before` is new, until the player has looked at it. What the party had already, on somebody or at home, is not. */
export function markNew(before: StoryWorld, after: StoryWorld): StoryWorld {
  if (before.game.items === after.game.items) return after
  const bag = itemsIn(after.game, BAG).map(({ id }) => id)
  const known = new Set(after.fresh)
  const came = bag.filter((id) => { const was = before.game.items[id]; return !known.has(id) && !(was && belongsToParty(before.game, was)) })
  const there = new Set(bag)
  const still = after.fresh.filter((id) => there.has(id))
  return came.length === 0 && still.length === after.fresh.length ? after : { ...after, fresh: [...still, ...came] }
}
/** The player has looked at these. */
export function lookedAt(world: StoryWorld, items: readonly string[]): StoryWorld {
  return world.fresh.some((id) => items.includes(id)) ? { ...world, fresh: world.fresh.filter((id) => !items.includes(id)) } : world
}
/** Piles with nothing in them are gone. Bodies stay. */
function tidy(before: StoryWorld): StoryWorld {
  const world = untag(before)
  const gone = Object.entries(world.piles).filter(([id, pile]) => pile.of === null && moneyIn(world, id) === 0 && itemsIn(world.game, id).length === 0).map(([id]) => id)
  if (gone.length === 0) return world
  const [piles, containers] = [{ ...world.piles }, { ...world.game.containers }]
  for (const id of gone) { delete piles[id]; delete containers[id] }
  return { ...world, piles, game: { ...world.game, containers } }
}
