/** The smallest first. Of two that are the same, the one that came first, so that nothing depends on luck. */
export class Heap<T> {
  #items: { at: number; n: number; value: T }[] = []
  #n = 0
  get size(): number { return this.#items.length }
  push(at: number, value: T): void {
    const items = this.#items
    const item = { at, n: this.#n++, value }
    let i = items.length
    items.push(item)
    while (i > 0) {
      const up = (i - 1) >> 1
      if (before(items[up]!, item)) break
      items[i] = items[up]!
      i = up
    }
    items[i] = item
  }
  pop(): { at: number; value: T } | undefined {
    const items = this.#items
    const top = items[0]
    const last = items.pop()
    if (!top || !last || items.length === 0) return top
    let i = 0
    for (;;) {
      let down = 2 * i + 1
      if (down >= items.length) break
      if (down + 1 < items.length && before(items[down + 1]!, items[down]!)) down++
      if (before(last, items[down]!)) break
      items[i] = items[down]!
      i = down
    }
    items[i] = last
    return top
  }
}
const before = (a: { at: number; n: number }, b: { at: number; n: number }): boolean => a.at < b.at || (a.at === b.at && a.n < b.n)
