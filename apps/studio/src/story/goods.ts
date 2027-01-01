// The window with two sides: the bag, and what lies beside it. A chest, a fallen enemy, the shelf of a merchant.
// Things of a chest move at once. In a shop they lie on the counter first, and only a handshake makes a deal of it.
import {
  CATEGORIES, bids, coins, isForSale, isJunk, kindsOf, keeping, keptBy, load, moneyIn, moveItems, moveMoney, mustStay, quote, SORTS, sortStacks, stacksOf, trade, wares, filled,
  type Category, type Filter, type GoodsDeps, type Offer, type Quote, type RunDeps, type Sort, type Stack, type StoryWorld,
} from '@fukuro/crpg'
import { BAG, itemsIn, type Content } from '@fukuro/rules'
import type { Game, OutsideEvent, Shop, Story } from '@fukuro/story'

type World = StoryWorld
/** What is open besides the bag. */
export type Beside =
  | { kind: 'containers'; name: string; ids: string[]; /** What has just become of the things in it. */ note?: string }
  | { kind: 'shop'; merchant: string; by: string | null; /** A conversation waits until the shop closes. */ waited: boolean }
/** The other side, or the bag. */
export type Side = 'there' | 'bag'
export interface View { /** One kind of things, what suits the hero, or null for all. */ kind: Category | Filter | null; sort: Sort; turned: boolean }
/** Money lies among the things of a chest under this name, so that it can be marked like everything else. */
export const MONEY = 'money'
/** Of what never runs out one can take so many at a time. */
const PLENTY = 99
/** One place on a shelf. */
export interface Line extends Stack {
  /** Its name within its side. */
  id: string
  /** Why it stays where it is, or null. */
  because: string | null
  /** How many can go at once. */
  most: number
  /** The entry in the stock, for something on a shelf. */
  entry?: string | null
  /** Null: there is no end. */
  left?: number | null
}
/** The name of a place in the window, for what the player looks at (`desk.chosen`), and back. */
export const placeName = (side: Side, id: string): string => `goods:${side}:${id}`
export function placeOf(name: string | null): { side: Side; id: string } | null {
  const [, side, id] = /^goods:(there|bag):(.*)$/s.exec(name ?? '') ?? []
  return side ? { side: side as Side, id: id! } : null
}
/** How many of a stack? */
export interface Asking { side: Side; id: string; name: string; n: number; least: number; most: number }

/** The next kind of things there is, for a controller. What suits the hero lies one push away from "all", to each side, and never moves. */
export function nextKind(there: ReadonlySet<Category>, now: Category | Filter | null, way: 1 | -1): Category | Filter | null {
  const kinds = [null, 'wearable' as const, ...CATEGORIES.map((c) => c.id).filter((id) => there.has(id)), 'usables' as const]
  return kinds[(Math.max(0, kinds.indexOf(now)) + way + kinds.length) % kinds.length]!
}
export const nextSort = (now: Sort, way: 1 | -1): Sort => SORTS[(SORTS.findIndex((s) => s.id === now) + way + SORTS.length) % SORTS.length]!.id
/** Such as "12 gp, 2 × Dagger and Rope". */
export function inWords(list: readonly { name: string; count: number }[], content: Content, copper = 0, most = 3): string {
  const things = list.length > most ? [`${list.reduce((n, it) => n + it.count, 0)} things`] : list.map(({ name, count }) => (count > 1 ? `${count} × ` : '') + name)
  const all = [...(copper > 0 ? [coins(copper, content)] : []), ...things]
  return all.length < 2 ? all[0] ?? 'nothing' : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`
}
/** The first few by name, so that nobody has to look what "9 things" are. */
export const firstInWords = (list: readonly { name: string; count: number }[], content: Content, copper = 0, most = 4): string => {
  const rest = list.slice(most).reduce((n, it) => n + it.count, 0)
  return inWords([...list.slice(0, most), ...(rest > 0 ? [{ name: `${rest} more`, count: 1 }] : [])], content, copper, most + 1)
}

/** What the rules about goods have to know of the story. */
export const goodsDepsOf = (story: Story<World>, content: Content, game: Game<World>): GoodsDeps => ({ content, limit: story.content.settings['bag-limit'], quest: (base) => story.isQuestItem(base), stays: (base) => !story.mayLose(game, base) })

interface Owner {
  readonly story: Story<World>
  readonly deps: RunDeps
  game: Game<World>
  leader: string | null
  /** The story hears of it, and everything is shown as it is now. */
  tell(events: OutsideEvent[], world: World): void
  /** Puts back a game from before. */
  put(game: Game<World>): void
  complain(because: string): void
  /** Says what has been done. */
  say(text: string, /** For the log, if the screen only has room for less. */ whole?: string): void
  /** Marks things for the next merchant. Says what is in the way. */
  forSale(keys: readonly string[], on?: boolean): string | null
  changed(): void
  closed(beside: Beside): void
}

export class Counter {
  readonly beside: Beside
  /** Kinds and order count for both sides: whoever looks for a sword wants to see their own as well. */
  view: View = { kind: null, sort: 'category', turned: false }
  /** Where the player is, for screens with room for only one of them. */
  side: Side = 'there'
  /** What is picked to go together, on one side at a time. */
  marks: { side: Side; ids: string[] } = { side: 'there', ids: [] }
  asking: Asking | null = null
  /** The player wants to go while things still lie on the counter. */
  leaving = false
  #laid: Record<Side, Record<string, number>> = { there: {}, bag: {} }
  #owner: Owner
  /** The games before each deal. */
  #before: Game<World>[] = []
  #shop: { game: Game<World>; shop: Shop | null } | null = null
  #lines = new Map<Side, { game: Game<World>; lines: Line[] }>()

  constructor(owner: Owner, beside: Beside) {
    this.#owner = owner
    this.beside = beside
  }
  get #world(): World { return this.#owner.game.world }
  get deps(): GoodsDeps {
    const { story, deps, game } = this.#owner
    return goodsDepsOf(story, deps.content, game)
  }
  get trades(): boolean { return this.beside.kind === 'shop' }
  /** What the merchant has right now. It is asked anew after each deal. */
  get shop(): Shop | null {
    if (this.beside.kind !== 'shop') return null
    const { game, story } = this.#owner
    if (this.#shop?.game !== game) {
      const visit = story.shop(game, this.beside.merchant, this.beside.by ?? undefined)
      this.#shop = { game, shop: visit.open ? visit.shop : null }
    }
    return this.#shop.shop
  }
  get name(): string { return this.beside.kind === 'containers' ? this.beside.name : (this.shop?.name ?? '') }
  isNew(line: Pick<Line, 'items'>): boolean { return line.items.some((id) => this.#world.fresh.includes(id)) }
  /** In copper pieces. */
  get purse(): number { return moneyIn(this.#world, BAG) }
  /** Money that lies on the other side. */
  get there(): number { return this.beside.kind === 'containers' ? this.beside.ids.reduce((sum, id) => sum + moneyIn(this.#world, id), 0) : 0 }
  get weight(): { now: number; most: number | null } { return load(this.#world, this.deps) }

  // ---- what lies there ----

  #all(side: Side): Line[] {
    const { game } = this.#owner
    const known = this.#lines.get(side)
    if (known?.game === game) return known.lines
    const lines = side === 'bag' ? this.#bag() : this.#there()
    this.#lines.set(side, { game, lines })
    return lines
  }
  #bag(): Line[] {
    const { deps, shop } = this
    if (this.trades) return shop ? bids(this.#world, deps, shop).map((bid) => ({ ...bid, id: bid.key, most: bid.count })) : []
    return stacksOf(deps, itemsIn(this.#world.game, BAG), keeping(this.#world.game)).map((stack) => ({ ...stack, id: stack.key, most: stack.count, because: stack.keeper ? keptBy(this.#world.game, stack.keeper) : mustStay(deps, stack.spec.item) ? 'This may still be needed.' : null }))
  }
  #there(): Line[] {
    const { beside, deps, shop } = this
    if (beside.kind === 'containers') return stacksOf(deps, beside.ids.flatMap((id) => itemsIn(this.#world.game, id))).map((stack) => ({ ...stack, id: stack.key, most: stack.count, because: null }))
    return shop ? wares(this.#world, deps, shop).map((ware) => ({ ...ware, id: `${ware.entry ?? ''}:${ware.key}`, most: ware.left ?? PLENTY, because: null })) : []
  }
  /** Everything on one side, in order. Those of another kind than `view.kind` stay in their places. */
  lines(side: Side): Line[] { return sortStacks(this.#all(side), this.view.sort, this.view.turned) }
  line(side: Side, id: string): Line | null { return this.#all(side).find((line) => line.id === id) ?? null }
  /** The kinds of things there are, on both sides together. */
  get kinds(): Set<Category> { return new Set([...filled(this.#all('there')), ...kindsOf(this.#all('bag'), (line) => this.isForSale(line))]) }
  look(view: Partial<View>): void {
    this.view = { ...this.view, ...view }
    this.#owner.changed()
  }
  sift(way: 1 | -1): void { this.look({ kind: nextKind(this.kinds, this.view.kind, way) }) }
  resort(way: 1 | -1): void { this.look({ sort: nextSort(this.view.sort, way), turned: false }) }
  face(side: Side): void {
    this.side = side
    this.#owner.changed()
  }

  // ---- this one, and this as well ----

  /** A: this one. From a chest it goes at once, with everything that is marked if it is one of these. In a shop one more of it lies on the counter, and once all of it lies there it goes back. */
  press(side: Side, id: string): void {
    if (!this.trades) return this.#move(side, this.marks.side === side && this.marks.ids.includes(id) ? this.marks.ids : [id])
    const line = this.line(side, id)
    if (!line) return
    if (line.because !== null) return this.#owner.complain(line.because)
    const n = this.on(side, id)
    this.lay(side, id, n < line.most ? n + 1 : 0)
  }
  /** X: this as well. In a shop the counter is where things go together, so all there is of it lies there. */
  mark(side: Side, id: string, on?: boolean): void {
    const line = this.line(side, id)
    if (line?.because) return this.#owner.complain(line.because)
    if (this.trades) {
      if (!line) return
      const all = line.left === null ? 1 : line.most
      return this.lay(side, id, on ?? this.on(side, id) < all ? all : 0)
    }
    if (!line && (id !== MONEY || side !== 'there' || this.there === 0)) return
    const ids = this.marks.side === side ? this.marks.ids : []
    this.marks = { side, ids: on ?? !ids.includes(id) ? [...new Set([...ids, id])] : ids.filter((it) => it !== id) }
    this.#owner.changed()
  }
  /** Whether it goes along with the others: marked, or all of it on the counter. */
  isMarked(side: Side, id: string): boolean {
    if (!this.trades) return this.marks.side === side && this.marks.ids.includes(id)
    const line = this.line(side, id)
    return line !== null && this.on(side, id) >= (line.left === null ? 1 : line.most)
  }
  /** Y: all of it together. The marked things, or everything there is, or the handshake. */
  together(): void {
    if (this.trades) return this.shake()
    if (this.marks.ids.length > 0) return this.#move(this.marks.side, this.marks.ids)
    this.takeAll()
  }
  #move(side: Side, ids: readonly string[], count?: number): void {
    const { beside } = this
    if (beside.kind !== 'containers') return
    const money = side === 'there' && ids.includes(MONEY) ? this.there : 0
    const lines = ids.flatMap((id) => this.line(side, id) ?? [])
    const stays = lines.find((line) => line.because !== null)
    const going = lines.filter((line) => line.because === null).map((line) => ({ name: line.name, items: line.items.slice(0, count) }))
    if (going.length === 0 && money === 0) return stays ? this.#owner.complain(stays.because!) : undefined
    let world = money > 0 ? beside.ids.reduce((w, id) => moveMoney(w, this.deps, id, BAG), this.#world) : this.#world
    let left = 0
    if (going.length > 0) {
      const moved = moveItems(world, this.deps, side === 'there' ? BAG : beside.ids[0]!, going.flatMap((it) => it.items))
      if (!moved.ok && money === 0) return this.#owner.complain(moved.because)
      if (moved.ok) world = moved.world
      left = moved.ok ? moved.left : going.reduce((n, it) => n + it.items.length, 0)
    }
    const before = this.#world.game.items
    this.#owner.tell([], world)
    this.marks = { ...this.marks, ids: this.marks.ids.filter((id) => !ids.includes(id) || (id !== MONEY && this.line(side, id) !== null && left > 0)) }
    // A key that opens nothing any more has not even come into the bag, and has a message of its own.
    const now = this.#world.game.items
    const moved = going.map(({ name, items }) => ({ name, count: items.filter((id) => world.game.items[id]!.where !== before[id]!.where && now[id]).length })).filter((it) => it.count > 0)
    const words = (most?: number) => `${side === 'there' ? 'Taken' : 'Put in'}: ${inWords(moved, this.deps.content, money, most)}`
    if (moved.length > 0 || money > 0) this.#owner.say(words(), words(Infinity))
    // That message waits until the window closes, so a word says it here.
    else if (left === 0) this.#owner.complain(`${going.map((it) => it.name).join(', ')}: of no use any more`)
    if (left > 0) this.#owner.complain('the bag is full')
  }
  /** Everything with one press, money first. The window closes if nothing is left. */
  takeAll(): void {
    if (!this.canTakeAll) return
    this.#move('there', [...(this.there > 0 ? [MONEY] : []), ...this.lines('there').filter((line) => !isJunk(this.deps.content, line.spec.item)).map((line) => line.id)])
    if (!this.canTakeAll) this.close()
  }
  get canTakeAll(): boolean { return !this.trades && (this.there > 0 || this.#all('there').some((line) => !isJunk(this.deps.content, line.spec.item))) }

  // ---- how many ----

  ask(side: Side, id: string): void {
    const line = this.line(side, id)
    if (!line || line.most < 2) return
    if (line.because !== null) return this.#owner.complain(line.because)
    this.asking = { side, id, name: line.name, n: Math.max(1, this.on(side, id)), least: this.trades ? 0 : 1, most: line.most }
    this.#owner.changed()
  }
  turn(by: number): void {
    if (!this.asking) return
    const { n, least, most } = this.asking
    this.asking = { ...this.asking, n: Math.max(least, Math.min(most, n + by)) }
    this.#owner.changed()
  }
  /** Takes the number, or leaves everything as it was. */
  settle(yes = true): void {
    const it = this.asking
    this.asking = null
    if (!it || !yes) return this.#owner.changed()
    if (this.trades) this.lay(it.side, it.id, it.n)
    else this.#move(it.side, [it.id], it.n)
  }

  // ---- the counter ----

  /** How many of it lie on the counter. */
  on(side: Side, id: string): number { return this.#laid[side][id] ?? 0 }
  /** So many of it on the counter. */
  lay(side: Side, id: string, n: number): void {
    const line = this.line(side, id)
    const { [id]: _, ...rest } = this.#laid[side]
    this.#laid = { ...this.#laid, [side]: line && line.because === null && n > 0 ? { ...rest, [id]: Math.min(n, line.most) } : rest }
    this.leaving = false
    this.#owner.changed()
  }
  /** What lies on the counter, in the order in which it came there. */
  laid(side: Side): { line: Line; n: number }[] { return Object.entries(this.#laid[side]).flatMap(([id, n]) => { const line = this.line(side, id); return line ? [{ line, n }] : [] }) }
  get #offer(): Offer { return { buys: this.laid('there').map(({ line, n }) => ({ key: line.key, entry: line.entry ?? null, count: n })), sells: this.laid('bag').map(({ line, n }) => ({ key: line.key, count: n })) } }
  get isLaid(): boolean { return Object.keys(this.#laid.there).length + Object.keys(this.#laid.bag).length > 0 }
  /** What the deal comes to. The words on the screen and the handshake go by the same sum. */
  get sum(): Quote | null { return this.shop && quote(this.#world, this.deps, this.shop, this.#offer) }
  /** The same, if so many of what is asked about lay there. */
  get sumThen(): Quote | null {
    const it = this.asking
    if (!it || !this.shop) return null
    const now = this.#laid
    this.#laid = { ...now, [it.side]: { ...now[it.side], [it.id]: it.n } }
    const { sum } = this
    this.#laid = now
    return sum
  }
  /** Why no hands are shaken, in words, or null. */
  get problem(): string | null {
    const { sum } = this
    return !sum?.problem ? null : sum.problem === 'money' ? `${coins(-sum.after, this.deps.content)} short` : `${Math.ceil((sum.weight - sum.most!) * 10) / 10} lb too heavy`
  }
  shake(): void {
    const { shop, problem } = this
    if (!shop) return
    if (!this.isLaid) return this.#owner.complain('nothing lies on the counter yet')
    if (problem) return this.#owner.complain(problem)
    const deal = trade(this.#world, this.deps, shop, this.#offer)
    if (!deal.ok) return this.#owner.complain(deal.because)
    this.#before.push(this.#owner.game)
    this.#laid = { there: {}, bag: {} }
    this.leaving = false
    this.#owner.tell(deal.events, deal.world)
    this.#owner.say(deal.price === 0 ? 'An even trade.' : deal.price < 0 ? `${shop.name} pays ${coins(-deal.price, this.deps.content)}.` : `You pay ${coins(deal.price, this.deps.content)}.`)
  }
  get canUndo(): boolean { return this.#before.length > 0 }
  /** Takes the last deal back. Only until the shop closes. */
  undo(): void {
    const game = this.#before.pop()
    if (!game) return
    this.#laid = { there: {}, bag: {} }
    this.#owner.put(game)
    this.#owner.say('Taken back, as if nothing had happened.')
  }

  // ---- for sale ----

  /** Something in the bag that the next merchant is shown. */
  isForSale(line: Pick<Line, 'key' | 'spec'>): boolean { return isForSale(this.#world, this.deps, line) }
  forSale(ids: readonly string[]): void {
    const because = this.#owner.forSale(ids)
    if (because !== null) this.#owner.complain(because)
  }
  get #waiting(): Line[] { return this.trades ? this.#all('bag').filter((line) => this.isForSale(line) && line.because === null && this.on('bag', line.id) < line.most) : [] }
  /** How many kinds of things are for sale and do not lie on the counter yet. */
  get waiting(): number { return this.#waiting.length }
  /** Everything that is for sale onto the counter, with one press. */
  layOut(): void {
    const lines = this.#waiting
    if (lines.length === 0) return
    this.#laid = { ...this.#laid, bag: { ...this.#laid.bag, ...Object.fromEntries(lines.map((line) => [line.id, line.most])) } }
    this.#owner.say(`On the counter: ${inWords(lines.map((line) => ({ name: line.name, count: line.most })), this.deps.content)}`)
  }

  // ---- one step back ----

  /** B: drops the marks, asks about a full counter, and otherwise closes. */
  leave(): void {
    if (this.marks.ids.length > 0) this.marks = { ...this.marks, ids: [] }
    else if (this.isLaid && !this.leaving) this.leaving = true
    else return this.close()
    this.#owner.changed()
  }
  stay(): void {
    this.leaving = false
    this.#owner.changed()
  }
  close(): void { this.#owner.closed(this.beside) }
}
