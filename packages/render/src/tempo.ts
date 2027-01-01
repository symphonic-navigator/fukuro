// How fast time goes on the table. Slow motion for one great moment; several may ask for it at once.

/** The higher, the sooner another speed is reached. This is about 0.15 s. */
const EASE = 20

/** A fixed share of the usual speed, or one that is asked for before each picture. That one eases by itself. */
export type Rate = number | (() => number)

export class Tempo {
  #holds = new Set<{ rate: Rate }>()
  #soft = 1
  #now = 1
  /** How fast everything goes right now, 1 as usual. */
  get now(): number { return this.#now }
  /** Somebody holds time back. */
  get held(): boolean { return this.#holds.size > 0 }
  /** Slows time down until the function that comes back is called. It never ends by itself. Of several the slowest counts. */
  hold(rate: Rate): () => void {
    const it = { rate }
    this.#holds.add(it)
    return () => void this.#holds.delete(it)
  }
  /** Everybody lets go, and time goes as usual at once. */
  free(): void {
    this.#holds.clear()
    this.#soft = this.#now = 1
  }
  /** So many real seconds have gone by. Gives back how many have on the table. */
  step(passed: number): number {
    const [fixed, asked] = [[1], [1]]
    for (const { rate } of this.#holds) if (typeof rate === 'number') fixed.push(rate); else asked.push(rate())
    this.#soft += (Math.min(...fixed) - this.#soft) * (1 - Math.exp(-passed * EASE))
    // Close enough, so that it does not creep for ever.
    if (Math.abs(this.#soft - Math.min(...fixed)) < 0.005) this.#soft = Math.min(...fixed)
    const sharp = Math.min(...asked)
    // Whoever lets go of a rate of their own leaves as softly.
    if (sharp < this.#soft) this.#soft = Math.max(sharp, 0.01)
    this.#now = Math.max(0, Math.min(this.#soft, sharp))
    return passed * this.#now
  }
}
