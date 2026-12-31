// Preparations while a story is played: the card that gets the party ready, doing it, and taking it back. What is cast by whom is up to the rules, packages/crpg/src/preparing.ts.
import { EVERYBODY, firstPlan, isBlessing, keepUp, kit, mayPrepare, plannedOn, prepBoard, prepareParty, prepLines, SETTINGS, suggestedPlan, type Ability, type PrepBoard, type PrepBuff, type PrepMiss, type PrepPart, type PrepPlan, type Preparations, type RunDeps, type StoryWorld } from '@fukuro/crpg'
import type { Cue } from '@fukuro/render'
import type { GameEvent } from '@fukuro/rules'
import type { Game } from '@fukuro/story'
import { cuesFor } from '../game/cues.ts'
import { countedIn, isKeptOn, isPlanned, withKept, lengthOf, PART_NAMES, type PrepRoad } from '../game/preparing.ts'

/** What it needs of the story. */
export interface ReadyHost {
  readonly deps: RunDeps
  readonly game: Game<StoryWorld>
  readonly roaming: boolean
  /** Everybody stands still, and what was changed by other means is taken along. */
  halt(): void
  put(world: StoryWorld, events: GameEvent[]): void
  /** Shows it, while nobody can do anything else. */
  play(steps: Cue[][]): Promise<void>
  say(text: string): void
  changed(): void
  /** What the story has made of it. */
  goOn(): void
}
/** More pictures than this one after the other, and somebody looks at the clock. */
const PICTURES = 5
type Kept = { before: StoryWorld; after: StoryWorld; story: Game<StoryWorld>['story'] }
const standing = ({ game, places }: StoryWorld) => JSON.stringify([game.items, game.party.map(({ creature }) => { const at = places[creature]; return [game.creatures[creature], at && [at.x, at.y, at.layer]] })])

export class Readying implements PrepRoad {
  /** The card is open. Time stands still. */
  open = false
  /** What was not possible last time, until the party walks on or somebody has put it away. */
  missed: readonly PrepMiss[] = []
  #host: ReadyHost
  #kept: Kept | null = null
  #looked: { world: StoryWorld; can: boolean } | null = null
  #board: { game: StoryWorld['game']; places: StoryWorld['places']; board: PrepBoard; first: PrepPlan | null; suggested: PrepPlan | null } | null = null

  constructor(host: ReadyHost) { this.#host = host }
  get #world(): StoryWorld { return this.#host.game.world }
  /** The game has it, or the story has opened it. */
  get may(): boolean { return mayPrepare(this.#world, this.#host.deps) }
  /** Somebody of the party has something to prepare. Whoever has nothing need not hear of it. */
  get useful(): boolean { return this.may && this.board.buffs.length > 0 }
  /** The game lets little blessings stay on, and somebody has one. */
  get keeps(): boolean { return this.settings.always && this.board.buffs.some((b) => b.always) }
  get settings() { return { ...SETTINGS.prepare, ...this.#host.deps.settings?.prepare } }
  get kept(): Preparations { return this.#world.preparations }
  get board(): PrepBoard {
    const { game, places } = this.#world
    if (this.#board?.game !== game) this.#board = { game, places, board: prepBoard(this.#world, this.#host.deps), first: null, suggested: null }
    return this.#board.board
  }
  /** The one the player has made, or what the game begins with. */
  get plan(): PrepPlan {
    const { plan } = this.kept
    if (plan) return plan
    const { board } = this
    return (this.#board!.first ??= firstPlan(board, this.#host.deps))
  }
  /** What would help most, if the player asks for it. */
  get suggestion(): PrepPlan {
    const { board } = this
    return (this.#board!.suggested ??= this.may ? suggestedPlan(board) : suggestedPlan(board, board.buffs.filter((b) => b.always).map((b) => b.id)))
  }
  keep(part: Partial<Preparations>): void {
    // What was switched on works at once.
    this.#host.put(keepUp({ ...this.#world, preparations: { ...this.kept, ...part } }, this.#host.deps), [])
    this.#host.changed()
  }
  show(on: boolean): void {
    if (on === this.open || (on && (!this.useful || !this.#host.roaming))) return
    if (on) this.#host.halt()
    this.open = on
    this.#host.changed()
    if (!on) this.#host.goOn()
  }

  // ---- little blessings that stay on ----

  /** What such a skill keeps up all the time, if somebody uses it on the road: itself, or all little blessings of this hero. Empty: it is cast once, like any other. */
  blessingsOf(who: string, { shortcut, action }: Ability): PrepBuff[] {
    if (!this.settings.always || (shortcut.kind === 'order' ? shortcut.order !== 'little-blessings' : shortcut.kind !== 'spell' && shortcut.kind !== 'action')) return []
    const { content } = this.#host.deps
    const ids = shortcut.kind === 'order' ? kit(this.#world.game, content, who).filter((a) => isBlessing(a, content)).map((a) => a.action) : [action]
    if (!ids.some((id) => this.board.buffs.some((b) => b.always && b.id === id))) return []
    return prepLines(this.board, this.plan, 'always').filter((b) => ids.includes(b.id))
  }
  /** Are they on for this hero, or for everybody? */
  areOn(buffs: readonly PrepBuff[], who: string | null): boolean { return isKeptOn(this.plan, buffs, who === null ? EVERYBODY : [who]) }
  /** The effects that stay on this hero by themselves. Their time means nothing on the road. */
  keptOn(who: string): string[] {
    const { plan } = this.kept
    if (!this.settings.always || (plan && !Object.values(plan).some((it) => it.on.length > 0))) return []
    return prepLines(this.board, this.plan, 'always').filter((b) => plannedOn(this.plan, b).includes(who)).flatMap((b) => b.ways[0]!.gifts.map((g) => g.feature))
  }
  /** Null: for everybody, also for whoever comes along later. */
  switchBlessings(buffs: readonly PrepBuff[], who: string | null, on: boolean): void { this.keep({ plan: withKept(this.plan, buffs, who === null ? EVERYBODY : [who], on) }) }

  // ---- doing it ----

  /** Does what is missing. All of them cast at once, so it is over in a moment. `words`: what is said before. */
  async prepare(part: PrepPart, words = ''): Promise<void> {
    const host = this.#host
    if (!this.may || (!this.open && !host.roaming)) return
    this.open = false
    host.halt()
    const before = this.#world
    const { plan } = this
    const { content } = host.deps
    const { world, rounds, casts, misses, took } = prepareParty(before, host.deps, plan, part)
    this.missed = misses
    if (casts.length === 0) {
      // A spell that went wrong is gone all the same.
      if (rounds.length > 0) host.put(world, [])
      host.say(`${words}${misses.length > 0 ? 'Nothing is left for the rest. A night helps.' : isPlanned(this.board, plan, part) ? `${PART_NAMES[part]}: everything is in place already.` : `${PART_NAMES[part]}: nothing is planned.`}`)
      host.changed()
      return host.goOn()
    }
    const events = rounds.map((round) => round.flatMap((e) => (e.type === 'rules' ? [e.event] : [])))
    host.put(world, events.flat())
    this.#kept = { before, after: world, story: host.game.story }
    const each = Math.ceil(events.length / PICTURES)
    const steps = Array.from({ length: Math.ceil(events.length / each) }, (_, i) => cuesFor(events.slice(i * each, (i + 1) * each).flat(), world.game, content).flat())
    await host.play(steps.filter((it) => it.length > 0))
    host.say(`${words}${countedIn(this.board, casts.length)}${took > 0 ? ` in ${lengthOf(took)}` : ''}. ${misses.length > 0 ? 'Not everything was possible.' : 'You are ready.'}`)
    host.changed()
    host.goOn()
  }
  /** The part for the day, by itself after a night. */
  async morning(): Promise<void> {
    if (!this.may || !this.settings.nights || !this.kept.nights || !isPlanned(this.board, this.plan, 'day')) return
    await this.prepare('day', 'Good morning. ')
  }

  // ---- taking it back ----

  /** Nothing has been done since: nobody has walked, cast or been hurt, and the story has not gone on. */
  get canTakeBack(): boolean {
    const kept = this.#kept
    if (!kept || (!this.open && !this.#host.roaming)) return false
    const world = this.#world
    if (this.#looked?.world !== world) {
      const can = this.#host.game.story === kept.story && standing(world) === standing(kept.after)
      this.#looked = { world, can }
      if (!can) { this.#kept = null; this.missed = []; return false }
    }
    return this.#looked.can
  }
  takeBack(): void {
    if (!this.canTakeBack) return this.#host.say('There is nothing to take back.')
    const { before } = this.#kept!
    this.#kept = null
    this.missed = []
    this.open = false
    this.#host.put({ ...this.#world, game: before.game, rounds: before.rounds }, [])
    this.#host.say('Taken back. Nothing is used up.')
    this.#host.changed()
    this.#host.goOn()
  }
  forgetMissed(): void { this.missed = []; this.#host.changed() }
}
