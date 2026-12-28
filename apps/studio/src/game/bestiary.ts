// The bestiary in the book, and the window for looking closely at an enemy: what is chosen, and what the buttons do. What the party knows, and how it is
// sorted, is data: packages/crpg/src/bestiary.ts.
import { BEAST_GROUPS, BEAST_ORDERS, BEAST_SHOWS, beastOf, beastPage, bestiary, foesOf, levelOfParty, sortBeasts, type Beast, type BeastGroup, type BeastOrder, type BeastPage, type BeastShow } from '@fukuro/crpg'
import { look, loreKey, type GameState } from '@fukuro/rules'
import type { Desk } from './desk.ts'

const GROUPS = Object.keys(BEAST_GROUPS) as BeastGroup[]
const ORDERS = Object.keys(BEAST_ORDERS) as BeastOrder[]
const SHOWS = Object.keys(BEAST_SHOWS) as BeastShow[]
const next = <T,>(list: readonly T[], now: T, by: 1 | -1): T => list[(list.indexOf(now) + by + list.length) % list.length]!

export class BestiaryDesk {
  group: BeastGroup = 'Kind'
  order: BeastOrder = 'Name'
  show: BeastShow = 'Everything'
  /** The version the book is open at. */
  open: string | null = null
  /** The one that stays beside it, to compare. */
  beside: string | null = null
  /** What was new when the book was opened. It stays in "News" while somebody reads. */
  news: ReadonlySet<string> = new Set()
  /** Who is looked at closely in the fight. */
  #looking: string | null = null
  #desk: Desk
  #changed: () => void
  #seen: { state: GameState; read: object; beasts: Beast[]; level: number } | null = null

  constructor(desk: Desk, changed: () => void) {
    this.#desk = desk
    this.#changed = changed
  }
  get #session() { return this.#desk.commander.session }
  /** Reading everybody costs a little, and every part of the page asks for it. */
  #read() {
    const { snapshot: { state }, content, loreRead: read } = this.#session
    if (this.#seen?.state !== state || this.#seen.read !== read) this.#seen = { state, read, beasts: bestiary(state, content, read), level: levelOfParty(state, content) }
    return this.#seen
  }
  get beasts(): readonly Beast[] { return this.#read().beasts }
  get chapters(): { title: string; beasts: Beast[] }[] {
    const { group, order, show, news } = this
    const { beasts, level } = this.#read()
    return sortBeasts(beasts, { group, order, show, level, news })
  }
  /** What is read right now: the one that was chosen, or the first one of the list. Null: the list is empty. */
  get now(): { beast: Beast; page: BeastPage } | null {
    const shown = this.chapters.flatMap((c) => c.beasts)
    const beast = shown.find((b) => b.versions.some((v) => v.key === this.open)) ?? shown[0]
    return beast ? { beast, page: beast.versions.find((v) => v.key === this.open) ?? beast.versions[0]! } : null
  }
  pageOf(key: string | null): BeastPage | null { return this.beasts.flatMap((b) => b.versions).find((v) => v.key === key) ?? null }

  /** The book opens at this page, with this creature if one is named. */
  begin(key: string | null = null): void {
    this.#looking = null
    this.news = new Set(this.beasts.flatMap((b) => b.versions.filter((v) => v.fresh).map((v) => v.key)))
    this.beside = null
    if (key === null || !this.pageOf(key)) return
    this.open = key
    if (!this.chapters.some((c) => c.beasts.some((b) => b.versions.some((v) => v.key === key)))) this.show = 'Everything'
  }
  /** Another creature begins with its strongest version. Coming back to the same one changes nothing. */
  choose(id: string): void {
    if (this.open !== null && this.pageOf(this.open) && beastOf(this.#session.content, this.open) === id) return
    this.version(this.beasts.find((b) => b.id === id)?.versions[0]?.key ?? this.open)
  }
  version(key: string | null): void {
    if (key === this.open) return
    this.open = key
    this.#changed()
  }
  /** Up is stronger. */
  turnVersion(by: 1 | -1): void {
    const { now } = this
    const to = now?.beast.versions[now.beast.versions.indexOf(now.page) + by]
    if (to) this.version(to.key)
  }
  turnGroup(by: 1 | -1): void { this.group = next(GROUPS, this.group, by); this.#stay() }
  turnOrder(by: 1 | -1 = 1): void { this.order = next(ORDERS, this.order, by); this.#stay() }
  turnShow(by: 1 | -1): void { this.show = next(SHOWS, this.show, by); this.#stay() }
  /** Whoever is read stays open, if they are still in the list. */
  #stay(): void {
    this.open = this.now?.page.key ?? this.open
    this.#changed()
  }
  /** Puts this one beside, or away again. */
  pin(key: string | null): void {
    this.beside = key === this.beside ? null : key
    this.#changed()
  }
  /** The player has seen it: it is no longer new. */
  read(key: string): void {
    const { snapshot: { state }, loreRead } = this.#session
    const level = state.lore[key]?.level
    if (level === undefined || (loreRead[key] ?? -1) >= level) return
    this.#session.loreRead = { ...loreRead, [key]: level }
    this.#changed()
  }

  // ---- in the fight ----

  /** Everybody one can look at closely. */
  get foes(): string[] { return foesOf(this.#session.snapshot.state, this.#session.content) }
  isFoe(id: string | null | undefined): id is string { return id != null && this.foes.includes(id) }
  /** Whoever is looked at. Null as soon as they are gone. */
  get looking(): string | null { return this.isFoe(this.#looking) ? this.#looking : null }
  /** Opens the window, or closes it with null. Says whether it is open now. */
  look(id: string | null): boolean {
    this.#looking = this.isFoe(id) ? id : null
    this.#changed()
    return this.#looking !== null
  }
  /** As the bestiary has them, but with whatever works on them right now. */
  get subject(): BeastPage | null {
    const id = this.looking
    const { snapshot: { state }, content, loreRead: read } = this.#session
    return id === null ? null : look(state, content, (w) => beastPage(w, loreKey(w.creature(id)), { standing: id, read }))
  }
}
