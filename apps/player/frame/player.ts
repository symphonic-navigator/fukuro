// What a finished game does around the play: title, pause, saves, one step back at a time. Knows neither the Studio nor the page, so tests can play it.
import type { AboutSave, SaveInfo } from '../wire.ts'

export type Page = 'title' | 'pause' | 'options' | 'saves' | 'confirm'
export interface Question { title: string; text: string; yes: string; act: () => void | Promise<void>; /** The harmless way that is offered beside. */ also?: { label: string; act: () => void | Promise<void> } }
/** What is going on. The game saves itself when one ends or a fight begins. */
export type Moment = 'walk' | 'talk' | 'fight'
/** The game that is being played, as far as this has to know it. */
export interface Table {
  /** The game as text, or null while nothing is played. The same game gives the same text. */
  text(): string | null
  /** How it was before the fight that is going on, or null if there is none. */
  before(): string | null
  /** A text instead of an answer: something is missing, and with `anyway` it goes without it. */
  load(text: string, anyway?: boolean): Promise<boolean | string>
  /** False if the player would rather go back to the title. */
  begin(): Promise<boolean | void> | boolean | void
  end(): Promise<void> | void
  pause(on: boolean): void
  place(): string
  moment(): Moment
  say(text: string, bad?: boolean): void
}
export interface Saves {
  list(): Promise<SaveInfo[]>
  read(slot: string, older?: boolean): Promise<string>
  write(slot: string, about: AboutSave, text: string): Promise<unknown>
  drop(slot: string): Promise<unknown>
}
/** Two that take turns, so that the one before the last is still there, and one that is always from before the last fight. */
const [AUTOS, FIGHT, QUICK] = [['auto', 'auto-2'], 'auto-fight', 'quick'] as const
export const EVERY = 120

export class Player {
  playing = false
  /** What is open, the latest last. Empty: the game itself. */
  pages: Page[] = ['title']
  saves: SaveInfo[] = []
  question: Question | null = null
  busy = false
  #table: Table
  #saves: Saves
  #version: string
  #changed: () => void
  /** What was saved last, by hand or by itself. */
  #kept: string | null = null
  #since = 0
  #moment: Moment = 'walk'
  #hidden = false
  #writing: Promise<unknown> = Promise.resolve()
  constructor(table: Table, saves: Saves, version: string, changed: () => void) {
    this.#table = table
    this.#saves = saves
    this.#version = version
    this.#changed = changed
  }
  get page(): Page | null { return this.pages.at(-1) ?? null }
  /** The newest one, whoever wrote it. */
  get latest(): SaveInfo | null { return this.saves[0] ?? null }
  /** Whether something would be lost if the game ended now. */
  get unsaved(): boolean { const text = this.#table.text(); return text !== null && text !== this.#kept }

  async refresh(): Promise<void> {
    this.saves = await this.#saves.list().catch(() => [])
    this.#changed()
  }

  // ---- menus ----

  open(page: Page): void {
    this.pages = [...this.pages, page]
    this.#rest()
  }
  /** One step back: closes what is open, or opens the pause menu. The title is the end of the way. */
  back(): void {
    if (this.page === 'title' || this.busy) return
    if (this.page === 'confirm') this.question = null
    if (this.page) this.pages = this.pages.slice(0, -1)
    else if (this.playing) this.pages = ['pause']
    this.#rest()
  }
  /** The button for the menu, and Start on a controller: opens it, or goes straight back into the game. */
  toggle(): void {
    if (!this.playing || this.busy) return
    this.question = null
    this.pages = this.pages.length > 0 ? [] : ['pause']
    this.#rest()
  }
  ask(question: Question): void {
    this.question = question
    this.open('confirm')
  }
  async agree(act: () => void | Promise<void>): Promise<void> {
    this.back()
    await act()
  }
  /** The page went into the background, or came back. */
  async hide(on: boolean): Promise<void> {
    this.#hidden = on
    this.#rest()
    if (on) await this.auto()
  }
  #rest(): void {
    this.#table.pause(this.#hidden || (this.playing && this.pages.length > 0))
    this.#changed()
  }

  // ---- beginning and ending ----

  newGame(): void {
    const begin = () => this.#run(async () => { if ((await this.#table.begin()) !== false) this.#inside() })
    if (!this.playing || !this.unsaved) return void begin()
    this.ask({ title: 'Begin a new game?', text: 'What happened since the last save is lost.', yes: 'Begin anew', act: begin })
  }
  async resume(): Promise<void> {
    if (this.playing) return this.toggle()
    if (this.latest) await this.load(this.latest.slot)
  }
  loadSafely(slot: string, older = false): void {
    if (!this.playing || !this.unsaved) return void this.load(slot, older)
    this.ask({ title: 'Load this save?', text: 'What happened since the last save is lost.', yes: 'Load', act: () => this.load(slot, older) })
  }
  load(slot: string, older = false): Promise<void> {
    return this.#run(async () => this.#take(await this.#saves.read(slot, older), () => this.#inside()))
  }
  /** A save from a file. */
  bringIn(text: string): Promise<void> { return this.#run(() => this.#take(text, () => { this.#inside(); this.#kept = null })) }
  async #take(text: string, then: () => void, anyway = false): Promise<void> {
    const taken = await this.#table.load(text, anyway)
    if (taken === true) return then()
    if (taken !== false) this.ask({ title: 'Something is missing', text: taken, yes: 'Go on without it', act: () => this.#run(() => this.#take(text, then, true)) })
  }
  /** To the title. The game is saved before, so nothing has to be asked, unless that fails. */
  async leave(): Promise<void> {
    if (!this.playing) return
    const out = () => this.#run(async () => {
      this.playing = false
      this.pages = ['title']
      this.#kept = null
      this.#rest()
      await this.#table.end()
    })
    if (await this.auto()) return out()
    this.ask({ title: 'Leave without saving?', text: 'The game could not be saved. What happened since the last save is lost.', yes: 'Leave', act: out })
  }
  #inside(): void {
    this.playing = true
    this.pages = []
    this.#kept = this.#table.text()
    this.#since = 0
    this.#moment = this.#table.moment()
    this.#rest()
  }
  async #run(work: () => Promise<void>): Promise<void> {
    if (this.busy) return
    this.busy = true
    this.#changed()
    try {
      await work()
    } catch (error) {
      this.#table.say((error as Error).message, true)
    } finally {
      this.busy = false
      this.#changed()
    }
  }

  // ---- saving ----

  async #write(slot: string, name: string, kind: AboutSave['kind'], text = this.#table.text()): Promise<boolean> {
    if (text === null) return false
    const about = { name: name.slice(0, 200), place: this.#table.place().slice(0, 200), kind, version: this.#version }
    // One after the other, so that an old text never lands on a new one.
    const turn = this.#writing.then(() => this.#saves.write(slot, about, text))
    this.#writing = turn.catch(() => {})
    try {
      await turn
      // What lies further back does not count as saved.
      if (slot !== FIGHT) { this.#kept = text; this.#since = 0 }
      await this.refresh()
      return true
    } catch (error) {
      this.#table.say(`Not saved. ${(error as Error).message}`, true)
      return false
    }
  }
  /** How often it has saved by itself: a small sign on the screen tells. */
  kept = 0
  /** Saves by itself, if there is anything new. True: nothing would be lost now. */
  async auto(): Promise<boolean> {
    if (!this.playing || !this.unsaved) return true
    const at = (slot: string) => this.saves.find((s) => s.slot === slot)?.at ?? ''
    const oldest = AUTOS.reduce((a, b) => (at(b) < at(a) ? b : a))
    return this.#noted(await this.#write(oldest, 'Automatic save', 'auto'))
  }
  async #beforeFight(): Promise<void> {
    const text = this.#table.before()
    if (text !== null) this.#noted(await this.#write(FIGHT, 'Before the last fight', 'auto', text))
  }
  #noted(done: boolean): boolean {
    if (done) { this.kept += 1; this.#changed() }
    return done
  }
  async quickSave(): Promise<void> { if (this.playing && (await this.#write(QUICK, 'Quick save', 'quick'))) this.#table.say('Saved.') }
  quickLoad(): void {
    if (this.saves.some((s) => s.slot === QUICK)) this.loadSafely(QUICK)
    else this.#table.say('There is no quick save yet. F5 makes one, and so does the menu.', true)
  }
  save(name: string): void {
    const clean = name.trim()
    if (!clean) return
    const old = this.saves.find((s) => s.kind === 'named' && s.name === clean)
    const slot = old?.slot ?? `save-${Date.now().toString(36)}`
    const write = async () => {
      if (!(await this.#write(slot, clean, 'named'))) return
      this.#table.say(`Saved as "${clean}".`)
      // Back into the game, unless the player has gone elsewhere meanwhile.
      if (this.page === 'saves') this.toggle()
    }
    if (!old) return void write()
    this.ask({ title: 'Overwrite this save?', text: `There is a save called "${clean}" already.`, yes: 'Overwrite', act: write })
  }
  drop({ slot, name }: SaveInfo): void {
    this.ask({ title: 'Delete this save?', text: `"${name}" cannot be brought back.`, yes: 'Delete', act: async () => { await this.#saves.drop(slot); await this.refresh() } })
  }
  /** Time goes by while the game is played, in seconds. Saves now and then, before and after every fight, and after every conversation. */
  tick(seconds: number): void {
    if (!this.playing || this.busy || this.pages.length > 0) return
    this.#since += seconds
    const [before, now] = [this.#moment, this.#table.moment()]
    this.#moment = now
    if (now === 'fight' && before !== 'fight') void this.#beforeFight()
    if ((now !== before && now !== 'talk') || this.#since >= EVERY) { this.#since = 0; void this.auto() }
  }
}
