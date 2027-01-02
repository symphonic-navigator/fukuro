// Title, credits and the others: which screen shows, and what it leads to.
import type { Calls } from './calls.ts'
import type { Clock, Screen, ScreenAction, ScreenPowers } from './contract.ts'

export interface ScreenHost {
  can(action: ScreenAction): boolean
  do(action: ScreenAction): void
  /** The last screen is over. */
  over(screen: string): void
  /** The address of the picture that stands in for the scene of a screen with `still`. Null, or not there at all: the scene is built. */
  picture?(): string | null
  /** The clock of the program. */
  every: Clock
  changed(): void
}
export class Screens {
  readonly all: readonly Screen[]
  #host: ScreenHost
  #open: Screen[] = []
  #calls: Calls
  constructor(all: readonly Screen[], host: ScreenHost, calls: Calls) {
    this.#calls = calls
    this.all = all
    this.#host = host
  }
  get now(): Screen | null { return this.#open.at(-1) ?? null }
  /** The picture that shows instead of the scene behind this screen, as an address. Null: the scene is built. */
  get picture(): string | null { return this.now?.still ? this.#host.picture?.() ?? null : null }
  /** False: the game has none for this, and the host shows its own. */
  open(name: string): boolean {
    const screen = this.all.find((it) => it.name === name)
    if (!screen) return false
    this.#open = [screen]
    this.#host.changed()
    return true
  }
  close(): void {
    if (this.#open.length === 0) return
    this.#open = []
    this.#host.changed()
  }
  /** For the component of the screen. What an old screen still says after it is gone does not count. */
  powers(screen: Screen): ScreenPowers {
    const title = `the screen "${screen.name}"`
    const here = () => this.now === screen
    return {
      name: screen.name,
      every: (step) => this.#host.every((dt) => { this.#calls.run(title, () => step(dt)) }),
      can: (action) => this.#host.can(action),
      do: (action) => {
        if (!here()) return
        if (this.#host.can(action)) this.#host.do(action)
        else this.#calls.failed(title, new Error(`nothing here can do "${action}"`))
      },
      go: (name) => {
        if (!here()) return
        const next = this.all.find((it) => it.name === name)
        if (!next) return this.#calls.failed(title, new Error(`there is no screen "${name}"`))
        // Back to one that is open already, and not around in circles.
        const before = this.#open.indexOf(next)
        this.#open = before >= 0 ? this.#open.slice(0, before + 1) : [...this.#open, next]
        this.#host.changed()
      },
      done: () => {
        if (!here()) return
        this.#open = this.#open.slice(0, -1)
        if (this.#open.length === 0) this.#host.over(screen.name)
        this.#host.changed()
      },
    }
  }
}
