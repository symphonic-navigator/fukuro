// Writes down what happens while somebody plays, so that whoever makes the game can read it afterwards, or while it goes on.
// It writes nothing by itself: a keeper has to be given to it, and a game that is given to others has none.
import { packedText } from './packed.ts'

/** "playlogs": what happened, line by line. "playgames": saved games, packed. */
export type LogTable = 'playlogs' | 'playgames'
export interface LogLines {
  /** One visit is one page that was open. */
  visit: string
  part: number
  /** When its first line was written, and its last. */
  at: string
  until: string
  /** How things stood when it was written last. */
  about: Record<string, unknown>
  lines: LogEntry[]
}
/** `t`: seconds since the visit began. */
export interface LogEntry { t: number; kind: string; text: string; [more: string]: unknown }
/** Keeps a sheet under its name, also one that is there already. False: there is nobody here who keeps anything. An error: not this time. */
export type Keeper = (table: LogTable, id: string, sheet: Record<string, unknown>) => Promise<boolean>
interface Options {
  /** Tells visits apart. */
  id: string
  /** Milliseconds that only ever grow. */
  now(): number
  date(): Date
  about?(): Record<string, unknown>
  keep: Keeper
}
/** waiting: nothing has been kept yet. off: nobody keeps anything here. stuck: it was tried several times in vain. */
export type LogState = 'waiting' | 'on' | 'off' | 'stuck'
/** Seconds between two writings, letters in one sheet, letters in one line, letters in one piece of a game, and tries. */
const [PAUSE, SHEET, LINE, PIECE, TRIES] = [5, 60_000, 1500, 180_000, 5]

export class PlayLog {
  state: LogState = 'waiting'
  /** When something was kept last. */
  kept: Date | null = null
  readonly visit: string
  #o: Options
  #begun: number
  #open: LogLines | null = null
  #size = 0
  #part = 0
  #games = 0
  /** What has to be kept, the oldest first. The same sheet stands here once. */
  #waiting = new Map<string, { table: LogTable; id: string; sheet: () => Record<string, unknown> | Promise<Record<string, unknown>> }>()
  #writing: Promise<void> | null = null
  #failed = 0
  #last = -Infinity

  constructor(options: Options) {
    this.#o = options
    this.#begun = options.now()
    // The name begins with the time, so the sheets lie in order.
    this.visit = `${options.date().toISOString().slice(0, 19).replace(/[-:]/g, '')}-${options.id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(-6) || 'x'}`
  }
  get #over(): boolean { return this.state === 'off' || this.state === 'stuck' }

  /** Writes a line. `more`: what a program may want to read from it. */
  note(kind: string, text: string, more: Record<string, unknown> = {}): void {
    if (this.#over) return
    const line: LogEntry = { t: Math.round((this.#o.now() - this.#begun) / 100) / 10, kind, text: text.length > LINE ? `${text.slice(0, LINE)} …` : text, ...more }
    const at = this.#o.date().toISOString()
    if (!this.#open || this.#size > SHEET) {
      this.#open = { visit: this.visit, part: ++this.#part, at, until: at, about: {}, lines: [] }
      this.#size = 0
    }
    const sheet = this.#open
    sheet.lines.push(line)
    sheet.until = at
    this.#size += JSON.stringify(line).length
    const id = `${this.visit}-${String(sheet.part).padStart(3, '0')}`
    this.#waiting.set(id, { table: 'playlogs', id, sheet: () => ({ ...sheet, about: this.#about(), lines: [...sheet.lines] }) })
  }
  /** Puts a saved game aside. With the orders that follow in the log, everything can be played again. */
  game(text: string, why: string): void {
    if (this.#over) return
    const nr = ++this.#games
    const id = `${this.visit}-g${String(nr).padStart(3, '0')}`
    this.note('game', `Saved game ${nr}: ${why}`, { game: id })
    const at = this.#o.date().toISOString()
    // Packed once, however many pieces it comes to.
    const pieces = packedText(text).then((packed) => packed.match(new RegExp(`.{1,${PIECE}}`, 'g')) ?? [])
    // Whoever writes the sheet hears of it.
    pieces.catch(() => {})
    const put = (n: number) => this.#waiting.set(`${id}-${n}`, { table: 'playgames', id: `${id}-${n}`, sheet: async () => {
      const all = await pieces
      if (n === 1) for (let i = 2; i <= all.length; i++) put(i)
      return { visit: this.visit, game: id, piece: n, pieces: all.length, at, why, packed: all[n - 1] ?? '' }
    } })
    put(1)
  }
  /** Once a second or so. Writes now and then, if there is anything new. */
  tick(): void { if (this.#waiting.size > 0 && this.#o.now() - this.#last >= PAUSE * 1000 * 2 ** this.#failed) void this.flush() }
  /** Writes everything at once: the page may be gone in a moment. */
  flush(): Promise<void> {
    this.#writing ??= this.#write().finally(() => { this.#writing = null })
    return this.#writing
  }
  /** One sheet after the other, so that an old one never lands on a newer one. */
  async #write(): Promise<void> {
    this.#last = this.#o.now()
    while (this.#waiting.size > 0 && !this.#over) {
      const [key, job] = this.#waiting.entries().next().value!
      this.#waiting.delete(key)
      try {
        if (!(await this.#o.keep(job.table, job.id, await job.sheet()))) return this.#end('off')
        this.#failed = 0
        this.state = 'on'
        this.kept = this.#o.date()
      } catch (error) {
        // Something newer may stand there by now.
        if (!this.#waiting.has(key)) this.#waiting = new Map([[key, job], ...this.#waiting])
        if (++this.#failed < TRIES) return
        console.warn('The play log could not be kept.', error)
        return this.#end('stuck')
      }
    }
  }
  /** Nothing is gathered that nobody will ever read. */
  #end(state: 'off' | 'stuck'): void {
    this.state = state
    this.#waiting.clear()
    this.#open = null
  }
  #about(): Record<string, unknown> {
    try {
      return Object.fromEntries(Object.entries(this.#o.about?.() ?? {}).filter(([, value]) => value !== undefined))
    } catch (error) {
      return { problem: String(error) }
    }
  }
}
