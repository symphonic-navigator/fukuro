// What the player has in front of them: the party, the action bar of each hero, the open page, and what is being carried.
// Knows nothing about React and nothing about pixels, so mouse, keys and controller all go through here.
import {
  across, atHand, below, blank, bundle, choose, everything, freshPages, front, frontKey, ground, GROUND_ROLES, groundBook, idOf, isGroup, join, keyOf, lay, liesDown, lower, lowerBar, MOST, noBars, offBar, opens, PLACES, resolve, ROLES, shows, steeredBy, stepIn, stepOn, strikesSlowly, takeIn, takenOn, titleOf, upper, used, whatAt,
  type Ability, type Bar, type BarPlace, type Category, type Filter, type GroundPage, type HeroBars, type Page, type Shortcut, type Sort, type Way, type What, withPets, besideMasters,
} from '@fukuro/crpg'
import type { AnyCommand, GameState, HandSets, LevelUp, Slot } from '@fukuro/rules'
import type { Press } from '@fukuro/ui'
import type { Commander } from './commander.ts'
import { BestiaryDesk } from './bestiary.ts'
import { PrepDesk, type PrepRoad } from './preparing.ts'
import { SpellDesk } from './spells.ts'

export const PAGES = ['hero', 'level', 'portrait', 'reactions', 'gear', 'potions', 'skills', 'feats', 'spells', 'formation', 'preparations', 'bestiary', 'library', 'grounds', 'companions'] as const
/** One of ours, or a page that the game brings. */
export type PageId = (typeof PAGES)[number] | (string & {})
/** Pages behind the one of the hero. From there a step back leads to it. */
export const isBehind = (page: PageId | null | undefined): boolean => page === 'level' || page === 'portrait' || page === 'reactions'
/** `party` chooses a hero, `orders` tells all of them what to do, `formation` how they walk, `sets` changes what the hero holds. */
export type WheelKind = 'party' | 'orders' | 'formation' | 'menu' | 'sets'
/** So many places a wheel has. */
export const WHEEL_SIZE = 8
/** What lies in a place of the bar. `front` is what one sees, and what is done first. */
export interface Cell {
  /** More than one: a press opens it. */
  group: boolean
  all: Ability[]
  front: Ability
  /** What the player chose, while it is used up and `front` stands in for it. */
  wanted: Ability | null
  /** The name of a group: what fills it, or what its place in the lower row is for. */
  title: string | null
}
const FIXED = 'The lower bar stays as it is. The one above it is yours to fill.'
/** How long the mouse, a finger or a number rests on a stance until it is locked, in milliseconds. */
export const LOCK = 350
/** From this place on: what is switched on, one after the other, above both rows. */
export const STRIP = PLACES * 2
/** Groups on the right side of the bar grow to the left. */
export const flips = (slot: number): boolean => slot % PLACES >= 8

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
  /** The player looks at something on a page. What is new in the bag is not new any more then. */
  lookAt(key: string): void
  /** Time goes by in rounds, as in a fight. */
  readonly rounds?: boolean
  /** Why they cannot do it now, or null. */
  problemOf(who: string, ability: Ability): string | null
  /** They could, but it is of no use from here, and why. */
  nobodyFor?(who: string, ability: Ability): string | null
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
  /** The way to the open page, if somebody has jumped there from others. game/book.ts keeps it. */
  trail: { page: PageId; who: string | null }[] = []
  /** Map and journal are one page, and the light of a controller is in the list of quests, not on the land. */
  inQuests = false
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
  /** Where the light of a controller is in the bar. 0 to 11 is the lower row, 12 to 23 the open page of the upper one, and from STRIP on what is switched on and shown above both. `i` is the place inside the open group. */
  light: BarPlace | null = null
  /** The place the mouse is on, if it has moved since the turn began, and nobody holds a controller. */
  over: BarPlace | null = null
  /** The place whose group is open. */
  opened: number | null = null
  /** The bar was left for the book, to change it: afterwards one is back in the bar. */
  changing = false
  /** The skill or the group in the hand, and the place it was taken from. Null: from the book. */
  carried: { what: What; from: BarPlace | null } | null = null
  /** Skills marked in the book to become a group, by their keys. */
  marks: readonly string[] = []
  /** The book shows only the skills that have all of these. */
  tags: readonly string[] = []
  /** The item in the hand, and where it was taken from. */
  held: Held | null = null
  /** What takes items, by the first part of its name: "worn" for "worn:armor". Every window brings its own. */
  readonly itemPlaces = new Map<string, ItemPlace>()
  wheel: { kind: WheelKind; picked: number | null } | null = null
  /** What the bag shows: one kind of things, what suits the hero, or all. */
  kind: Category | Filter | null = null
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
  #before: { id: string; pages: Page[] | null }[] = []
  /** The pages of those who have changed nothing. */
  #auto = new Map<string, { pages: Page[]; known: ReadonlySet<string> }>()
  /** Which page is open, by hero. */
  #open = new Map<string, number>()
  /** The page to go back to when the button is let go. */
  #peeked: number | null = null
  #views = new Map<string, { of: readonly unknown[]; bar: Bar }>()
  #fought: boolean | null = null
  #seen = new Map<string, Ability>()
  #actor: string | null = null
  #crew: { state: GameState; ids: string[] } | null = null
  #changed: () => void
  #kept: (bars: Record<string, HeroBars>) => void

  /** Who is selected and lies on the ground. */
  #down: string | null = null

  constructor(commander: Commander, changed: () => void = () => {}, kept: (bars: Record<string, HeroBars>) => void = () => {}) {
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
    if (!encounter) return withPets(this.commander.session.snapshot.state, party.filter((m) => m.as !== 'reserve' && creatures[m.creature]).map((m) => m.creature)).filter((id) => !creatures[id]!.link || !creatures[id]!.dead)
    const { state } = this.commander.session.snapshot
    // Asked many times for every picture, and only another state has another answer.
    if (this.#crew?.state !== state) this.#crew = { state, ids: besideMasters(state, Object.values(creatures).filter((c) => encounter.positions[c.id] && (c.side === 'heroes' || steeredBy(state, this.commander.session.content, c.id) === 'player')).map((c) => c.id)) }
    return [...this.#crew.ids]
  }
  /** Without their animals: those can only walk with their masters. */
  get heroes(): string[] { const { creatures } = this.commander.session.snapshot.state; return this.party.filter((id) => !creatures[id]?.link) }
  /** After every change of the fight: whoever begins a turn is selected, and nobody stays selected who is gone. */
  follow(): void {
    this.#turnToMarked()
    const { score, snapshot: { busy } } = this.commander.session
    // The next one has the turn as soon as the rules say so. While the score plays, turns go to and fro, and nobody follows them.
    const actor = score.open ? this.commander.actor : this.commander.upNext
    if (actor && actor !== this.#actor) {
      const other = this.selected !== actor
      this.selected = actor
      this.complaint = null
      this.carried = null
      this.#came = null
      // A mouse that was left on the bar looks at nothing: the squares they can reach come first.
      this.over = null
      if (other) this.#turnBar()
    }
    // While the score plays nobody has an order to give, but it is still the same turn.
    if (!score.open || !busy) this.#actor = actor
    const { party } = this
    if (!this.selected || !party.includes(this.selected)) this.selected = party[0] ?? null
    // Down or up again: it is another bar, and what was at the light is not there any more.
    const lies = this.selected && this.lies(this.selected) ? this.selected : null
    if (lies !== this.#down) {
      this.#down = lies
      this.opened = null
      if (this.light && this.page === null) this.light = { slot: this.#begins() }
    }
  }
  /** In a fight, and somebody else has the turn: they can only be looked at. What their bar shows is the beginning of their next turn. */
  waits(id: string): boolean {
    const { encounter } = this.commander.session.snapshot.state
    return encounter !== null && encounter.winner === null && !this.commander.session.score.open && !this.commander.sharing.includes(id)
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

  /** Time goes by in turns or in rounds. */
  get turns(): boolean { return !this.onTheRoad || (this.road?.rounds ?? false) }
  /** The pages of the upper row. What is new finds a place on them, and nothing on them moves. */
  pages(id: string): Page[] {
    const { session } = this.commander
    const { content } = session
    const kit = this.commander.kitOf(id)
    const own = session.bars[id]
    const now = upper(kit, content).map((a) => ({ a, id: idOf(a.shortcut) }))
    const news = (known: ReadonlySet<string>) => now.filter((it) => !known.has(it.id))
    const grown = (pages: Page[], some: typeof now) => some.reduce((all, { a }) => takeIn(all, a, kit, content), pages)
    if (own?.pages) {
      const known = new Set(own.known ?? now.map((it) => it.id))
      const some = news(known)
      if (own.known !== null && some.length === 0) return own.pages
      const pages = grown(own.pages, some)
      session.bars = { ...session.bars, [id]: { ...own, pages, known: [...known, ...some.map((it) => it.id)] } }
      this.#kept(session.bars)
      return pages
    }
    let auto = this.#auto.get(id)
    if (!auto) {
      if (kit.length === 0) return [{ slots: blank() }]
      auto = { pages: freshPages(kit, content), known: new Set(now.map((it) => it.id)) }
    }
    const some = news(auto.known)
    if (some.length > 0) auto = { pages: grown(auto.pages, some), known: new Set([...auto.known, ...some.map((it) => it.id)]) }
    this.#auto.set(id, auto)
    return auto.pages
  }
  pageOf(id: string): number { return Math.min(this.#open.get(id) ?? 0, this.pages(id).length - 1) }
  /** On the ground in a fight: one row of its own takes the place of both, until they are on their feet. The book still shows the usual ones. */
  lies(id: string): boolean { return this.page !== 'skills' && !this.onTheRoad && liesDown(this.commander.kitOf(id)) }
  #rolesOf(id: string): readonly { name: string }[] { return this.lies(id) ? GROUND_ROLES : ROLES }
  /** Both rows as one: 0 to 11 the lower one, 12 to 23 the open page of the upper one. */
  bar(id: string): Bar {
    const { session } = this.commander
    const [kit, pages, page, fronts] = [this.commander.kitOf(id), this.pages(id), this.pageOf(id), session.bars[id]?.fronts]
    const lies = this.lies(id)
    const of = [kit, pages, page, fronts, this.turns, lies]
    const was = this.#views.get(id)
    if (was && was.of.every((it, n) => it === of[n])) return was.bar
    const { content, snapshot: { state } } = session
    if (lies) {
      const bar = [...lowerBar(ground(kit, content, { slow: strikesSlowly(state, content, id) }), fronts ?? {}, true, true), ...blank()]
      this.#views.set(id, { of, bar })
      return bar
    }
    const taken = takenOn(pages, content)
    const low = lowerBar(lower(kit, content, { turns: this.turns, slow: strikesSlowly(state, content, id) }), fronts ?? {}, this.turns)
    const bar = [...low, ...pages[page]!.slots.map((it) => resolve(it, kit, content, taken))]
    this.#views.set(id, { of, bar })
    return bar
  }
  /** Nobody fights: what is used goes to the story. */
  get onTheRoad(): boolean { return this.commander.session.snapshot.state.encounter === null }
  /** Is this what is being aimed right now? */
  isAimed(ability: Ability): boolean { return this.onTheRoad ? this.road?.isReady(ability) ?? false : this.commander.isArmed(ability) }
  isOwn(id: string): boolean { return this.commander.session.bars[id]?.pages != null }
  /** What lies in the places. What the hero no longer has stays where it is and says so. */
  cells(id: string): (Cell | null)[] {
    const kit = this.commander.kitOf(id)
    const { content } = this.commander.session
    const abilities = new Map(kit.map((a) => [a.key, a]))
    for (const [key, ability] of abilities) this.#seen.set(`${id} ${key}`, ability)
    const see = (shortcut: Shortcut): Ability => {
      const key = keyOf(shortcut)
      const known = abilities.get(key)
      if (known) return this.onTheRoad ? { ...known, problem: this.road?.problemOf(id, known) ?? null, nobody: this.road?.nobodyFor?.(id, known) ?? null } : known
      const old = this.#seen.get(`${id} ${key}`)
      const base = { key, shortcut, group: 'ability', name: nameOf(shortcut, content), text: '', cost: 'free', nobody: null, on: null, range: 0, action: null, weapon: null, item: null, spell: null } as const
      return { ...base, ...old, left: 0, problem: 'not there now' }
    }
    return this.bar(id).map((it, slot) => {
      if (!it) return null
      const { front: first, wanted } = shows(it, kit, content)
      return { group: opens(it), all: atHand(it, kit).map(see), front: see(first), wanted: wanted && see(wanted), title: isGroup(it) ? (slot < PLACES ? this.#rolesOf(id)[slot]?.name ?? null : titleOf(it, content)) : null }
    })
  }
  /** What is switched on, for the strip above the bars. */
  onNow(id: string): Ability[] { return this.commander.kitOf(id).filter((a) => a.on === true) }
  /** What is at a place of whoever is selected. */
  abilityAt({ slot, i }: BarPlace): Ability | null {
    if (slot >= STRIP) return this.selected ? this.onNow(this.selected)[slot - STRIP] ?? null : null
    const cell = this.selected ? this.cells(this.selected)[slot] : null
    return (i === undefined ? cell?.front : cell?.all[i]) ?? null
  }
  get #own(): Bar { return this.selected ? this.bar(this.selected) : [...blank(), ...blank()] }
  #setPages(id: string, pages: Page[] | null, undone = false): void {
    const { session } = this.commander
    const was = session.bars[id] ?? noBars()
    if (!undone) this.#before = [...this.#before.slice(-30), { id, pages: was.pages }]
    session.bars = { ...session.bars, [id]: { ...was, pages, known: pages ? was.known ?? null : [] } }
    if (pages && was.pages === null) session.bars[id]!.known = upper(this.commander.kitOf(id), session.content).map((a) => idOf(a.shortcut))
    if (!pages) this.#auto.delete(id)
    this.#kept(session.bars)
    this.#changed()
  }
  /** Writes the upper row back to its page. */
  #setBar(id: string, bar: Bar): void { const page = this.pageOf(id); this.#setPages(id, this.pages(id).map((p, n) => (n === page ? { ...p, slots: bar.slice(PLACES) } : p))) }

  // ---- pages of the upper row ----

  openPage(n: number): void {
    const { selected } = this
    if (!selected || this.lies(selected) || n === this.pageOf(selected) || !this.pages(selected)[n]) return
    this.#open.set(selected, n)
    this.opened = null
    if (this.light) this.light = { slot: this.light.slot }
    this.#changed()
  }
  /** The next page. While the bar is changed, one goes past the last one to a new one. */
  turnPage(by: 1 | -1): void {
    const { selected } = this
    if (!selected || this.lies(selected)) return
    const pages = this.pages(selected)
    const now = this.pageOf(selected)
    if (this.page !== null && by === 1 && now === pages.length - 1 && pages[now]!.slots.some(Boolean)) {
      this.#setPages(selected, [...pages, { slots: blank() }])
      this.openPage(now + 1)
      if (this.light) this.setLight({ slot: PLACES })
      return
    }
    if (pages.length < 2) return this.page === null ? undefined : this.complain('There is only one page, and it is empty.')
    this.openPage((now + by + pages.length) % pages.length)
    const { light } = this
    if (light && light.slot >= PLACES && light.slot < STRIP && this.page === null && !this.#own[light.slot]) this.setLight({ slot: stepOn(this.#own, light.slot, 1, false) })
  }
  /** Only as long as a button is held. */
  peek(by: 1 | -1): void {
    if (!this.selected || this.#peeked !== null || this.page !== null || this.pages(this.selected).length < 2) return
    this.#peeked = this.pageOf(this.selected)
    this.turnPage(by)
  }
  unpeek(): void {
    const back = this.#peeked
    this.#peeked = null
    if (back === null) return
    this.openPage(back)
    if (this.light && !this.#own[this.light.slot]) this.setLight({ slot: this.#begins() })
  }
  /** The page comes up by itself when a fight begins, then when it is over, then not at all. */
  markPage(): void {
    const { selected } = this
    if (!selected) return
    const now = this.pageOf(selected)
    const mark = ({ none: 'fight', fight: 'road', road: undefined } as const)[this.pages(selected)[now]!.mark ?? 'none']
    // Only one page can come up at the same time.
    this.#setPages(selected, this.pages(selected).map((p, n) => (n === now ? { slots: p.slots, ...(mark ? { mark } : {}) } : p.mark === mark ? { slots: p.slots } : p)))
  }
  #turnToMarked(): void {
    const fight = !this.onTheRoad
    if (this.#fought === fight) return
    this.#fought = fight
    for (const [id, { pages }] of Object.entries(this.commander.session.bars)) {
      const n = pages?.findIndex((p) => p.mark === (fight ? 'fight' : 'road')) ?? -1
      if (n >= 0) this.#open.set(id, n)
    }
  }

  // ---- walking through the bar ----

  /** Another hero has another bar. */
  #turnBar(): void {
    this.opened = null
    this.#peeked = null
    this.marks = []
    if (this.light) this.light = { slot: this.page === null ? this.#begins() : this.light.slot }
  }
  #find(bar: Bar, what: Shortcut): BarPlace | null {
    for (const [slot, it] of bar.entries()) {
      const i = everything(it).findIndex((s) => idOf(s) === idOf(what))
      if (i >= 0) return opens(it) ? { slot, i } : { slot }
    }
    return null
  }
  /** Where the light begins: on what this hero did last, also if that is on another page. */
  #begins(): number {
    const { selected } = this
    // On the ground getting up comes first, whatever was done before.
    if (selected && this.lies(selected)) return 0
    const last = selected ? this.#last.get(selected) : undefined
    if (selected && last && !this.#find(this.#own, last)) {
      const n = this.pages(selected).findIndex((p) => this.#find(p.slots, last))
      if (n >= 0) this.#open.set(selected, n)
    }
    const bar = this.#own
    const first = bar.findIndex((it, slot) => it !== null && (this.page === null || slot >= PLACES))
    const up = bar.findIndex((it, slot) => it !== null && slot >= PLACES)
    return (last && this.#find(bar, last)?.slot) ?? (up >= 0 ? up : first >= 0 ? first : this.page === null ? 0 : PLACES)
  }
  enterBar(at: BarPlace | null = null): void {
    const there = at && this.#own[at.slot]
    this.opened = there && at.i !== undefined && opens(there) ? at.slot : null
    this.light = there || (at && this.page) ? { slot: at!.slot, ...(this.opened === null ? {} : { i: at!.i }) } : { slot: this.#begins() }
    this.#changed()
  }
  /** Out of the bar. An open group closes. Says whether there was anything to leave. */
  leaveBar(): boolean {
    if (this.light === null && this.opened === null) return false
    this.unpeek()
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
    if (!opens(it)) return
    const cell = this.cells(this.selected!)[slot]!
    this.opened = slot
    this.light = { slot, i: Math.max(0, cell.all.findIndex((a) => a.key === cell.front.key)) }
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
    if (light.slot >= STRIP) {
      const many = this.onNow(this.selected!).length
      if (way === 'up') return false
      this.setLight({ slot: way === 'down' ? across(bar, across(bar, STRIP - 1, false), false) : STRIP + ((light.slot - STRIP + (way === 'left' ? -1 : 1) + many) % Math.max(1, many)) })
      return true
    }
    if (light.i !== undefined) {
      const next = stepIn(this.placesIn(light.slot), light.i, way, flips(light.slot))
      if (next === null) this.closeGroup()
      else this.setLight({ slot: light.slot, i: next })
      return true
    }
    const up = light.slot >= PLACES
    if (page !== null && way === 'up') {
      if (!opens(bar[light.slot]) || (this.carried && isGroup(this.carried.what))) return false
      this.openGroup(light.slot)
      return true
    }
    if (page !== null && way === 'down') return false
    if (way === 'up' && up) {
      const many = this.onNow(this.selected!).length
      if (many > 0) this.setLight({ slot: STRIP + many - 1 })
      return many > 0
    }
    if (way === 'down' && !up) return false
    const slot = way === 'up' || way === 'down' ? across(bar, light.slot, false) : stepOn(bar, light.slot, way === 'left' ? -1 : 1, page !== null)
    if (slot === light.slot && (way === 'up' || way === 'down')) return false
    this.setLight({ slot })
    return true
  }

  // ---- changing the bar ----

  /** Opens the book above the bar. */
  change(at: BarPlace | null = this.light): void {
    const slot = at && at.slot >= PLACES && at.slot < STRIP ? at.slot : PLACES
    this.unpeek()
    this.open('skills', null)
    this.changing = true
    if (at) this.light = { slot }
    this.#changed()
  }
  /** Closes the book again. Whoever came out of the bar is back in it. */
  done(): void {
    const { changing, light } = this
    this.close()
    if (changing) this.enterBar(light && this.#own[light.slot] ? light : null)
  }
  /** Takes something in the hand, also what lies in the lower row: it stays there as well. From the book it wants the first free place. */
  take(what: What, from: BarPlace | null = null): void {
    if (from && from.slot < PLACES) return this.complain(FIXED)
    this.carried = { what, from }
    this.complaint = null
    this.marks = []
    if (!from) {
      const free = this.#own.indexOf(null, PLACES)
      this.opened = null
      this.light = { slot: free < 0 ? Math.max(PLACES, this.light?.slot ?? 0) : free }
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
    if (to.slot < PLACES) return this.complain(FIXED)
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
    if (to.slot < PLACES) return this.complain(FIXED)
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
    this.complain(everything(this.carried!.what).some((it) => there.includes(keyOf(it))) ? 'It is in this group already.' : `A group holds ${MOST} at most.`)
  }
  /** The light after something has changed: back to the book, or to what lies there now. */
  #landed(bar: Bar, { slot, i }: BarPlace, book: boolean): void {
    const inside = i !== undefined && opens(bar[slot])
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
  put(slot: number, what: What): void {
    if (slot < PLACES) return this.complain(FIXED)
    const bar = this.#own
    const done = this.selected && lay(bar, what, { slot }, isGroup(what) ? null : this.#find(bar.map((it, n) => (n < PLACES ? null : it)), what))
    if (done && done.bar !== bar) this.#setBar(this.selected!, done.bar)
  }
  /** The groups as in the beginning, with everything learned since. */
  reset(): void {
    if (!this.selected) return
    this.carried = null
    this.opened = null
    this.#open.delete(this.selected)
    this.#setPages(this.selected, null)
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
    this.#setPages(was.id, was.pages, true)
  }
  /** Shows only the skills that have all of these tags. */
  setTags(tags: readonly string[]): void {
    this.tags = tags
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
    if (at.slot >= STRIP) return this.switchOff(at.slot - STRIP)
    const it = this.#own[at.slot]
    if (!it && this.selected && this.lies(this.selected)) return this.complain(this.#nothingDown(at.slot))
    if (!it) return at.slot < PLACES ? this.complain(`This place is for: ${ROLES[at.slot]!.name}. There is nothing for it yet.`) : this.change(at)
    if (opens(it) && at.i === undefined) this.openGroup(at.slot)
    else this.use(at)
  }
  #nothingDown(slot: number): string { return GROUND_ROLES[slot] ? `This place is for: ${GROUND_ROLES[slot].name}. There is nothing for it now.` : 'Not from the ground. Stand up first (1).' }
  isGroupAt(slot: number): boolean { return opens(this.#own[slot]) }
  /** Something in the strip above the bars goes off. */
  switchOff(n: number): void {
    const { selected } = this
    const ability = selected ? this.onNow(selected)[n] : undefined
    if (!ability) return
    this.useAbility(ability)
    if (!this.light || this.light.slot < STRIP) return
    // It goes off in a moment, and then the light is on the next one.
    const many = this.onNow(selected!).filter((a) => a.key !== ability.key).length
    this.setLight({ slot: many > 0 ? STRIP + Math.min(n, many - 1) : this.#begins() })
  }
  /** Held inside a group: this one lies in front from now on, and nothing is used. Says whether it could be chosen. */
  prefer(at: BarPlace | null = this.light): boolean {
    const { selected } = this
    if (!selected || !at || at.i === undefined || !opens(this.#own[at.slot])) return false
    const ability = this.abilityAt(at)
    if (!ability || ability.on !== null) return false
    if (at.slot < PLACES) this.#rememberBelow(selected, ability.shortcut)
    else this.#setQuietly(selected, choose(this.#own, at.slot, at.i))
    this.closeGroup()
    this.commander.session.messages.add('note', '', `${ability.name} is your choice here from now on.`)
    this.#changed()
    return true
  }
  /** The choice of the player is kept, but it is nothing that undo has to take back. */
  #setQuietly(id: string, bar: Bar): void {
    const page = this.pageOf(id)
    this.#keepPages(id, this.pages(id).map((p, n) => (n === page ? { ...p, slots: bar.slice(PLACES) } : p)))
  }
  #keepPages(id: string, pages: Page[]): void {
    const { session } = this.commander
    const own = session.bars[id]
    if (own?.pages) {
      session.bars = { ...session.bars, [id]: { ...own, pages } }
      this.#kept(session.bars)
      return
    }
    const known = [...(this.#auto.get(id)?.known ?? [])]
    session.bars = { ...session.bars, [id]: { pages, known, fronts: own?.fronts ?? {} } }
    this.#kept(session.bars)
  }
  #rememberBelow(id: string, what: Shortcut): void {
    const { session } = this.commander
    const slot = this.bar(id).slice(0, PLACES).findIndex((it) => opens(it) && it.of.some((s) => keyOf(s) === keyOf(what)))
    if (slot < 0) return
    const own = session.bars[id] ?? noBars()
    const key = frontKey(slot, this.turns, this.lies(id))
    if (own.fronts[key] === keyOf(what)) return
    session.bars = { ...session.bars, [id]: { ...own, fronts: { ...own.fronts, [key]: keyOf(what) } } }
    this.#kept(session.bars)
  }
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
    if (!it && slot < PLACES) return this.press({ slot })
    if (!it && this.selected && this.lies(this.selected)) return this.complain(this.#nothingDown(slot))
    if (!it) return this.complain('This place is empty. In the book (K) you can fill it.')
    if (lock && this.lock({ slot })) return
    if (opens(it) && this.opened === slot) this.use({ slot })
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
    if (ability.on === null) {
      // Used from a page that was only looked at: then it is the one.
      this.#peeked = null
      this.leaveBar()
    }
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
    const at = this.#find(this.#own, last.shortcut)
    const cell = at && this.cells(this.selected!)[at.slot]
    // Used up: whoever stands in for it.
    const ability = last.left === 0 && cell && (cell.wanted?.key === last.key || at!.i === undefined) ? cell.front : last
    if (this.isAimed(ability) || !this.useAbility(ability)) return
    this.leaveBar()
    this.#came = this.isAimed(ability) ? at : null
  }
  /** Somebody has done something from their bar: it lies in front from now on. */
  did(who: string, what: Shortcut): void {
    const { session } = this.commander
    // Once more is meant for deeds. A stance would only go off again.
    const feet = what.kind === 'crawl' || (what.kind === 'order' && what.order === 'stand-up')
    if (!feet && (what.kind !== 'action' || !session.content.action(what.action).toggle)) this.#last.set(who, what)
    this.#came = null
    if (below(what, session.content) || this.lies(who)) this.#rememberBelow(who, what)
    const kit = this.commander.kitOf(who)
    const pages = this.pages(who)
    const next = pages.map((p) => { const slots = used(p.slots, what, kit); return slots === p.slots ? p : { ...p, slots } })
    if (next.some((p, n) => p !== pages[n])) this.#keepPages(who, next)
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
  sift(kind: Category | Filter | null): void {
    this.kind = kind
    this.#changed()
  }
  setPack(part: Partial<Pack>): void {
    this.pack = { ...this.pack, ...part }
    this.#changed()
  }
  /** Picks a stack of the bag to go with others, or lets it go. */
  pick(key: string, on = !this.pack.picks.includes(key)): void { this.setPack({ picks: on ? [...new Set([...this.pack.picks, key])] : this.pack.picks.filter((it) => it !== key) }) }
  /** Uses a thing out of the bag. Between fights the bag stays open for the next one, unless it has to be aimed at somebody. */
  useThing(who: string, ability: Ability): boolean {
    const { road } = this
    if (!this.onTheRoad || !road) {
      if (who !== this.selected) this.select(who)
      return this.useAbility(ability)
    }
    const problem = road.begin(who, ability)
    if (problem) return this.complain(`${ability.name}: ${problem}.`), false
    this.complaint = null
    if (road.aims) this.#shutPage()
    this.#changed()
    return true
  }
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
    if (chosen !== null) this.road?.lookAt(chosen)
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
  /** Pages with nothing on them go when the book is closed. */
  #dropEmptyPages(): void {
    const { bars } = this.commander.session
    for (const [id, own] of Object.entries(bars)) {
      if (!own.pages || own.pages.length < 2 || own.pages.every((p) => p.slots.some(Boolean))) continue
      const open = own.pages[this.#open.get(id) ?? 0]
      const some = own.pages.filter((p) => p.slots.some(Boolean))
      const pages = some.length > 0 ? some : [{ slots: blank() }]
      this.commander.session.bars = { ...this.commander.session.bars, [id]: { ...own, pages } }
      this.#open.set(id, Math.max(0, open ? pages.indexOf(open) : 0))
      this.#kept(this.commander.session.bars)
    }
  }
  #shutBar(): void {
    this.#dropEmptyPages()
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
    if (key !== null) this.road?.lookAt(key)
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
