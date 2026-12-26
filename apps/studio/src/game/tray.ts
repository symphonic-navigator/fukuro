// The dice tray: shows throws that have fallen long ago. The rules rolled first; this is only the show.
import type { Throw } from '@fukuro/crpg'

/** Whose dice are shown: of everybody, of the creatures the player leads, or none. */
export type DiceShown = 'all' | 'mine' | 'off'
export interface Falling extends Throw {
  id: number
  seconds: number
  /** It lies: number and outcome may be read. */
  lies: boolean
}
export interface TrayOptions {
  shown: () => DiceShown
  speed: () => number
  isMine: (id: string) => boolean
  changed: () => void
  /** The die begins to fall. */
  heard?: (die: Falling) => void
}
const FALL = 1
/** How long it still lies there while the fight goes on. */
const LINGER = 1500

export class Tray {
  /** One die for each lane: several deeds at once have several dice. */
  #dice: (Falling | null)[] = []
  /** Lanes of the roll that goes on, to tell it from an older one. */
  #turn = 0
  #options: TrayOptions
  #count = 0
  #last = -Infinity
  #hurry = new Set<() => void>()
  #clear: ReturnType<typeof setTimeout> | undefined
  /** Skipped: the rest of this film comes without dice. */
  #skipped = false

  constructor(options: TrayOptions) { this.#options = options }

  /** What lies or falls on the table now. */
  get dice(): Falling[] { return this.#dice.filter((d) => d !== null) }
  /** The first of them. */
  get current(): Falling | null { return this.dice[0] ?? null }

  /** Comes back when the last die lies and its number has been seen. The dice of a lane fall one after the other, the lanes together. */
  async roll(...lanes: Throw[][]): Promise<void> {
    const { shown, speed, isMine } = this.#options
    const wanted = lanes.map((throws) => throws.filter((t) => shown() === 'all' || (shown() === 'mine' && isMine(t.who)))).filter((throws) => throws.length > 0)
    this.#skipped = false
    if (wanted.length === 0) return
    clearTimeout(this.#clear)
    this.#dice = []
    const turn = ++this.#turn
    await Promise.all(wanted.map((throws, lane) => this.#lane(throws, lane)))
    if (this.#dice.length > 0) this.#clear = setTimeout(() => { if (this.#turn === turn) this.clear() }, LINGER / Math.max(0.5, speed()))
  }
  async #lane(throws: Throw[], lane: number): Promise<void> {
    const { speed, isMine, changed, heard } = this.#options
    for (const [i, one] of throws.entries()) {
      if (this.#skipped && i > 0) break
      const pace = Math.max(0.1, speed())
      // The second die in a row falls faster, and so do those of others. Several at once don't land on the same beat.
      const seconds = (FALL * (i > 0 || performance.now() - this.#last < 4000 ? 0.7 : 1) * (isMine(one.who) ? 1 : 0.75) + lane * 0.13) / pace
      const die = { ...one, id: ++this.#count, seconds, lies: false }
      this.#dice[lane] = die
      heard?.(die)
      changed()
      await this.#wait(seconds)
      this.#dice[lane] = { ...die, lies: true }
      this.#last = performance.now()
      changed()
      const special = one.natural === 20 || one.natural === 1 || one.kind === 'confirm'
      await this.#wait((i < throws.length - 1 ? 0.6 : special ? 0.75 : 0.28) / pace)
    }
  }
  /** The die lies at once, and no other one follows. */
  skip(): void {
    this.#skipped = true
    for (const hurry of [...this.#hurry]) hurry()
  }
  clear(): void {
    clearTimeout(this.#clear)
    if (this.#dice.length === 0) return
    this.#dice = []
    this.#options.changed()
  }
  #wait(seconds: number): Promise<void> {
    if (this.#skipped) return Promise.resolve()
    return new Promise((resolve) => {
      const hurry = () => {
        clearTimeout(timer)
        this.#hurry.delete(hurry)
        resolve()
      }
      const timer = setTimeout(hurry, seconds * 1000)
      this.#hurry.add(hurry)
    })
  }
}
