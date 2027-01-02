// The screens a game brings itself: its title, intro, pause and game over take the place of those of the player.
import type { Screens } from '@fukuro/game'
import type { Player } from './player.ts'

/** What the page around the game can do for it. */
export interface Outside { install(): boolean; update(): boolean; tell(what: 'install' | 'update'): void }
export class OwnScreens {
  outside: Outside | null = null
  /** The address of the picture of the title, if this device should rather show that than build a scene. */
  still: string | null = null
  #screens: Screens
  #player: Player
  /** The page whose screen is open: the title or the pause menu. */
  #base: 'title' | 'pause' | null = null
  /** What waits for the end of a screen that comes in between. */
  #after: (() => void) | null = null
  constructor(screens: Screens, player: Player) {
    this.#screens = screens
    this.#player = player
  }
  /** Something of the game itself is on the screen, so the page below it is not drawn by the player. */
  get showing(): boolean { return this.#screens.now !== null }
  /** Shows a screen and goes on when it is over. Without such a screen it goes on at once. */
  between(name: string): Promise<void> {
    return new Promise((resolve) => {
      if (!this.#screens.open(name)) return resolve()
      this.#base = null
      this.#after = resolve
    })
  }
  /** Nothing of its own on the screen, for as long as something else is there. */
  clear(): void {
    this.#base = null
    this.#screens.close()
  }
  /** After every change of the pages. While a game begins, the title does not come back. */
  follow(): void {
    if (this.#after || this.#player.busy) return
    const { playing, pages } = this.#player
    const base = playing ? (pages.includes('pause') ? 'pause' : null) : 'title'
    if (base === this.#base && (base === null || this.#screens.now !== null)) return
    this.#base = base
    if (base === null || !this.#screens.open(base)) this.#screens.close()
  }
  can = (action: string): boolean => {
    const { playing, latest } = this.#player
    if (action === 'install' || action === 'update') return this.outside?.[action]() ?? false
    return action === 'continue' ? playing || latest !== null : action === 'quit' ? playing : ['new-game', 'load', 'settings'].includes(action)
  }
  do = (action: string): void => {
    const player = this.#player
    if (action === 'new-game') player.newGame()
    else if (action === 'continue') void player.resume()
    else if (action === 'load') player.open('saves')
    else if (action === 'settings') player.open('options')
    else if (action === 'quit') void player.leave()
    else if (action === 'install' || action === 'update') this.outside?.tell(action)
  }
  picture = (): string | null => this.still
  over = (): void => {
    const after = this.#after
    this.#after = null
    if (after) return after()
    if (this.#base === 'pause') return this.#player.back()
    this.#base = null
    queueMicrotask(() => this.follow())
  }
  /** Escape, or B on a controller: out of the credits, past the intro, out of the pause menu. The title stays. */
  back(): void {
    const { now } = this.#screens
    if (now && now.name !== 'title') this.#screens.powers(now).done()
  }
}
