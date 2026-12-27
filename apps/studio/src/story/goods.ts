// The window with two sides: the bag, and what lies beside it. A chest, a fallen enemy, the shelf of a merchant.
import {
  CATEGORIES, bids, buy, coins, dropItems, load, moneyIn, mostOf, moveItems, moveMoney, sell, SORTS, sortStacks, stacksOf, takeAll, wares, filled,
  type Category, type GoodsDeps, type RunDeps, type Sort, type Stack, type StoryWorld,
} from '@fukuro/crpg'
import { BAG, itemsIn } from '@fukuro/rules'
import type { Game, OutsideEvent, Shop, Story } from '@fukuro/story'

type World = StoryWorld
/** What is open besides the bag. */
export type Beside =
  | { kind: 'containers'; name: string; ids: string[] }
  | { kind: 'shop'; merchant: string; by: string | null; /** A conversation waits until the shop closes. */ waited: boolean }
/** The other side, or the bag. */
export type Side = 'there' | 'bag'
export interface View { filter: Category | null; sort: Sort; turned: boolean }
/** One line in a list, and what a press on it does. */
export interface Line extends Stack {
  /** What one press does, in a word. Null: nothing, and then there is a reason. */
  does: string | null
  because: string | null
  /** How many one press moves, and how many it could be at most. */
  one: number
  most: number
  /** The entry in the stock, for something on a shelf. */
  entry?: string | null
  /** Null: there is no end. */
  left?: number | null
}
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
  changed(): void
  closed(beside: Beside): void
}

export class Counter {
  readonly beside: Beside
  readonly views: Record<Side, View> = { there: { filter: null, sort: 'category', turned: false }, bag: { filter: null, sort: 'category', turned: false } }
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
    return { content: deps.content, limit: story.content.settings['bag-limit'], quest: (base) => !story.mayLose(game, base) }
  }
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
  get name(): string { return this.beside.kind === 'containers' ? this.beside.name : this.beside.kind === 'shop' ? (this.shop?.name ?? '') : 'The bag' }
  get money(): string { return coins(moneyIn(this.#world, BAG)) }
  /** Money that lies on the other side. */
  get there(): number { return this.beside.kind === 'containers' ? this.beside.ids.reduce((sum, id) => sum + moneyIn(this.#world, id), 0) : 0 }
  get weight(): { now: number; most: number | null } { return load(this.#world, this.deps) }

  /** Everything on one side, before any filter. */
  all(side: Side): Line[] {
    const { game } = this.#owner
    const known = this.#lines.get(side)
    if (known?.game === game) return known.lines
    const lines = side === 'bag' ? this.#bag() : this.#there()
    this.#lines.set(side, { game, lines })
    return lines
  }
  #bag(): Line[] {
    const { beside, deps } = this
    if (beside.kind === 'shop') {
      const { shop } = this
      return shop ? bids(this.#world, deps, shop).map((bid) => ({ ...bid, does: bid.price === null ? null : 'Sell', because: bid.because, one: 1, most: bid.count })) : []
    }
    const does = 'Put in'
    return stacksOf(deps, itemsIn(this.#world.game, BAG)).map((stack) => {
      const kept = stack.category === 'quest'
      return { ...stack, does: kept ? null : does, because: kept ? 'This may still be needed.' : null, one: stack.count, most: stack.count }
    })
  }
  #there(): Line[] {
    const { beside, deps } = this
    if (beside.kind === 'containers') return stacksOf(deps, beside.ids.flatMap((id) => itemsIn(this.#world.game, id))).map((stack) => ({ ...stack, does: 'Take', because: null, one: stack.count, most: stack.count }))
    const { shop } = this
    if (!shop) return []
    return wares(this.#world, deps, shop).map((ware) => {
      const most = mostOf(this.#world, deps, ware)
      const because = most >= 1 ? null : ware.price > moneyIn(this.#world, BAG) ? 'Not enough money.' : 'The bag is full.'
      return { ...ware, does: because === null ? 'Buy' : null, because, one: 1, most: ware.left === null ? 1 : most }
    })
  }
  /** What is shown of it, in order. */
  lines(side: Side): Line[] {
    const { filter, sort, turned } = this.views[side]
    return sortStacks(this.all(side), sort, turned).filter((line) => filter === null || line.category === filter)
  }
  filled(side: Side): Set<Category> { return filled(this.all(side)) }
  look(side: Side, view: Partial<View>): void {
    this.views[side] = { ...this.views[side], ...view }
    this.#owner.changed()
  }
  /** The next kind of things there is, for a controller. */
  sift(side: Side, way: 1 | -1): void {
    const there = this.filled(side)
    const kinds = [null, ...CATEGORIES.map((c) => c.id).filter((id) => there.has(id))]
    this.look(side, { filter: kinds[(Math.max(0, kinds.indexOf(this.views[side].filter)) + way + kinds.length) % kinds.length]! })
  }
  /** The next order, for a controller. */
  resort(side: Side): void {
    const at = SORTS.findIndex((s) => s.id === this.views[side].sort)
    this.look(side, { sort: SORTS[(at + 1) % SORTS.length]!.id, turned: false })
  }

  /** What a press on a line does: takes, puts, buys or sells. */
  press(side: Side, line: Line, count = line.one): void {
    if (line.does === null) return this.#owner.complain(line.because ?? 'not possible')
    const { beside, deps } = this
    const n = Math.min(count, Math.max(1, line.most))
    if (beside.kind === 'shop') {
      const { shop } = this
      if (!shop) return
      const deal = side === 'bag' ? sell(this.#world, deps, shop, line.key, n) : buy(this.#world, deps, shop, { key: line.key, entry: line.entry ?? null }, n)
      if (!deal.ok) return this.#owner.complain(deal.because)
      this.#before.push(this.#owner.game)
      return this.#owner.tell([deal.event], deal.world)
    }
    const items = line.items.slice(0, n)
    const moved = side === 'there' ? moveItems(this.#world, deps, BAG, items)
      : beside.kind === 'containers' ? moveItems(this.#world, deps, beside.ids[0]!, items)
        : this.#owner.leader === null ? { ok: false as const, because: 'nobody is there' } : dropItems(this.#world, { ...deps, ground: this.#owner.deps.ground }, this.#owner.leader, items)
    if (!moved.ok) return this.#owner.complain(moved.because)
    this.#owner.tell([], moved.world)
    if (moved.left > 0) this.#owner.complain('the bag is full')
  }
  takeMoney(): void {
    if (this.beside.kind !== 'containers') return
    this.#owner.tell([], this.beside.ids.reduce((world, id) => moveMoney(world, this.deps, id, BAG), this.#world))
  }
  takeAll(): void {
    if (this.beside.kind !== 'containers') return
    const { world, left } = takeAll(this.#world, this.deps, this.beside.ids)
    if (world !== this.#world) this.#owner.tell([], world)
    if (left > 0) this.#owner.complain('the bag is full')
    else this.close()
  }
  get canTakeAll(): boolean { return this.beside.kind === 'containers' && (this.there > 0 || this.all('there').length > 0) }
  get canUndo(): boolean { return this.#before.length > 0 }
  /** Takes the last deal back. Only until the shop closes. */
  undo(): void {
    const game = this.#before.pop()
    if (game) this.#owner.put(game)
  }
  close(): void { this.#owner.closed(this.beside) }
}
