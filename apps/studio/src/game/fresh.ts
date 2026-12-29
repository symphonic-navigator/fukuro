// A click that was meant for the moment before. While the party walks, the player clicks on the ground again and again.
// Then a fight begins, or the next one's turn, and the last of these clicks would be an order nobody has given.

/** Nobody sees whose turn it is, decides and clicks in less time than this, in milliseconds. */
export const TOO_SOON = 500

export class Fresh {
  #turn: string | null = null
  #at = -Infinity
  /** `turn`: names the turn the player has in hand. Null: nobody waits for an order, so nothing changes. '': there is no fight. */
  seen(turn: string | null, now: number): void {
    if (turn === null || turn === this.#turn) return
    this.#at = turn === '' ? -Infinity : now
    this.#turn = turn
  }
  tooSoon(now: number): boolean { return now - this.#at < TOO_SOON }
}
