// A picture that takes the graphics chip long is drawn in slices, and the next slice waits until the one before is done. The chip can't be
// interrupted: whatever else wants it, such as the interface, would otherwise wait for the whole picture. No graphics and no clock in here.

/** All in milliseconds. A picture that takes longer than `from` is cut into slices of about `slice`. It is whole again below `until`. */
export interface Cut { from: number; until: number; slice: number }
/** While a window is open the interface goes first. Half of the pictures are left out then, and that pays for the cutting. */
export const BEHIND: Cut = { from: 20, until: 14, slice: 8 }
/** Otherwise only where the whole page would stand still. Every slice goes through the whole scene once more, and that costs pictures. */
export const FREE: Cut = { from: 50, until: 40, slice: 25 }
const MOST = 16

/** When pictures in slices take so much longer or shorter than the first one did, one is drawn whole to see what it really takes. */
const CHANGED = 1.4
/** And after this many pictures in any case. */
const AGAIN = 40
/** So many pictures in a row have to be long. Now and then things are built anew, or the machine has something else to do. */
const SURE = 4

export class Slices {
  /** How many the last picture was drawn in. */
  count = 1
  #last: number[] = []
  /** What a picture takes in one go. Only that counts: cutting costs time of its own, and that would be a reason to cut still more. */
  #whole = 0
  /** What the first picture in this many slices took. */
  #first: number | null = null
  #since = 0
  #look = false
  /** Takes how many milliseconds the chip had to do with the last picture. */
  took(ms: number): void {
    if (this.count === 1) {
      this.#last = [...this.#last, ms].slice(-SURE)
      this.#whole = this.#look ? ms : this.#last.length < SURE ? 0 : Math.min(...this.#last)
      this.#look = false
      this.#since = 0
      return
    }
    // In one go it never takes longer than in slices.
    this.#whole = Math.min(this.#whole, ms)
    this.#first ??= ms
    if (++this.#since >= AGAIN || ms > this.#first * CHANGED || ms < this.#first / CHANGED) this.#look = true
  }
  /** How many the next picture is drawn in. 1: in one go. */
  next(calm: boolean): number {
    const { from, until, slice } = calm ? BEHIND : FREE
    const whole = this.#look || (this.count === 1 ? this.#whole <= from : this.#whole < until)
    const count = whole ? 1 : Math.min(MOST, Math.max(2, Math.ceil(this.#whole / slice)))
    if (count !== this.count) this.#first = null
    return (this.count = count)
  }
  /** Everything is different now, such as the quality or the scene. */
  forget(): void {
    this.count = 1
    this.#last = []
    this.#whole = 0
    this.#first = null
    this.#look = false
  }
}
/** Cuts a height into strips without a gap: where each begins, and how high it is. */
export function strips(height: number, count: number): [top: number, height: number][] {
  const n = Math.max(1, Math.min(count, height))
  const edge = (i: number) => Math.round((i * height) / n)
  return Array.from({ length: n }, (_, i) => [edge(i), edge(i + 1) - edge(i)])
}
