// A blow, or a spell that harms or needs a place, while it is aimed and nobody fights yet. The aiming is that of a fight: this is the
// board it looks at, on which everybody stands where a fight would put them.
import { isBlow, momentOf, struckBy, type Ability, type RunDeps, type Scene, type StoryWorld } from '@fukuro/crpg'
import type { Hit } from '@fukuro/render'
import type { AnyCommand, Content } from '@fukuro/rules'
import { Commander, type Board } from '../game/commander.ts'

export class Strike implements Board {
  readonly who: string
  readonly ability: Ability
  /** Done with a weapon to one enemy. The fight begins first, so it need not work from here. */
  readonly blow: boolean
  readonly scene: Scene
  readonly content: Content
  readonly commander: Commander<Strike>
  snapshot: Board['snapshot']
  #world: StoryWorld
  #deps: RunDeps
  #key: string
  #do: (command: AnyCommand) => void
  #listeners = new Set<() => void>()

  constructor(world: StoryWorld, deps: RunDeps, who: string, ability: Ability, state: Board['snapshot']['state'], strike: (command: AnyCommand) => void) {
    this.who = who
    this.ability = ability
    this.scene = deps.scene
    this.content = deps.content
    this.blow = isBlow(ability, deps.content)
    this.snapshot = { state, shown: state, busy: false, question: null }
    ;[this.#world, this.#deps, this.#do, this.#key] = [world, deps, strike, keyOf(world)]
    this.commander = new Commander(this)
  }
  /** Ready to be aimed, or why not. */
  static begin(world: StoryWorld, deps: RunDeps, who: string, ability: Ability, strike: (command: AnyCommand) => void): Strike | string {
    const state = momentOf(world, deps, who)
    if (!state) return 'cannot act now'
    const it = new Strike(world, deps, who, ability, state, strike)
    return it.commander.use(ability.shortcut) ?? it
  }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
  order(command: AnyCommand): void { this.#do(command) }
  /** The world has moved on. Says whether it can still be aimed. */
  refresh(world: StoryWorld): boolean {
    const key = keyOf(world)
    const same = key === this.#key && world.game === this.#world.game
    this.#world = world
    if (same) return true
    this.#key = key
    const state = momentOf(world, this.#deps, this.who)
    if (!state) return false
    this.snapshot = { ...this.snapshot, state, shown: state }
    for (const listener of this.#listeners) listener()
    return this.commander.armed !== null
  }
  /** Whom a click there would strike, without the party. */
  struck(hit: Hit | null): string[] {
    const { commander, snapshot: { state } } = this
    const command = commander.commandAt(hit)
    return command ? struckBy(this.#world, state, this.#deps, command) : []
  }
}
/** Everything that decides who stands on which square. */
const keyOf = ({ places, objects }: StoryWorld): string => JSON.stringify([Object.entries(places).map(([id, { x, y, layer }]) => [id, Math.floor(x), Math.floor(y), layer]), objects])
