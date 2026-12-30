// The moment in which a fight begins. Time stands still for it: the reason stands on the screen, the squares spread from where it happened, everybody
// steps onto them, and the initiative falls. Only then the first one acts. A press goes on at any time.
import type { Why } from '../story/meeting.ts'

/** How long the player wants it. `press`: it waits for them. `none`: only the words, and nobody waits. */
export type OvertureLook = 'full' | 'short' | 'press' | 'none'
export const OVERTURES: readonly (readonly [OvertureLook, string])[] = [['full', 'With time to look'], ['short', 'Short'], ['press', 'Wait for me'], ['none', 'At once']]
/** Seconds until the squares have spread, until the initiative stands there, and until the first one acts. */
const TIMES: Record<Exclude<OvertureLook, 'none'>, { squares: number; dice: number; over: number }> = {
  full: { squares: 1.1, dice: 1.6, over: 4.2 }, short: { squares: 0.35, dice: 0.5, over: 1.8 }, press: { squares: 1.1, dice: 1.6, over: Infinity },
}
/** As far as they have spread when everybody stands on theirs, in squares. */
const WIDE = 26

export class Overture {
  now: { why: Why; at: { x: number; y: number }; look: Exclude<OvertureLook, 'none'>; since: number; /** The initiative stands there. */ dice: boolean } | null = null
  #done: (() => void) | null = null
  #changed: () => void
  constructor(changed: () => void) { this.#changed = changed }
  /** Resolves when the first one may act. Null: nobody has to wait. */
  begin(look: OvertureLook, why: Why, at: { x: number; y: number }): Promise<void> | null {
    this.end()
    if (look === 'none') return null
    this.now = { why, at, look, since: 0, dice: false }
    return new Promise((done) => { this.#done = done })
  }
  tick(seconds: number): void {
    const { now } = this
    if (!now) return
    now.since += seconds
    const { dice, over } = TIMES[now.look]
    if (!now.dice && now.since >= dice) { now.dice = true; this.#changed() }
    if (now.since >= over) this.end()
  }
  /** How far the squares have spread. Null: everywhere. */
  get ring(): { at: { x: number; y: number }; reach: number } | null {
    if (!this.now) return null
    const share = this.now.since / TIMES[this.now.look].squares
    return { at: this.now.at, reach: 1 + share * share * WIDE }
  }
  /** Somebody has seen enough, or the game is over. */
  end(): void {
    const done = this.#done
    if (!this.now && !done) return
    this.now = null
    this.#done = null
    done?.()
    this.#changed()
  }
}
