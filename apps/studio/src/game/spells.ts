// Preparing spells: what the page shows and what its buttons do. What is possible and when it counts is up to the rules; the page as data is packages/crpg/src/spells.ts.
import { changesTo, fitted, lineOf, LONGEST_LIST_NAME, MOST_LISTS, noRoom, oneLess, oneMore, plansNow, preparedBooks, spellPage, stepBetween, takeBack, type SpellList, type SpellPage, type SpellStep } from '@fukuro/crpg'
import type { GameState, SlotPlan } from '@fukuro/rules'
import type { Desk } from './desk.ts'

/** Names for a list, for whoever has no idea yet. */
export const LIST_NAMES = ['Road', 'Battle', 'Dungeon', 'Town', 'Undead', 'Boss', 'Quiet', 'Fire and noise']
/** One step back: a change of the slots, or of the lists. */
type Step = { spells: SpellStep } | { lists: SpellList[] }
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export class SpellDesk {
  /** Whether the window with the lists is open, and which of them gets another name. */
  listing = false
  naming: number | null = null
  /** What came of the last press. `key` tells two of the same apart. */
  said: { text: string; key: number } | null = null
  #desk: Desk
  #changed: () => void
  #steps: Step[] = []
  /** The book that is open, for those who prepare from two. */
  #book = new Map<string, string>()
  #seen: { state: GameState; pages: Map<string, SpellPage | null>; books: Map<string, string[]> } | null = null

  constructor(desk: Desk, changed: () => void) {
    this.#desk = desk
    this.#changed = changed
  }
  get #session() { return this.#desk.commander.session }
  get #state(): GameState { return this.#session.snapshot.state }
  /** Reading a book costs a little, and every part of the page asks for it. */
  #read() { return (this.#seen = this.#seen?.state === this.#state ? this.#seen : { state: this.#state, pages: new Map(), books: new Map() }) }
  booksOf(who: string): string[] {
    const { state, books } = this.#read()
    let list = books.get(who)
    if (!list) books.set(who, (list = preparedBooks(state, this.#session.content, who)))
    return list
  }
  #pageOf(who: string, book: string): SpellPage | null {
    const { state, pages } = this.#read()
    const key = `${who} ${book}`
    if (!pages.has(key)) pages.set(key, spellPage(state, this.#session.content, who, book))
    return pages.get(key)!
  }
  /** Everybody in the party who prepares spells. */
  get people(): string[] { return this.#desk.party.filter((who) => this.booksOf(who).length > 0) }
  get isThere(): boolean { return this.people.length > 0 }
  /** The book of whoever is selected. Null: they prepare nothing. */
  get page(): SpellPage | null {
    const who = this.#desk.selected
    const books = who ? this.booksOf(who) : []
    const open = who ? this.#book.get(who) : undefined
    const book = open && books.includes(open) ? open : books[0]
    return who && book ? this.#pageOf(who, book) : null
  }
  turnBook(book: string): void {
    if (this.#desk.selected) this.#book.set(this.#desk.selected, book)
    this.#desk.choose(null)
    this.#changed()
  }
  /** Why nothing can be changed now, or null. */
  get problem(): string | null { return this.#state.encounter ? 'Spells are chosen between the fights.' : this.#desk.road ? null : 'Not now.' }
  say(text: string): void {
    this.said = { text: upper(text), key: (this.said?.key ?? 0) + 1 }
    this.#changed()
  }

  // ---- one spell ----

  /** Several orders that are one step back. What fails takes the others with it. */
  #do(...orders: Parameters<NonNullable<Desk['road']>['dress']>[0][]): boolean {
    const { road } = this.#desk
    if (this.problem !== null || !road) return this.say(this.problem ?? 'Not now.'), false
    const before = this.#state
    for (const order of orders) {
      const because = road.dress(order)
      if (because === null) continue
      if (this.#state !== before) road.restore(before)
      return this.say(`${because}.`), false
    }
    this.#steps = [...this.#steps.slice(-60), { spells: stepBetween(before, this.#state) }]
    this.said = null
    return true
  }
  #prepare(spells: SlotPlan[]): boolean {
    const { page } = this
    return page !== null && this.#do({ type: 'prepare', actor: this.#desk.selected!, book: page.book, spells })
  }
  /** What a press on a row does. */
  press(id: string): void {
    const { page } = this
    if (!page) return
    if (page.copies.some((c) => c.item === id)) return this.copy(id)
    this.more(id)
  }
  more(spell: string): void {
    const { page } = this
    const line = page && lineOf(page, spell)
    if (!line) return
    const plan = oneMore(page, spell)
    if (!plan) return this.say(this.problem ?? `${noRoom(page, spell)} Take a spell out first.`)
    if (this.#prepare(plan) && line.goes! > line.level) this.say(`${line.name} takes ${line.takes === 1 ? 'a slot' : `${line.takes} slots`} of level ${line.goes}.`)
    this.#changed()
  }
  less(spell: string, level?: number): void {
    const plan = this.page && oneLess(this.page, spell, level)
    if (plan) this.#prepare(plan)
    this.#changed()
  }
  /** Makes a thing out of a spell, such as a scroll. */
  make({ book, spell, level, item }: { book: string; spell: string; level: number; item: string }): void {
    const { name } = this.#session.content.item(item)
    if (this.#do({ type: 'make-item', actor: this.#desk.selected!, book, spell, level, item })) this.say(`${name} lies in the bag.`)
  }
  copy(item: string): void {
    const { page } = this
    const it = page?.copies.find((c) => c.item === item)
    if (!page || !it || !this.#do({ type: 'copy-spell', actor: this.#desk.selected!, book: page.book, item })) return
    this.#desk.choose(it.spell)
    this.say(`${it.name} is ${page.holder === 'spellbook' ? 'in the book' : `known to the ${page.holder}`} for good. The scroll is used up.`)
  }

  // ---- lists ----

  get lists(): readonly SpellList[] { return this.#session.spellLists }
  #setLists(lists: SpellList[]): void {
    this.#steps = [...this.#steps.slice(-60), { lists: this.#session.spellLists }]
    this.#session.spellLists = lists
    this.#changed()
  }
  open(listing: boolean): void {
    this.listing = listing
    this.naming = null
    this.#changed()
  }
  /** What a list would change, for everybody it knows. */
  differences(i: number): { who: string; name: string; changes: { spell: string; by: number }[] }[] {
    return this.#plansOf(i).map(({ who, plans }) => ({ who, name: this.#state.creatures[who]!.name, changes: plans.flatMap(({ now, plan }) => changesTo(now, plan)) }))
  }
  #plansOf(i: number): { who: string; plans: { book: string; now: SlotPlan[]; plan: SlotPlan[] }[] }[] {
    const { plans = {} } = this.lists[i] ?? {}
    return this.people.filter((who) => plans[who]).map((who) => ({
      who, plans: this.booksOf(who).flatMap((book) => { const page = this.#pageOf(who, book); const plan = plans[who]![book]; return page && plan ? [{ book, now: page.plan, plan: fitted(page, plan) }] : [] }),
    }))
  }
  /** Lays out a list, for the whole party at once. */
  take(i: number): void {
    const orders = this.#plansOf(i).flatMap(({ who, plans }) => plans.filter(({ now, plan }) => changesTo(now, plan).length > 0).map(({ book, plan }) => ({ type: 'prepare' as const, actor: who, book, spells: plan })))
    if (orders.length === 0) return this.say('It lies like that already.')
    if (!this.#do(...orders)) return
    this.listing = false
    const waits = this.people.reduce((n, who) => n + this.booksOf(who).reduce((m, book) => m + this.#pageOf(who, book)!.slots.slice(1).flat().filter((s) => s.spell && !s.ready && !s.more).length, 0), 0)
    this.say(waits > 0 ? `Done. ${waits === 1 ? 'One slot waits' : `${waits} slots wait`} for the next night.` : 'Done. All of it is ready.')
  }
  /** Remembers what lies in the slots of everybody now, in the place of a list or as a new one. */
  keep(i: number | null = null): void {
    const plans = plansNow(this.#state, this.#session.content, this.people)
    if (i !== null) {
      const { name } = this.lists[i]!
      // Whoever stays at home keeps their part of it.
      this.#setLists(this.lists.map((l, n) => (n === i ? { name, plans: { ...l.plans, ...plans } } : l)))
      return this.say(`"${name}" is now what lies in the slots.`)
    }
    if (this.lists.length >= MOST_LISTS) return this.say(`${MOST_LISTS} lists are the most.`)
    const free = LIST_NAMES.find((n) => !this.lists.some((l) => l.name === n)) ?? `List ${this.lists.length + 1}`
    this.#setLists([...this.lists, { name: free, plans }])
    this.name(this.lists.length - 1)
  }
  /** Opens the question for the name of a list, or closes it. */
  name(i: number | null): void {
    this.naming = i
    this.#changed()
  }
  rename(i: number, name: string): void {
    const text = name.trim().slice(0, LONGEST_LIST_NAME)
    this.naming = null
    if (text && text !== this.lists[i]?.name) this.#setLists(this.lists.map((l, n) => (n === i ? { ...l, name: text } : l)))
    else this.#changed()
  }
  remove(i: number): void {
    const list = this.lists[i]
    if (!list) return
    this.#setLists(this.lists.filter((l) => l !== list))
    this.say(`"${list.name}" is gone. Undo brings it back.`)
  }

  // ---- taking it back ----

  get canUndo(): boolean {
    const step = this.#steps.at(-1)
    return step !== undefined && (!('spells' in step) || takeBack(this.#state, step.spells) !== null)
  }
  undo(): void {
    const step = this.#steps.at(-1)
    const back = step && 'spells' in step ? takeBack(this.#state, step.spells) : null
    if (!step || ('spells' in step && !back)) return this.say('There is nothing to take back.')
    const because = back ? this.#desk.road?.restore(back) ?? null : null
    if (because !== null) return this.say(`${because}.`)
    this.#steps = this.#steps.slice(0, -1)
    if ('lists' in step) this.#session.spellLists = step.lists
    this.said = null
    this.#changed()
  }
}
