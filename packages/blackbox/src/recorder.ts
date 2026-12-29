// Notes what goes wrong: errors, a page that hung or vanished, a lost graphics chip. Reports stay in the browser until somebody copies them.

/** Where texts are kept. It may throw; then nothing is kept, and nothing breaks. */
export interface Store { get(key: string): string | null; set(key: string, text: string): void; drop(key: string): void; keys(): string[] }
export interface Report {
  id: string
  /** hang: the page never came out of `step`. gone: it vanished between two pictures. graphics: the chip was lost. */
  kind: 'error' | 'hang' | 'gone' | 'graphics'
  at: string
  /** The part of the program that ran, or "idle". */
  step: string
  text: string
  stack?: string
  times: number
  /** What the program said about itself. */
  about: Record<string, unknown>
  /** What happened before, the latest last. */
  crumbs: string[]
}
interface Options {
  store: Store
  /** Tells apart the pages that are open at the same time. */
  id: string
  /** Milliseconds that only ever grow. */
  now(): number
  date(): Date
  /** A few words on what is going on: scene, versions, device. Never a key or a password. */
  about?(): Record<string, unknown>
  /** The game as it is now, as text, to go on from there. */
  game?(): string | null
}
const REPORTS = 'fukuro.reports'
const GAME = 'fukuro.report-game'
const ALIVE = 'fukuro.alive.'
const [KEEP, CRUMBS, STALL, BEAT] = [20, 30, 1500, 1000]
/** Saved games share the same small store, so a huge one stays only in memory. */
const LARGEST = 500_000

const messageOf = (error: unknown): string => (error instanceof Error ? error.message || error.name : String(error))
const isReport = (r: unknown): r is Report => typeof r === 'object' && r !== null && ['id', 'kind', 'at', 'step', 'text'].every((k) => typeof (r as Record<string, unknown>)[k] === 'string') && Array.isArray((r as Report).crumbs) && typeof (r as Report).about === 'object'
function parse(text: string | null): unknown {
  try {
    return text === null ? null : JSON.parse(text)
  } catch {
    return null
  }
}

export class Recorder {
  /** The newest first. */
  reports: Report[]
  /** Hears of each new report once. */
  heard: ((report: Report) => void) | null = null
  /** Hears of everything that happens, in all its length. */
  told: ((text: string) => void) | null = null
  #o: Options
  #store: Store
  #step = 'idle'
  #crumbs: string[] = []
  #seen = new Map<string, Report>()
  #game: { id: string; text: string } | null
  /** Whether this page would be missed if it ended now. */
  #watching = false
  #written = -Infinity
  #stale = false
  #lastBeat: number | null = null
  #slowest = { step: 'idle', ms: 0 }
  #count = 0

  constructor(options: Options) {
    this.#o = options
    const { store } = options
    const quiet = <T>(work: () => T, otherwise: T): T => { try { return work() } catch { return otherwise } }
    this.#store = { get: (key) => quiet(() => store.get(key), null), set: (key, text) => quiet(() => store.set(key, text), undefined), drop: (key) => quiet(() => store.drop(key), undefined), keys: () => quiet(() => store.keys(), []) }
    this.reports = this.#kept()
    const game = parse(this.#store.get(GAME)) as { id?: unknown; text?: unknown } | null
    this.#game = typeof game?.id === 'string' && typeof game.text === 'string' ? { id: game.id, text: game.text } : null
  }

  // ---- while everything goes well ----

  /** Looks for pages that ended badly, and watches this one from now on. `open`: pages that are still there. */
  begin(open: readonly string[]): void {
    for (const key of this.#store.keys()) {
      const id = key.startsWith(ALIVE) && key.endsWith('.step') ? key.slice(ALIVE.length, -'.step'.length) : null
      if (id === null || open.includes(id)) continue
      const step = this.#store.get(key)
      const look = parse(this.#store.get(`${ALIVE}${id}.look`)) as Partial<Report> | null
      this.#store.drop(key)
      this.#store.drop(`${ALIVE}${id}.look`)
      if (step === null) continue
      const text = step === 'idle' ? 'The page vanished' : `The program hung in "${step}"`
      this.#note({ kind: step === 'idle' ? 'gone' : 'hang', step, text, at: look?.at ?? this.#o.date().toISOString(), about: look?.about ?? {}, crumbs: look?.crumbs ?? [] })
    }
    this.back()
  }
  /** Runs one part of the program. An error in it is noted, and whatever comes next goes on. */
  run(step: string, work: () => void): void {
    this.during(step, () => {
      try {
        work()
      } catch (error) {
        this.error(error)
      }
    })
  }
  /** Follows one part of the program, whose errors are for whoever called it. */
  during<T>(step: string, work: () => T): T {
    const [before, start] = [this.#step, this.#o.now()]
    this.#enter(step)
    try {
      return work()
    } finally {
      const ms = this.#o.now() - start
      if (ms > this.#slowest.ms) this.#slowest = { step, ms }
      this.#enter(before)
    }
  }
  #enter(step: string): void {
    this.#step = step
    // An endless loop can't be noted once it runs. So the name of each part is written down before the part begins.
    if (this.#watching) this.#store.set(`${ALIVE}${this.#o.id}.step`, step)
  }
  /** Once per picture, when it is done. */
  beat(): void {
    if (!this.#watching) return
    const now = this.#o.now()
    const gap = this.#lastBeat === null ? 0 : now - this.#lastBeat
    if (gap > STALL) this.crumb(`Stood still for ${(gap / 1000).toFixed(1)} s, ${(this.#slowest.ms / 1000).toFixed(1)} s of it in "${this.#slowest.step}"`)
    this.#lastBeat = now
    this.#slowest = { step: 'idle', ms: 0 }
    if (this.#stale || now - this.#written >= BEAT) this.#look()
  }
  /** Something happened that explains what comes later: an order, another scene. `whole`: the same without having been cut short. */
  crumb(text: string, whole = text): void {
    this.told?.(whole)
    this.#crumbs = [...this.#crumbs, `${this.#o.date().toISOString().slice(11, 19)} ${text}`].slice(-CRUMBS)
    this.#stale = true
  }
  /** The page was closed, or went to the background, where a phone may end it at any time. */
  leave(how: 'closed' | 'away'): void {
    if (how === 'away') this.crumb('Went to the background')
    this.#watching = false
    this.#store.drop(`${ALIVE}${this.#o.id}.step`)
    this.#store.drop(`${ALIVE}${this.#o.id}.look`)
  }
  back(): void {
    this.#watching = true
    this.#lastBeat = null
    this.#enter(this.#step)
    this.#look()
  }
  #look(): void {
    this.#store.set(`${ALIVE}${this.#o.id}.look`, JSON.stringify({ at: this.#o.date().toISOString(), about: this.#about(), crumbs: this.#crumbs }))
    this.#written = this.#o.now()
    this.#stale = false
  }

  // ---- when something goes wrong ----

  /** Notes an error. The same one again only counts up. */
  error(error: unknown, step = this.#step): Report {
    const stack = error instanceof Error && error.stack ? error.stack.slice(0, 4000) : undefined
    // The innermost two places say which error it is. Farther out the same one can come along many ways.
    const key = [step, messageOf(error), ...(stack?.split('\n').filter((line) => /^\s*at |@/.test(line)).slice(0, 2) ?? [])].join('\n')
    const known = this.#seen.get(key)
    if (known) {
      known.times++
      // Sixty times a second is too often to write it down.
      if (Number.isInteger(Math.log2(known.times))) this.#keep()
      return known
    }
    const report = this.#note({ kind: 'error', step, text: messageOf(error), ...(stack ? { stack } : {}) }, true)
    this.#seen.set(key, report)
    return report
  }
  graphics(text: string): Report { return this.#note({ kind: 'graphics', step: this.#step, text }, true) }
  /** Something about a report became known later. */
  amend(report: Report, about: Record<string, unknown>): void {
    Object.assign(report.about, about)
    this.#keep()
  }
  /** The game as it was then. Only the newest one is kept. */
  gameOf(report: Report): string | null { return this.#game?.id === report.id ? this.#game.text : null }
  clear(): void {
    this.reports = []
    this.#game = null
    this.#seen.clear()
    this.#store.drop(REPORTS)
    this.#store.drop(GAME)
  }
  #about(): Record<string, unknown> {
    try {
      return this.#o.about?.() ?? {}
    } catch (error) {
      // The state may be the very thing that is broken.
      return { problem: messageOf(error) }
    }
  }
  #note(part: Pick<Report, 'kind' | 'step' | 'text'> & Partial<Report>, withGame = false): Report {
    const report: Report = { id: `${this.#o.id}-${this.#o.date().getTime().toString(36)}-${this.#count++}`, at: this.#o.date().toISOString(), times: 1, about: part.about ?? this.#about(), crumbs: [...this.#crumbs], ...part }
    this.reports = [report, ...this.reports]
    this.#keep()
    if (withGame) this.#take(report)
    this.heard?.(report)
    return report
  }
  #take(report: Report): void {
    let text: string | null = null
    try {
      text = this.#o.game?.() ?? null
    } catch { /* a report without a game is still a report */ }
    if (text === null) return
    this.#game = { id: report.id, text }
    this.#store.drop(GAME)
    if (text.length <= LARGEST) this.#store.set(GAME, JSON.stringify(this.#game))
  }
  /** Other pages may have noted something meanwhile. */
  #keep(): void {
    const mine = new Set(this.reports.map((r) => r.id))
    this.reports = [...this.reports, ...this.#kept().filter((r) => !mine.has(r.id))].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, KEEP)
    this.#store.set(REPORTS, JSON.stringify(this.reports))
  }
  #kept(): Report[] {
    const all = parse(this.#store.get(REPORTS))
    return Array.isArray(all) ? all.filter(isReport) : []
  }
}
