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
  current: Falling | null = null
  #options: TrayOptions
  #count = 0
  #last = -Infinity
  #hurry: (() => void) | null = null
  #clear: ReturnType<typeof setTimeout> | undefined
  /** Skipped: the rest of this film comes without dice. */
  #skipped = false

  constructor(options: TrayOptions) { this.#options = options }

  /** Comes back when the last die lies and its number has been seen. */
  async roll(throws: Throw[]): Promise<void> {
    const { shown, speed, isMine, changed, heard } = this.#options
    const wanted = throws.filter((t) => shown() === 'all' || (shown() === 'mine' && isMine(t.who)))
    this.#skipped = false
    for (const [i, one] of wanted.entries()) {
      if (this.#skipped) break
      const pace = Math.max(0.1, speed())
      // The second die in a row falls faster, and so do those of others.
      const seconds = (FALL * (i > 0 || performance.now() - this.#last < 4000 ? 0.7 : 1) * (isMine(one.who) ? 1 : 0.75)) / pace
      clearTimeout(this.#clear)
      this.current = { ...one, id: ++this.#count, seconds, lies: false }
      heard?.(this.current)
      changed()
      await this.#wait(seconds)
      this.current = { ...this.current, lies: true }
      this.#last = performance.now()
      changed()
      const special = one.natural === 20 || one.natural === 1 || one.kind === 'confirm'
      await this.#wait((i < wanted.length - 1 ? 0.6 : special ? 0.75 : 0.28) / pace)
    }
    const { current } = this
    if (current) this.#clear = setTimeout(() => { if (this.current === current) this.clear() }, LINGER / Math.max(0.5, speed()))
  }
  /** The die lies at once, and no other one follows. */
  skip(): void {
    this.#skipped = true
    this.#hurry?.()
  }
  clear(): void {
    clearTimeout(this.#clear)
    if (!this.current) return
    this.current = null
    this.#options.changed()
  }
  #wait(seconds: number): Promise<void> {
    if (this.#skipped) return Promise.resolve()
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, seconds * 1000)
      this.#hurry = () => { clearTimeout(timer); resolve() }
    })
  }
}
