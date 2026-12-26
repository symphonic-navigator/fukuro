// What to do when the graphics chip is taken away: wait, build the picture anew, and stop trying when that leads nowhere.

/** ok: there is a picture. lost: it is gone, and we wait. building: a new one is being made. broken: we have given up. */
export type GuardState = 'ok' | 'lost' | 'building' | 'broken'
/** Seconds to wait before a new try, seconds after which a picture counts as good, and losses in a row until we give up. */
const [WAIT, HOLDS, TRIES] = [1, 2.5, 3]

interface Hooks {
  changed(): void
  /** Throw away the old picture and make a new one, then call built() or failed(). */
  rebuild(): void
  /** How it ended, after how many losses. */
  ended(how: 'back' | 'broken', losses: number): void
}
export class PictureGuard {
  state: GuardState = 'ok'
  #hooks: Hooks
  #losses = 0
  #time = 0
  constructor(hooks: Hooks) { this.#hooks = hooks }
  get ok(): boolean { return this.state === 'ok' }
  lost(): void {
    if (this.state === 'lost' || this.state === 'broken') return
    this.#losses++
    this.#time = 0
    this.#be('lost')
  }
  built(): void {
    if (this.state !== 'building') return
    this.#time = 0
    this.#be('ok')
  }
  failed(): void { if (this.state === 'building') this.lost() }
  /** Time goes by while the page can be seen. In the background nothing comes back, so that time doesn't count. */
  tick(seconds: number): void {
    if (this.#losses === 0 || this.state === 'broken' || this.state === 'building') return
    this.#time += seconds
    if (this.state === 'ok') {
      if (this.#time < HOLDS) return
      const losses = this.#losses
      this.#losses = 0
      return this.#hooks.ended('back', losses)
    }
    if (this.#time < WAIT) return
    if (this.#losses >= TRIES) {
      this.#be('broken')
      return this.#hooks.ended('broken', this.#losses)
    }
    this.#be('building')
    this.#hooks.rebuild()
  }
  #be(state: GuardState): void {
    this.state = state
    this.#hooks.changed()
  }
}
