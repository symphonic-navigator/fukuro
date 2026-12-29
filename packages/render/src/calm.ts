// Fewer pictures while something else is open: a window, a conversation. What is behind it need not move as smoothly, and the graphics
// chip has time for the interface. Knows no clock and no graphics.

/** Never fewer than this on purpose. */
export const LEAST = 15
/** Seconds of drawing at full speed that count. */
const REMEMBER = 60

export class Calm {
  /** Whole seconds or a little more, the latest last. */
  #past: { pictures: number; seconds: number }[] = []
  /** Takes the seconds since the last picture. Only for pictures that nobody held back, or the half would be halved again and again. */
  seen(seconds: number): void {
    // A hidden tab, or a scene that was built.
    if (seconds > 1) return
    let now = this.#past.at(-1)
    if (!now || now.seconds >= 1) {
      this.#past.push((now = { pictures: 0, seconds: 0 }))
      if (this.#past.length > REMEMBER) this.#past.shift()
    }
    now.pictures++
    now.seconds += seconds
  }
  /** Another quality has another pace. */
  forget(): void { this.#past = [] }
  /** Pictures a second in the last minute at full speed. Null: not enough of them yet. */
  get usual(): number | null {
    const seconds = this.#past.reduce((sum, it) => sum + it.seconds, 0)
    return seconds < 1 ? null : this.#past.reduce((sum, it) => sum + it.pictures, 0) / seconds
  }
  /** Half as many as usual. 0: no limit, because nobody knows yet what is usual. */
  get limit(): number { return this.usual === null ? 0 : Math.max(LEAST, this.usual / 2) }
}
