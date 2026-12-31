// When the next picture is due. A canvas that gets another size is empty until something is drawn, and the browser shows that as black:
// so it gets its size right before a picture, and that picture waits for no limit. No graphics and no clock in here.
export class Due {
  #at = -Infinity
  /** The place for the picture has another size, and the canvas has not followed yet. */
  resized = false
  /** The canvas is empty: the next picture has to come at once. */
  wiped(): void { this.#at = -Infinity }
  /** Whether a picture is drawn now. `limit`: so many a second at most, 0 for as many as the screen shows. */
  now(time: number, limit: number): boolean {
    // A little early is in time: the screen asks at its own pace, and waiting for its next turn would halve the rate.
    if (limit > 0 && time - this.#at < 1000 / limit - 4) return false
    this.#at = time
    return true
  }
}
