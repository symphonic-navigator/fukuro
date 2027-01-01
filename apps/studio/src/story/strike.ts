// A blow, or a spell that harms or needs a place, while it is aimed and nobody fights yet. The aiming is that of a fight: this is the
// board it looks at, on which everybody stands where a fight would put them.
import { approach, isBlow, momentOf, struckBy, type Ability, type RunDeps, type Scene, type StoryWorld } from '@fukuro/crpg'
import type { Hit } from '@fukuro/render'
import { isHarmful, type AnyCommand, type Content } from '@fukuro/rules'
import type { Location } from '@fukuro/world'
import { Commander, type Board, type Opener } from '../game/commander.ts'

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
/** `closer`: they go there first, unnoticed, and strike from there. */
export type Way = Opener & { closer?: { to: Location; feet: number; runs: boolean; plan: Plan } }
/** Who strikes first, at whom and with what, while time stands still: everything that works against them from here, and the one of it that is meant. */
export class Plan implements Board {
  readonly scene: Scene
  readonly content: Content
  readonly snapshot: Board['snapshot']
  readonly at: string
  way: Way | null = null
  #own: Commander<Plan>
  #world: StoryWorld
  #deps: RunDeps
  #short: boolean
  #who: string
  #looked = false
  private constructor(world: StoryWorld, deps: RunDeps, who: string, state: Board['snapshot']['state'], at: string, short: boolean) {
    ;[this.#world, this.#deps, this.#short, this.#who] = [world, deps, short, who]
    this.scene = deps.scene
    this.content = deps.content
    this.snapshot = { state, shown: state, busy: false, question: null }
    this.#own = new Commander(this)
    this.at = at
  }
  /** Does anything work from here? Found sooner than all of it. */
  get works(): boolean { return this.#ways ? this.#ways.length > 0 : (this.#works ??= this.#own.opensAgainst(this.at)) }
  #works: boolean | null = null
  #ways: readonly Way[] | null = null
  #waits: readonly string[] | null = null
  #noCharge: string | null = null
  /** Each skill with its order. */
  get ways(): readonly Way[] {
    if (this.#ways) return this.#ways
    const { at, content } = this
    // The same weapon in each hand is one choice: there is time for one blow.
    this.#ways = this.#own.openersAgainst(at).filter(({ ability: a }, i, all) => a.shortcut.kind !== 'attack' || all.findIndex(({ ability: b }) => b.shortcut.kind === 'attack' && b.name === a.name) === i)
    this.#noCharge = this.#ways.some(({ ability }) => ability.shortcut.kind === 'charge' || !isBlow(ability, content)) ? null : this.#own.whyNoCharge(at)
    return this.#ways
  }
  /** The names of what would harm them, but takes more than the one action of a surprise. */
  get waits(): readonly string[] {
    return (this.#waits ??= this.#own.kitOf(this.#own.actor!).filter(({ problem, shortcut, action }) => problem === 'needs a whole turn' && (shortcut.kind === 'full-attack' || (action !== null && isHarmful(this.content.action(action))))).map((it) => it.name))
  }
  /** Why this is no moment for a charge. Null for whoever has a spell for it, or shoots: they were not thinking of one. */
  get noCharge(): string | null { return (this.ways, this.#noCharge) }
  /** Aims with what is meant. Where whoever goes closer first will stand, if the way begins with that. */
  get commander(): Commander<Plan> { return this.way?.closer?.plan.commander ?? this.#own }
  /** `short`: they are surprised, so there is one action and no more. */
  static of(world: StoryWorld, deps: RunDeps, who: string, at: string, short: boolean): Plan | null {
    const state = momentOf(world, deps, who, { short })
    return state?.encounter!.positions[at] ? new Plan(world, deps, who, state, at, short) : null
  }
  /** Adds a charge that begins with a few steps, where nobody would notice them. Only before a surprise: otherwise there is a whole turn. */
  comeCloser(): this {
    if (this.#looked || !this.#short || this.noCharge === null) return this
    this.#looked = true
    let plan: Plan | null = null
    const charge = () => plan?.ways.find(({ ability }) => ability.shortcut.kind === 'charge')
    const found = approach(this.#world, this.#deps, this.#who, this.at, (after) => { plan = Plan.of(after, this.#deps, this.#who, this.at, true); return charge() !== undefined })
    const way = charge()
    if (!found || !way) return this
    this.#ways = [...this.ways, { ...way, closer: { to: found.to, feet: found.feet, runs: found.runs, plan: plan! } }]
    this.#noCharge = null
    return this
  }
  /** What is meant at first. `wanted`: what the player has chosen before, if it works here too. */
  begin(wanted: string | null): this {
    const first = (is: (it: Way) => boolean) => this.ways.find(is)
    const blow = first(({ ability: { shortcut: s } }) => s.kind === 'attack' && s.hand === 'main-hand' && !s.thrown) ?? first((it) => it.ability.shortcut.kind === 'charge')
    // Whoever hits less often than not begins with a spell, if they have one: no wizard runs at somebody with a staff by accident.
    const better = blow && (blow.chance ?? 0) >= 50 ? blow : first((it) => !isBlow(it.ability, this.content)) ?? blow
    this.choose(first((it) => it.ability.key === wanted) ?? better ?? this.ways[0] ?? null)
    return this
  }
  choose(way: Way | null): void {
    this.way = way
    if (!way) return
    if (way.closer) way.closer.plan.choose(way.closer.plan.ways.find((it) => it.ability.key === way.ability.key)!)
    else this.#own.show(way)
  }
  // Nothing happens on this board: the order goes to the fight.
  subscribe = (): (() => void) => () => {}
  order(): void {}
}
/** With what a fight could begin from where somebody stands. */
export class Reach {
  readonly who: string
  readonly game: StoryWorld['game']
  #key: string
  #world: StoryWorld
  #deps: RunDeps
  /** With the one action of a surprise, and with a whole turn. */
  #boards = new Map<boolean, Commander<Board> | null>()
  #known = new Map<string, string | null>()
  constructor(world: StoryWorld, deps: RunDeps, who: string) {
    ;[this.#world, this.#deps, this.who, this.game, this.#key] = [world, deps, who, world.game, keyOf(world)]
  }
  /** Nobody has come to another square. */
  isOf(world: StoryWorld, who: string): boolean { return who === this.who && world.game === this.game && keyOf(world) === this.#key }
  /** Why the fight would begin with a refusal. `short`: they are surprised, so there is one action and no more. */
  refusal({ key, shortcut }: Ability, at: string, short: boolean): string | null {
    const id = `${key} ${at} ${short}`
    let why = this.#known.get(id)
    if (why === undefined) this.#known.set(id, why = this.#board(short)?.whyNotOpen(shortcut, at)?.replace(/, and no move action is left$/, ' with that one action') ?? null)
    return why
  }
  #board(short: boolean): Commander<Board> | null {
    let it = this.#boards.get(short)
    if (it === undefined) {
      const state = momentOf(this.#world, this.#deps, this.who, { short })
      const snapshot = state && { state, shown: state, busy: false, question: null }
      // Nothing happens on this board: it only answers.
      this.#boards.set(short, it = snapshot && new Commander<Board>({ scene: this.#deps.scene, content: this.#deps.content, snapshot, subscribe: () => () => {}, order() {} }))
    }
    return it
  }
}
/** Everything that decides who stands on which square. */
const keyOf = ({ places, objects }: StoryWorld): string => JSON.stringify([Object.entries(places).map(([id, { x, y, layer }]) => [id, Math.floor(x), Math.floor(y), layer]), objects])
