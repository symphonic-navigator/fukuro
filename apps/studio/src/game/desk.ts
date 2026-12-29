// What the player has in front of them: the party, the action bar of each hero, the open page, and what is being carried.
// Knows nothing about React and nothing about pixels, so mouse, keys and controller all go through here.
import { bundle, defaultBar, everything, front, groundBook, isGroup, join, keyOf, lay, leap, MOST, placeOf, stepIn, stepOn, takeIn, used, whatAt, offBar, steeredBy, type Ability, type Bar, type Category, type BarPlace, type GroundPage, type Shortcut, type Sort, type Way, type What } from '@fukuro/crpg'
import type { AnyCommand, GameState, HandSets, LevelUp, Slot } from '@fukuro/rules'
import type { Press } from '@fukuro/ui'
import type { Commander } from './commander.ts'
import { BestiaryDesk } from './bestiary.ts'
import { PrepDesk, type PrepRoad } from './preparing.ts'
import { SpellDesk } from './spells.ts'

export const PAGES = ['hero', 'level', 'portrait', 'reactions', 'gear', 'skills', 'spells', 'preparations', 'bestiary', 'grounds', 'companions'] as const
/** One of ours, or a page that the game brings. */
export type PageId = (typeof PAGES)[number] | (string & {})
/** Pages behind the one of the hero. From there a step back leads to it. */
export const isBehind = (page: PageId | null | undefined): boolean => page === 'level' || page === 'portrait' || page === 'reactions'
/** `party` chooses a hero, `orders` tells all of them what to do, `sets` changes what the hero holds. */
export type WheelKind = 'party' | 'orders' | 'menu' | 'sets'
/** So many places a wheel has. */
export const WHEEL_SIZE = 8
/** What lies in a place of the bar. `front` is what one sees, and what is done first. */
export interface Cell { group: boolean; all: Ability[]; front: Ability }
/** How long the mouse, a finger or a number rests on a stance until it is locked, in milliseconds. */
export const LOCK = 350
/** Groups on the right side of the bar grow to the left. */
export const flips = (slot: number): boolean => slot >= 8

/** An item as anybody can describe it, whether it is somebody's already or stands on a shelf. */
export interface ItemLike { base: string; name?: string | null; enhancement?: number; masterwork?: boolean; properties?: string[]; charges?: number | undefined }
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
  /** Something waits for a click. */
  readonly aims: boolean
  /** Takes back the last one chosen, or puts away what waits for a click. Says whether there was anything. */
  cancel(): boolean
  forgetDeed(): void
  /** Does what the rules allow at any time between fights, such as putting something on. Says why not. */
  dress(command: AnyCommand): string | null
  /** Puts the game back to how it was before such a change. Says why not. */
  restore(state: GameState): string | null
  /** Getting the party ready, if this story can do that. */
  readonly ready?: PrepRoad
}

/** A question about weapon sets: whose place a piece shall take, whether other sets want it too, and whether another hero gives it away. */
export type SetsAsk = { is: 'replace'; item: string } | { is: 'also'; old: string; item: string; where: readonly number[] } | { is: 'from'; item: string; slot: Slot | null; set: number | null }
export interface Pack { sort: Sort; turned: boolean; picks: readonly string[]; /** How many of a stack? */ asking: { key: string; n: number; most: number } | null; /** What else can be done with it. */ more: boolean; ask: SetsAsk | null }
const PACK: Pack = { sort: 'category', turned: false, picks: [], asking: null, more: false, ask: null }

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
  #next: PageId = 'skills'
  /** Levels somebody is still thinking about, by hero. They wait while the window is closed. */
  readonly plans = new Map<string, LevelUp>()
  /** The page for preparing spells. */
  readonly spells: SpellDesk
  /** What the party casts on itself, planned once. */
  readonly preparing: PrepDesk
  /** Whom the party has met, and looking closely at somebody in a fight. */
  readonly bestiary: BestiaryDesk
  /** The page of reactions is about everybody, and not only about whoever is selected. */
  everybody = false
  /** What the pages show closely. */
  chosen: string | null = null
  /** What somebody has clicked: the pages go back to it when the mouse points at nothing. */
  marked: string | null = null
  /** Where the light of a controller is in the bar. `i` is the place inside the open group. */
  light: BarPlace | null = null
  /** The place the mouse is on. */
  over: BarPlace | null = null
  /** The place whose group is open. */
  opened: number | null = null
  /** The bar was left for the book, to change it: afterwards one is back in the bar. */
  changing = false
  /** The skill or the group in the hand, and the place it was taken from. Null: from the book. */
  carried: { what: What; from: BarPlace | null } | null = null
  /** Skills marked in the book to become a group, by their keys. */
  marks: readonly string[] = []
  /** The book shows only one kind of skills, or all. */
  sort: string | null = null
  /** The item in the hand, and where it was taken from. */
  held: Held | null = null
  /** What takes items, by the first part of its name: "worn" for "worn:armor". Every window brings its own. */
  readonly itemPlaces = new Map<string, ItemPlace>()
  wheel: { kind: WheelKind; picked: number | null } | null = null
  /** What the bag shows: one kind of things, or all. */
  kind: Category | null = null
  /** How the bag is sorted, what is picked in it to go together, by the keys of the stacks, and what is asked about it. */
  pack: Pack = PACK
  /** The weapon sets as they were when the page of gear was opened, by hero: the way back. */
  readonly outset = new Map<string, HandSets>()
  /** Why something didn't work, until something else happens. */
  complaint: string | null = null
  /** What each hero did last from the bar, for doing it again. */
  #last = new Map<string, Shortcut>()
  /** Where the skill lies that is being aimed. */
  #came: BarPlace | null = null
  /** How the bars were before they were changed. */
  #before: { id: string; bar: Bar | null }[] = []
  #auto = new Map<string, { bar: Bar; known: Set<string> }>()
  #seen = new Map<string, Ability>()
  #actor: string | null = null
  #crew: { state: GameState; ids: string[] } | null = null
  #changed: () => void
  #kept: (bars: Record<string, Bar>) => void

  constructor(commander: Commander, changed: () => void = () => {}, kept: (bars: Record<string, Bar>) => void = () => {}) {
    this.commander = commander
    this.#changed = changed
    this.#kept = kept
    this.spells = new SpellDesk(this, changed)
    this.preparing = new PrepDesk(this, changed)
    this.bestiary = new BestiaryDesk(this, changed)
    commander.did = (who, what) => this.did(who, what)
    commander.choosing = () => this.page === null && (this.light !== null || this.opened !== null)
    commander.looksAt = () => { const at = this.light ?? this.over; return at && this.page === null && this.selected === commander.actor ? this.abilityAt(at) : null }
    this.follow()
  }

  // ---- the party ----

  /** Everyone on the side of the heroes, also whoever is not their own master right now, and whoever else the player plays. */
  get party(): string[] {
    const { creatures, encounter, party } = this.commander.session.snapshot.state
    if (!encounter) return party.filter((m) => m.as !== 'reserve' && creatures[m.creature]).map((m) => m.creature)
    const { state } = this.commander.session.snapshot
    // Asked many times for every picture, and only another state has another answer.
    if (this.#crew?.state !== state) this.#crew = { state, ids: Object.values(creatures).filter((c) => encounter.positions[c.id] && (c.side === 'heroes' || steeredBy(state, this.commander.session.content, c.id) === 'player')).map((c) => c.id) }
    return [...this.#crew.ids]
  }
  /** After every change of the fight: whoever begins a turn is selected, and nobody stays selected who is gone. */
  follow(): void {
    const { actor } = this.commander
    if (actor && actor !== this.#actor) {
      const other = this.selected !== actor
      this.selected = actor
      this.complaint = null
      this.carried = null
      this.#came = null
      if (other) this.#turnBar()
    }
    // While something plays nobody has an order to give, but it is still the same turn.
    if (!this.commander.session.snapshot.busy) this.#actor = actor
    const { party } = this
    if (!this.selected || !party.includes(this.selected)) this.selected = party[0] ?? null
  }
  /** Selects a hero. If they can act right now, they take over. */
  select(id: string): void {
    // On the score somebody can write for heroes whose turn comes later, too.
    const { score } = this.commander.session
    if (score.writer && score.writer.who !== id) score.turnTo(id)
    if (id !== this.selected) this.road?.forgetDeed()
    const other = id !== this.selected
    this.complaint = null
    this.carried = null
    this.selected = id
    this.chosen = null
    this.#came = null
    if (other) this.#turnBar()
    if (!this.commander.switchTo(id)) this.#changed()
    this.picked?.(id)
  }
  /** The next hero; while some of them share the time, the next one of these. */
  next(way: 1 | -1 = 1): void {
    const { score } = this.commander.session
    if (score.open && this.page === null) {
      if (score.step(way)) this.select(score.writer!.who)
      return
    }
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
      auto.bar = takeIn(auto.bar, ability.shortcut)
    }
    return auto.bar
  }
  /** Nobody fights: what is used goes to the story. */
  get onTheRoad(): boolean { return this.commander.session.snapshot.state.encounter === null }
  /** Is this what is being aimed right now? */
  isAimed(ability: Ability): boolean { return this.onTheRoad ? this.road?.isReady(ability) ?? false : this.commander.isArmed(ability) }
  isOwn(id: string): boolean { return this.commander.session.bars[id] !== undefined }
  /** What lies in the places. What the hero no longer has stays where it is and says so. */
  cells(id: string): (Cell | null)[] {
    const abilities = new Map(this.commander.kitOf(id).map((a) => [a.key, a]))
    for (const [key, ability] of abilities) this.#seen.set(`${id} ${key}`, ability)
    const see = (shortcut: Shortcut): Ability => {
      const key = keyOf(shortcut)
      const known = abilities.get(key)
      if (known) return this.onTheRoad ? { ...known, problem: this.road?.problemOf(id, known) ?? null } : known
      const old = this.#seen.get(`${id} ${key}`)
      const base = { key, shortcut, group: 'ability', name: nameOf(shortcut, this.commander.session.content), text: '', cost: 'free', nobody: null, on: null, range: 0, action: null, weapon: null, item: null, spell: null } as const
      return { ...base, ...old, left: 0, problem: 'not there now' }
    }
    return this.bar(id).map((it) => (it ? { group: isGroup(it), all: everything(it).map(see), front: see(front(it)!) } : null))
  }
  /** What is at a place of whoever is selected. */
  abilityAt({ slot, i }: BarPlace): Ability | null {
    const cell = this.selected ? this.cells(this.selected)[slot] : null
    return (i === undefined ? cell?.front : cell?.all[i]) ?? null
  }
  get #own(): Bar { return this.selected ? this.bar(this.selected) : defaultBar([]) }
  #setBar(id: string, bar: Bar | null, undone = false): void {
    const { session } = this.commander
    if (!undone) this.#before = [...this.#before.slice(-30), { id, bar: session.bars[id] ?? null }]
    const { [id]: _, ...others } = session.bars
    session.bars = bar ? { ...others, [id]: bar } : others
    if (!bar) this.#auto.delete(id)
    this.#kept(session.bars)
    this.#changed()
  }

  // ---- walking through the bar ----

  /** Another hero has another bar. */
  #turnBar(): void {
    this.opened = null
    this.marks = []
    if (this.light) this.light = { slot: this.page === null ? this.#begins() : this.light.slot }
  }
  /** Where the light begins: on what this hero did last. */
  #begins(): number {
    const bar = this.#own
    const last = this.selected ? this.#last.get(this.selected) : undefined
    return (last && placeOf(bar, last)?.slot) ?? Math.max(0, bar.findIndex(Boolean))
  }
  enterBar(at: BarPlace | null = null): void {
    const there = at && this.#own[at.slot]
    this.opened = there && at.i !== undefined && isGroup(there) ? at.slot : null
    this.light = there || (at && this.page) ? { slot: at!.slot, ...(this.opened === null ? {} : { i: at!.i }) } : { slot: this.#begins() }
    this.#changed()
  }
  /** Out of the bar. An open group closes. Says whether there was anything to leave. */
  leaveBar(): boolean {
    if (this.light === null && this.opened === null) return false
    this.light = null
    this.opened = null
    this.#changed()
    return true
  }
  /** The mouse is on a place of the bar, or has left it. */
  lookAt(at: BarPlace | null): void {
    if (at?.slot === this.over?.slot && at?.i === this.over?.i) return
    this.over = at
    this.#changed()
  }
  /** The mouse was taken: the light goes out, but what is open stays open. */
  dim(): void {
    if (this.light === null) return
    this.light = null
    this.#changed()
  }
  setLight(at: BarPlace | null): void {
    if (at?.slot === this.light?.slot && at?.i === this.light?.i) return
    this.light = at
    if (at?.i === undefined) this.opened = null
    this.#changed()
  }
  openGroup(slot: number): void {
    const it = this.#own[slot]
    if (!isGroup(it)) return
    this.opened = slot
    this.light = { slot, i: it.last }
    this.#changed()
  }
  closeGroup(): boolean {
    if (this.opened === null) return false
    if (this.light) this.light = { slot: this.opened }
    this.opened = null
    this.#changed()
    return true
  }
  /** How many places an open group has right now. With something in the hand there is one more. */
  placesIn(slot: number): number {
    const { length } = everything(this.#own[slot])
    return this.carried && this.carried.from?.slot !== slot && length < MOST ? length + 1 : length
  }
  /** One step of the light. False: there is nothing that way in the bar. */
  walkBar(way: Way): boolean {
    const bar = this.#own
    const { light, page } = this
    if (!light) return false
    if (light.i !== undefined) {
      const next = stepIn(this.placesIn(light.slot), light.i, way, flips(light.slot))
      if (next === null) this.closeGroup()
      else this.setLight({ slot: light.slot, i: next })
      return true
    }
    if (way === 'up') {
      if (!isGroup(bar[light.slot]) || (this.carried && isGroup(this.carried.what))) return false
      this.openGroup(light.slot)
      return true
    }
    if (way === 'down') return false
    this.setLight({ slot: stepOn(bar, light.slot, way === 'left' ? -1 : 1, page !== null) })
    return true
  }
  /** A shoulder button: four places on. */
  leapBar(by: 1 | -1): void { if (this.light) this.setLight({ slot: leap(this.#own, this.light.slot, by, this.page !== null) }) }

  // ---- changing the bar ----

  /** Opens the book above the bar. */
  change(at: BarPlace | null = this.light): void {
    const slot = at?.slot ?? 0
    this.open('skills', this.abilityAt({ slot })?.key ?? null)
    this.changing = true
    if (at) this.light = { slot }
    this.#changed()
  }
  /** Closes the book again. Whoever came out of the bar is back in it. */
  done(): void {
    const { changing, light } = this
    this.close()
    if (changing) this.enterBar(light)
  }
  /** Takes something in the hand. From the book it wants the first free place. */
  take(what: What, from: BarPlace | null = null): void {
    this.carried = { what, from }
    this.complaint = null
    this.marks = []
    if (!from) {
      const free = this.#own.indexOf(null)
      this.opened = null
      this.light = { slot: free < 0 ? this.light?.slot ?? 0 : free }
    } else this.light = from
    this.#changed()
  }
  /** Lets go of what is in the hand: it goes back to where it was. */
  drop(): boolean {
    if (!this.carried) return false
    if (!this.carried.from) this.light = null
    this.carried = null
    this.#changed()
    return true
  }
  /** Lays down what is in the hand, or takes up what lies there. */
  layDown(to: BarPlace | null = this.light): void {
    const { carried, selected } = this
    if (!to || !selected) return
    const bar = this.#own
    if (!carried) {
      const it = whatAt(bar, to)
      if (it) this.take(it, to)
      return
    }
    const done = lay(bar, carried.what, to, carried.from)
    if (!done) return this.#tooMany(to)
    this.carried = done.hand ? { what: done.hand, from: null } : null
    this.#landed(done.bar, to, carried.from === null && !done.hand)
    if (done.bar === bar) this.#changed()
    else this.#setBar(selected, done.bar)
  }
  /** Puts what is in the hand together with what lies there. With an empty hand it goes off the bar. */
  together(to: BarPlace | null = this.light): void {
    const { carried, selected } = this
    if (!to || !selected) return
    const bar = this.#own
    if (!carried) {
      if (!whatAt(bar, to)) return
      const next = offBar(bar, to)
      this.#landed(next, to, false)
      return this.#setBar(selected, next)
    }
    if (!bar[to.slot] || carried.from?.slot === to.slot) return this.layDown(to)
    const next = join(bar, carried.what, to, carried.from)
    if (!next) return this.#tooMany(to)
    this.carried = null
    this.#landed(next, { slot: to.slot }, carried.from === null)
    this.#setBar(selected, next)
  }
  #tooMany(to: BarPlace): void {
    const there = everything(this.#own[to.slot]).map(keyOf)
    this.complain(everything(this.carried!.what).every((it) => there.includes(keyOf(it))) ? 'It is in this group already.' : `A group holds ${MOST} at most.`)
  }
  /** The light after something has changed: back to the book, or to what lies there now. */
  #landed(bar: Bar, { slot, i }: BarPlace, book: boolean): void {
    const inside = i !== undefined && isGroup(bar[slot])
    this.opened = inside ? slot : null
    this.light = book ? null : inside ? { slot, i: Math.min(i, everything(bar[slot]).length - 1) } : { slot }
  }
  /** Dropped outside of all places: off the bar. */
  dropOutside(): void {
    const { carried, selected } = this
    if (!carried || !selected) return
    this.carried = null
    this.opened = null
    if (carried.from) this.#setBar(selected, offBar(this.#own, carried.from))
    else this.#changed()
  }
  /** Puts something from the book into a place, and what lay there goes off the bar. If it is on the bar already, the two change places. */
  put(slot: number, shortcut: Shortcut): void {
    const bar = this.#own
    const done = this.selected && lay(bar, shortcut, { slot }, placeOf(bar, shortcut))
    if (done && done.bar !== bar) this.#setBar(this.selected!, done.bar)
  }
  /** Puts something into the first empty place. Says whether there was one. */
  add(shortcut: Shortcut): boolean {
    const bar = this.#own
    const free = bar.indexOf(null)
    if (placeOf(bar, shortcut)) return this.complain('already on the bar'), false
    if (free < 0) return this.complain('the bar is full'), false
    this.put(free, shortcut)
    return true
  }
  /** The bar the hero began with. */
  reset(): void {
    if (!this.selected) return
    this.carried = null
    this.opened = null
    this.#setBar(this.selected, null)
  }
  get canUndo(): boolean { return this.#before.length > 0 }
  undo(): void {
    const was = this.#before.at(-1)
    if (!was) return this.complain('There is nothing to undo.')
    this.#before = this.#before.slice(0, -1)
    this.carried = null
    this.opened = null
    if (this.light) this.light = { slot: this.light.slot }
    if (this.party.includes(was.id)) this.selected = was.id
    this.#setBar(was.id, was.bar, true)
  }
  /** Shows only one kind of skills in the book. */
  setSort(sort: string | null): void {
    this.sort = sort
    this.#changed()
  }
  /** Marks a skill in the book to go into a group with others, or lets it go. */
  markSkill(key: string, on = !this.marks.includes(key)): void {
    if (on && this.marks.length >= MOST) return this.complain(`A group holds ${MOST} at most.`)
    this.marks = on ? [...new Set([...this.marks, key])] : this.marks.filter((it) => it !== key)
    this.#changed()
  }
  dropMarks(): boolean {
    if (this.marks.length === 0) return false
    this.marks = []
    this.#changed()
    return true
  }
  /** What is taken from the book by taking this one: with marks, all that is marked. */
  bundleOf(shortcut: Shortcut): What {
    if (this.marks.length === 0 || !this.selected) return shortcut
    const kit = this.commander.kitOf(this.selected)
    return bundle(this.marks.flatMap((key) => kit.find((a) => a.key === key)?.shortcut ?? [])) ?? shortcut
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
    this.commander.session.messages.add('bad', '', text)
    this.#changed()
  }
  /** The button: opens a group, does a single skill. In an empty place there is the book to fill it from. */
  press(at: BarPlace | null = this.light): void {
    if (!at) return
    const it = this.#own[at.slot]
    if (!it) return this.change(at)
    if (isGroup(it) && at.i === undefined) this.openGroup(at.slot)
    else this.use(at)
  }
  isGroupAt(slot: number): boolean { return isGroup(this.#own[slot]) }
  /** Whether something can be locked here: a stance that is off, or on only for this round. Between fights there are no rounds, and every stance stays on. */
  canLock(ability: Ability | null): boolean { return ability !== null && ability.on !== null && !ability.locked && ability.problem === null && !this.onTheRoad }
  /** Switches a stance on until somebody switches it off. Says whether there was anything to lock. */
  lock(at: BarPlace | null = this.light): boolean {
    const ability = at && this.abilityAt(at)
    return this.canLock(ability) && this.useAbility(ability!, true)
  }
  /** A number of the keyboard. The same one again does what lies in front of the open group. */
  pressKey(slot: number, lock = false): void {
    const it = this.#own[slot]
    if (!it) return this.complain('This place is empty. In the book (K) you can fill it.')
    if (lock && this.lock({ slot })) return
    if (isGroup(it) && this.opened === slot) this.use({ slot, i: it.last })
    else {
      this.leaveBar()
      this.press({ slot })
    }
  }
  /** Uses what lies there. Says whether it worked. */
  use(at: BarPlace): boolean {
    const ability = this.abilityAt(at)
    if (!ability || !this.useAbility(ability)) return false
    // A stance costs nothing, so one is still in the bar.
    if (ability.on === null) this.leaveBar()
    this.#came = this.isAimed(ability) ? at : null
    return true
  }
  /** What the selected hero did last. */
  get last(): Ability | null {
    const last = this.selected ? this.#last.get(this.selected) : undefined
    return last && this.selected ? this.commander.kitOf(this.selected).find((a) => a.key === keyOf(last)) ?? null : null
  }
  /** The same once more, without a way through the bar. */
  again(): void {
    const { last } = this
    if (!last) return this.enterBar()
    if (this.isAimed(last) || !this.useAbility(last)) return
    this.leaveBar()
    this.#came = this.isAimed(last) ? placeOf(this.#own, last.shortcut) : null
  }
  /** Somebody has done something from their bar: it lies in front from now on. */
  did(who: string, what: Shortcut): void {
    const { session } = this.commander
    // Once more is meant for deeds. A stance would only go off again.
    if (what.kind !== 'action' || !session.content.action(what.action).toggle) this.#last.set(who, what)
    this.#came = null
    const own = session.bars[who]
    const auto = this.#auto.get(who)
    if (own) {
      const next = used(own, what)
      if (next === own) return
      session.bars = { ...session.bars, [who]: next }
      this.#kept(session.bars)
    } else if (auto) auto.bar = used(auto.bar, what)
  }
  /** One step back while aiming: the last target, then to the skill in the bar it came from. Says whether anything was being aimed. */
  unaim(bar: boolean): boolean {
    const many = this.onTheRoad ? null : this.commander.chosen.length > 0
    const came = this.#came
    if (!(this.onTheRoad ? this.road?.cancel() : this.commander.cancel())) return false
    if (many || (this.onTheRoad ? this.road?.aims : this.commander.armed !== null)) return true
    this.#came = null
    if (bar && came) this.enterBar(came)
    return true
  }
  /** Straight back to the skill that is being aimed, whatever was chosen for it already. */
  backToBar(): void {
    const came = this.#came
    while (this.unaim(false)) { /* One more target, or the skill itself. */ }
    this.enterBar(came)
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
  useAbility(ability: Ability, lock = false): boolean {
    const { commander, selected } = this
    const name = (id: string) => commander.session.snapshot.state.creatures[id]!.name
    if (this.onTheRoad) {
      const problem = selected && this.road ? this.road.begin(selected, ability) : 'only in a fight'
      if (problem) return this.complain(`${ability.name}: ${problem}.`), false
      this.complaint = null
      this.#shutPage()
      this.#changed()
      return true
    }
    if (selected && commander.actor !== selected) return this.complain(`It is not the turn of ${name(selected)}.`), false
    const problem = commander.use(ability.shortcut, lock)
    if (problem) return this.complain(`${ability.name}: ${problem}.`), false
    this.complaint = null
    this.#shutPage()
    this.#changed()
    return true
  }

  // ---- pages ----

  /** Every kind of ground the party has met, for the book. */
  get grounds(): GroundPage[] { return groundBook(this.commander.session.snapshot.state, this.commander.session.content) }
  get hasMetGround(): boolean { const { snapshot: { state }, content } = this.commander.session; return state.groundsMet.some((id) => content.has(id)) }

  open(page: PageId = this.#next, chosen: string | null = null): void {
    this.page = page
    this.chosen = chosen
    this.marked = null
    this.everybody = false
    this.pack = { ...this.pack, picks: [], asking: null, more: false, ask: null }
    this.#shutBar()
    // A page of the game may be closed next time.
    if (!isBehind(page) && (PAGES as readonly string[]).includes(page)) this.#next = page
    if (page === 'bestiary') this.bestiary.begin(chosen)
    else this.bestiary.look(null)
    this.#changed()
  }
  toggle(page?: PageId): void {
    if (this.page !== null && (page === undefined || page === this.page)) this.close()
    else this.open(page)
  }
  close(): boolean {
    if (this.page === null) return false
    this.page = null
    this.#shutBar()
    this.held = null
    this.chosen = null
    this.marked = null
    this.pack = { ...this.pack, picks: [], asking: null, more: false, ask: null }
    this.#changed()
    return true
  }
  #shutPage(): void {
    if (this.page === null) return
    this.page = null
    this.#shutBar()
  }
  #shutBar(): void {
    this.outset.clear()
    this.carried = null
    this.marks = []
    this.light = null
    this.opened = null
    this.changing = false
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
    if (this.page === 'bestiary' && key !== null) this.bestiary.choose(key)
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
const nameOf = (s: Shortcut, content: { reaction(id: string): { name: string }; action(id: string): { name: string }; item(id: string): { name: string } }): string => {
  try {
    return s.kind === 'ready' ? content.reaction(s.reaction).name : s.kind === 'spell' ? content.action(s.spell).name : s.kind === 'action' ? content.action(s.action).name : s.kind === 'potion' || s.kind === 'device' ? content.item(s.base).name : s.kind === 'attack' ? 'Attack' : s.kind
  } catch { return 'Unknown' }
}
