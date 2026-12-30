// Between the evening and the morning: the picture goes dark, a pattern goes by behind closed eyes, and the picture comes back. What the pattern looks like: parts/dream.tsx.
import type { DreamLook } from '@fukuro/story'

/** `closing`: the picture goes dark. `dreaming`: it is dark. `opening`: it comes back. */
export type DreamPhase = 'closing' | 'dreaming' | 'opening'
export interface Dream { id: number; phase: DreamPhase; /** How long the pattern goes by. */ seconds: number; colors: readonly string[] }
/** Seconds for closing the eyes and for opening them. The styles take them from here. */
export const [CLOSING, OPENING] = [0.9, 1.1]

export class Dreams {
  now: Dream | null = null
  #left = 0
  #brief = false
  #dark: (() => void) | null = null
  #count = 0
  #look: () => DreamLook
  #changed: () => void
  constructor(look: () => DreamLook, changed: () => void) {
    this.#look = look
    this.#changed = changed
  }
  /** Nobody can do anything but skip it. While the picture comes back, the morning can be read already. */
  get holds(): boolean { return this.now !== null && this.now.phase !== 'opening' }
  /** Nothing of the world is to be seen. */
  get dark(): boolean { return this.now?.phase === 'dreaming' }
  /** Closes the eyes. It resolves when it is dark; the rest goes on by itself. */
  begin(): Promise<void> {
    this.end()
    const look = this.#look()
    if (look === 'none') return Promise.resolve()
    this.now = { id: ++this.#count, phase: 'closing', seconds: look.seconds, colors: look.colors }
    this.#left = CLOSING
    this.#changed()
    return new Promise((dark) => { this.#dark = dark })
  }
  tick(seconds: number): void {
    const { now } = this
    if (!now || (this.#left -= seconds) > 0) return
    if (now.phase === 'opening') return this.end()
    if (now.phase === 'closing') {
      this.#to('dreaming', this.#brief ? 0 : now.seconds)
      return this.#tell()
    }
    this.#to('opening', OPENING)
  }
  /** Whoever has seen it often enough. The picture never jumps: closing comes to its end first. */
  skip(): void {
    if (!this.holds) return
    this.#brief = true
    if (this.dark) this.#left = 0
  }
  /** At once, such as when another game is loaded. */
  end(): void {
    const { now } = this
    this.now = null
    this.#brief = false
    this.#tell()
    if (now) this.#changed()
  }
  #to(phase: DreamPhase, seconds: number): void {
    this.now = { ...this.now!, phase }
    this.#left = seconds
    this.#changed()
  }
  #tell(): void {
    const dark = this.#dark
    this.#dark = null
    dark?.()
  }
}
