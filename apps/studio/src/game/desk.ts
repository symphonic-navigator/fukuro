// What the player has in front of them during a fight: the party, the skill bars, the open page, and what is being carried.
// Knows nothing about React and nothing about pixels, so mouse, keys and controller all go through here.
import { clearSlot, defaultBar, freeSlot, keyOf, putInBar, WHEEL_SIZE, type Ability, type Bar, type Category, type Shortcut, type Sort } from '@fukuro/crpg'
import type { LevelUp } from '@fukuro/rules'
import type { Press } from '@fukuro/ui'
import type { Commander } from './commander.ts'

export const PAGES = ['hero', 'level', 'portrait', 'gear', 'skills'] as const
export type PageId = (typeof PAGES)[number]
/** Pages behind the one of the hero. From there a step back leads to it. */
export const isBehind = (page: PageId | null | undefined): boolean => page === 'level' || page === 'portrait'
/** `party` chooses a hero, `orders` tells all of them what to do. */
export type WheelKind = 'party' | 'orders' | 'menu' | 'skills'
export { WHEEL_SIZE } from '@fukuro/crpg'

/** An item as anybody can describe it, whether it is somebody's already or stands on a shelf. */
export interface ItemLike { base: string; name?: string | null; enhancement?: number; masterwork?: boolean; properties?: string[] }
export interface Held { item: ItemLike; /** Its id in the game, if it has one. */ id: string | null; count: number; from: string }
export interface ItemPlace {
  /** Why it can't be put there, or null. `to` is the whole name of the place. */
  problem(held: Held, to: string): string | null
  put(held: Held, to: string): void
}

/** What heroes can do while nobody fights. */
export interface Road {
  /** Why they cannot do it now, or null. */
  problemOf(who: string, ability: Ability): string | null
  /** Does it, or waits for a click on whom it is meant for. Says what is in the way. */
  begin(who: string, ability: Ability): string | null
  /** Is this what waits for a click? */
  isReady(ability: Ability): boolean
  forgetDeed(): void
}

export interface Pack { sort: Sort; turned: boolean; picks: readonly string[]; /** How many of a stack? */ asking: { key: string; n: number; most: number } | null; /** What else can be done with it. */ more: boolean }
const PACK: Pack = { sort: 'category', turned: false, picks: [], asking: null, more: false }

export class Desk {
  readonly commander: Commander
  /** Set while a story is played. */
  road: Road | null = null
  /** Whose bar and pages are shown. */
  selected: string | null = null
  /** Hears whom the player has picked, not who was selected because their turn began. */
  picked: ((id: string) => void) | null = null
  page: PageId | null = null
  /** The page that opens next time. */
  #last: PageId = 'skills'
  /** Levels somebody is still thinking about, by hero. They wait while the window is closed. */
  readonly plans = new Map<string, LevelUp>()
  /** What the pages show closely. */
  chosen: string | null = null
  /** What somebody has clicked: the pages go back to it when the mouse points at nothing. */
  marked: string | null = null
  /** The thing in the hand, and the slot it was taken from. */
  carried: { shortcut: Shortcut; from: number | null } | null = null
  /** The item in the hand, and where it was taken from. */
  held: Held | null = null
  /** What takes items, by the first part of its name: "worn" for "worn:armor". Every window brings its own. */
  readonly itemPlaces = new Map<string, ItemPlace>()
  wheel: { kind: WheelKind; picked: number | null } | null = null
  /** The slot of the wheel that the shoulder buttons have brought up. What has to be aimed is armed by that; the others wait for the button. */
  ready: number | null = null
  /** What the bag shows: one kind of things, or all. */
  kind: Category | null = null
  /** How the bag is sorted, what is picked in it to go together, by the keys of the stacks, and what is asked about it. */
  pack: Pack = PACK
  /** Why something didn't work, until something else happens. */
  complaint: string | null = null
  #auto = new Map<string, { bar: Bar; known: Set<string> }>()
  #seen = new Map<string, Ability>()
  #actor: string | null = null
  #changed: () => void
  #kept: (bars: Record<string, Bar>) => void

  constructor(commander: Commander, changed: () => void = () => {}, kept: (bars: Record<string, Bar>) => void = () => {}) {
    this.commander = commander
    this.#changed = changed
    this.#kept = kept
    this.follow()
  }

  // ---- the party ----

  /** Everyone on the side of the heroes, and whoever else the player plays. */
  get party(): string[] {
    const { creatures, encounter, party } = this.commander.session.snapshot.state
    if (!encounter) return party.filter((m) => m.as !== 'reserve' && creatures[m.creature]).map((m) => m.creature)
    return Object.values(creatures).filter((c) => (c.side === 'heroes' || c.controller === 'player') && encounter.positions[c.id]).map((c) => c.id)
  }
  /** After every change of the fight: whoever begins a turn is selected, and nobody stays selected who is gone. */
  follow(): void {
    const { actor } = this.commander
    if (actor && actor !== this.#actor) {
      this.selected = actor
      this.ready = null
      this.complaint = null
      this.carried = null
    }
    // While something plays nobody has an order to give, but it is still the same turn.
    if (!this.commander.session.snapshot.busy) this.#actor = actor
    const { party } = this
    if (!this.selected || !party.includes(this.selected)) this.selected = party[0] ?? null
  }
  /** Selects a hero. If they can act right now, they take over. */
  select(id: string): void {
    if (id !== this.selected) this.road?.forgetDeed()
    this.complaint = null
    this.carried = null
    this.ready = null
    this.selected = id
    this.chosen = null
    if (!this.commander.switchTo(id)) this.#changed()
    this.picked?.(id)
  }
  /** The next hero; while some of them share the time, the next one of these. */
  next(way: 1 | -1 = 1): void {
    const { group } = this.commander
    const list = group.length > 1 && this.selected && group.includes(this.selected) && this.page === null ? this.party.filter((id) => group.includes(id)) : this.party
    const index = list.indexOf(this.selected ?? '')
    const id = list[(index + way + list.length) % list.length]
    if (id && id !== this.selected) this.select(id)
  }

  // ---- the bar ----

  bar(id: string): Bar {
    const own = this.commander.session.bars[id]
    if (own) return own
    const abilities = this.commander.kitOf(id)
    let auto = this.#auto.get(id)
    if (!auto) {
      if (abilities.length === 0) return defaultBar([])
      auto = { bar: defaultBar(abilities), known: new Set(abilities.map((a) => a.key)) }
      this.#auto.set(id, auto)
    }
    // A bar nobody has touched takes in what is new, but nothing in it changes its place.
    for (const ability of abilities) {
      if (auto.known.has(ability.key)) continue
      auto.known.add(ability.key)
      const slot = freeSlot(auto.bar)
      if (slot !== null) auto.bar = putInBar(auto.bar, slot, ability.shortcut)
    }
    return auto.bar
  }
  /** Nobody fights: what is used goes to the story. */
  get onTheRoad(): boolean { return this.commander.session.snapshot.state.encounter === null }
  /** Is this what is being aimed right now? */
  isAimed(ability: Ability): boolean { return this.onTheRoad ? this.road?.isReady(ability) ?? false : this.commander.isArmed(ability) }
  isOwn(id: string): boolean { return this.commander.session.bars[id] !== undefined }
  /** What lies in the slots. What the hero no longer has stays in its place and says so. */
  slots(id: string): (Ability | null)[] {
    const abilities = new Map(this.commander.kitOf(id).map((a) => [a.key, a]))
    for (const [key, ability] of abilities) this.#seen.set(`${id} ${key}`, ability)
    return this.bar(id).map((shortcut) => {
      if (!shortcut) return null
      const key = keyOf(shortcut)
      const known = abilities.get(key)
      if (known) return this.onTheRoad ? { ...known, problem: this.road?.problemOf(id, known) ?? null } : known
      const old = this.#seen.get(`${id} ${key}`)
      const base = { key, shortcut, group: 'ability', name: nameOf(shortcut, this.commander.session.content), text: '', cost: 'free', on: null, range: 0, action: null, weapon: null, item: null, spell: null } as const
      return { ...base, ...old, left: 0, problem: 'not there now' }
    })
  }
  #setBar(id: string, bar: Bar | null): void {
    const { session } = this.commander
    const { [id]: _, ...others } = session.bars
    session.bars = bar ? { ...others, [id]: bar } : others
    if (!bar) this.#auto.delete(id)
    this.#kept(session.bars)
    this.#changed()
  }
  put(slot: number, shortcut: Shortcut, from: number | null = null): void {
    if (this.selected) this.#setBar(this.selected, putInBar(this.bar(this.selected), slot, shortcut, from))
  }
  /** Puts something into the first empty slot. Says whether there was one. */
  add(shortcut: Shortcut): boolean {
    if (!this.selected) return false
    const bar = this.bar(this.selected)
    if (bar.some((s) => s && keyOf(s) === keyOf(shortcut))) return this.complain('already on the bar'), false
    const slot = freeSlot(bar)
    if (slot === null) return this.complain('the bar is full'), false
    this.put(slot, shortcut)
    return true
  }
  clear(slot: number): void {
    if (this.selected && this.bar(this.selected)[slot]) this.#setBar(this.selected, clearSlot(this.bar(this.selected), slot))
  }
  reset(): void { if (this.selected) this.#setBar(this.selected, null) }

  // ---- carrying ----

  take(shortcut: Shortcut, from: number | null = null): void {
    this.carried = { shortcut, from }
    this.complaint = null
    this.#changed()
  }
  /** Lays down what is carried. Without a slot it goes back to where it was. */
  lay(slot: number | null): boolean {
    const { carried } = this
    if (!carried) return false
    this.carried = null
    if (slot === null) this.#changed()
    else this.put(slot, carried.shortcut, carried.from)
    return true
  }

  /** Takes an item in the hand, or lets it go. */
  hold(held: Held | null): void {
    this.held = held
    if (held) this.complaint = null
    this.#changed()
  }
  /** Whether the item in the hand could go there. */
  welcomes(to: string): boolean { return this.held !== null && this.held.from !== to && this.itemPlaces.get(to.split(':')[0]!)?.problem(this.held, to) === null }
  /** Puts an item where it was dropped. Outside of all places nothing happens. */
  putDown(held: Held, to: string | null): void {
    this.held = null
    const place = to === null || to === held.from ? undefined : this.itemPlaces.get(to.split(':')[0]!)
    const problem = place?.problem(held, to!)
    if (problem) return this.complain(`Not possible: ${problem}.`)
    place?.put(held, to!)
    this.#changed()
  }

  // ---- using ----

  complain(text: string): void {
    this.complaint = text
    this.#changed()
  }
  /** Uses what lies in a slot. Says whether it worked. */
  use(slot: number): boolean {
    const ability = this.selected ? this.slots(this.selected)[slot] : null
    return ability ? this.useAbility(ability) : false
  }
  /** Shows only one kind of things in the bag. The kinds that are empty are left out on the way round. */
  sift(kind: Category | null): void {
    this.kind = kind
    this.#changed()
  }
  setPack(part: Partial<Pack>): void {
    this.pack = { ...this.pack, ...part }
    this.#changed()
  }
  /** Picks a stack of the bag to go with others, or lets it go. */
  pick(key: string, on = !this.pack.picks.includes(key)): void { this.setPack({ picks: on ? [...new Set([...this.pack.picks, key])] : this.pack.picks.filter((it) => it !== key) }) }
  /** The next or the last thing of the wheel that is possible now. Between them stands the plain blow. */
  turnSkill(way: 1 | -1): void {
    const { commander, selected } = this
    if (!selected || commander.actor !== selected) return
    const slots = this.slots(selected).slice(0, WHEEL_SIZE)
    const stops = [null, ...slots.flatMap((a, i) => (a && a.problem === null ? [i] : []))]
    const armed = slots.findIndex((a) => a !== null && commander.isArmed(a))
    const now = stops.indexOf(armed >= 0 ? armed : this.ready)
    const next = stops[(Math.max(0, now) + way + stops.length) % stops.length]!
    commander.arm(null)
    this.ready = next
    if (next !== null && commander.aims(slots[next]!)) commander.use(slots[next]!.shortcut)
    this.#changed()
  }
  /** Puts away what the shoulder buttons have brought up. */
  unready(): boolean {
    if (this.ready === null) return false
    this.ready = null
    this.#changed()
    return true
  }
  useAbility(ability: Ability): boolean {
    this.ready = null
    const { commander, selected } = this
    const name = (id: string) => commander.session.snapshot.state.creatures[id]!.name
    if (this.onTheRoad) {
      const problem = selected && this.road ? this.road.begin(selected, ability) : 'only in a fight'
      if (problem) return this.complain(`${ability.name}: ${problem}.`), false
      this.complaint = null
      this.page = null
      this.#changed()
      return true
    }
    if (selected && commander.actor !== selected) return this.complain(`It is not the turn of ${name(selected)}.`), false
    const problem = commander.use(ability.shortcut)
    if (problem) return this.complain(`${ability.name}: ${problem}.`), false
    this.complaint = null
    this.page = null
    this.#changed()
    return true
  }

  // ---- pages ----

  open(page: PageId = this.#last, chosen: string | null = null): void {
    this.page = page
    this.chosen = chosen
    this.marked = null
    this.pack = { ...this.pack, picks: [], asking: null, more: false }
    if (!isBehind(page)) this.#last = page
    this.#changed()
  }
  toggle(page?: PageId): void {
    if (this.page !== null && (page === undefined || page === this.page)) this.close()
    else this.open(page)
  }
  close(): boolean {
    if (this.page === null) return false
    this.page = null
    this.carried = null
    this.held = null
    this.chosen = null
    this.marked = null
    this.pack = { ...this.pack, picks: [], asking: null, more: false }
    this.#changed()
    return true
  }
  /** The page an ability stands on. */
  openAt(ability: Ability): void { this.open('skills', ability.key) }
  /** What somebody would choose for their next level. Null: they have, or think again. */
  plan(id: string, up: LevelUp | null): void {
    if (up) this.plans.set(id, up)
    else this.plans.delete(id)
    this.#changed()
  }
  /** The mouse points at something, or at nothing any more. What is marked stays marked. */
  glance(key: string | null): void { this.#show(key ?? this.marked) }
  /** A click: it stays in view until something else is marked or chosen. */
  mark(key: string | null): void {
    this.marked = key
    this.#show(key)
  }
  /**
   * Whether a press on a thing does something, or only shows it. A click shows, so that nothing jumps away under the mouse; a double click does it.
   * A finger can't point first, so its first touch shows and the second one does it. A controller has pointed already, and reads what the button does.
   */
  does(press: Press, key: string): boolean { return press === 'button' ? this.chosen === key : press !== 'click' && this.marked === key }
  choose(key: string | null): void {
    this.marked = null
    this.#show(key)
  }
  #show(key: string | null): void {
    if (this.chosen === key) return
    this.chosen = key
    this.#changed()
  }

  setWheel(wheel: Desk['wheel']): void {
    if (JSON.stringify(wheel) === JSON.stringify(this.wheel)) return
    this.wheel = wheel
    this.#changed()
  }
}
const nameOf = (s: Shortcut, content: { action(id: string): { name: string }; item(id: string): { name: string } }): string => {
  try {
    return s.kind === 'spell' ? content.action(s.spell).name : s.kind === 'action' ? content.action(s.action).name : s.kind === 'potion' || s.kind === 'device' ? content.item(s.base).name : s.kind === 'attack' ? 'Attack' : s.kind
  } catch { return 'Unknown' }
}
