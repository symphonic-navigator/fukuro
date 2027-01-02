// Turns pointing and clicking into orders. It knows what is armed, what lies under the pointer and what would happen.
import { actionBy, attacksFully, type Boon, averageHit, damageSpan, sees, foreseenStrikes, actionValue, aimProblem, targetProblem, type Foreseen, actionDc, Company, signsOf, type PlaceGains, type Together, type BattleMap, fixtureArea, fixtureRange, operateProblem, pendingWork, smashChance, smashProblem, type Work,
  disarmOdds, disarmProblem, groundPreview, groundWords, knownTraps, whyNot, type Zone, perilsOn, areaPreview, attackRoll, auraOf, auraReach, aurasAround, type AuraReach, canReach, caughtBy, change, chargePath, chargeTrouble, currentActor, fullAttack, facesOf, goodFaces, hitChance, insteadOfAttack, isHarmful, lengthOf, look, mainWeapon, maneuverRoll, optionsFor, outcomeFor, previewAttack, previewDefensive, previewResistance, previewAid, previewSave, previewTouch, profile, rangeSquares, reachProblem, shortfall, space, threatenedSquares, threatLow, together,
  spellbooks, tagsOf, unmoved, weaponSquares, worksWithoutRoll, type AimedOption, type AnyCommand, type AttackSlot, type Cost, type Outcome, type CountedPart, type DeviceOption, type GameState, type GroundPreview, type MoveOption, type Peril, type Options, type Point, type SpellOption, type Victim, type World, } from '@fukuro/rules'
import { spanWords } from '../gui/action-facts.ts'
import { coats, coatsAgainst, delayTargets, HEROES, keyOf, kit, steeredBy, veilWords, type Coat, type Ability, type Shortcut } from '@fukuro/crpg'
import type { Hit, Mark, Overlays, Point2 } from '@fukuro/render'
import { groundLines, perilWords } from '../story/peril.ts'
import { groundsOf } from './grounds.ts'
import { pairsOf, teamLines, type TeamLine } from './together.ts'
import type { Session, Snapshot } from './session.ts'
import type { Scene } from '@fukuro/crpg'
import type { Action, Content, Veil } from '@fukuro/rules'

export type Armed =
  | { kind: 'attack'; weapon: string; thrown: boolean }
  | { kind: 'full-attack'; style: string[] }
  | { kind: 'charge' } | { kind: 'trip' } | { kind: 'disarm' } | { kind: 'bull-rush' }
  | { kind: 'withdraw' } | { kind: 'crawl' } | { kind: 'delay' }
  | { kind: 'spell'; spell: string; book: string; level: number }
  | { kind: 'action'; action: string }
  | { kind: 'device'; base: string }
  /** A thing that has to be aimed. */
  | { kind: 'thing'; thing: string }
export interface Hint {
  title: string
  /** Percent to hit. 100 without `coats`: no die has a say. */
  chance?: number
  /** The die in its colors, one bonus after the other. */
  coats?: Coat[]
  lines: string[]
  problem?: string
  /** Works, but somebody may not want it: friends in the fire. */
  warning?: string
  sums: { title: string; parts: CountedPart[] }[]
  /** What works because of where friends stand, or would work there. */
  team?: TeamLine[]
  /** It cannot be done now. The numbers say how it would go. */
  would?: true
  /** Enemies who may strike because of it, before it is done. */
  openings?: string[]
}
type Aiming = NonNullable<ReturnType<Commander['aiming']>>
/** What is shown around a skill: what it does to everybody it concerns, and for a whole area where it goes. */
interface Field { notes: Record<string, Mark>; area?: { squares: string[]; people: string[]; danger: string[] }; runs?: { from: Point2; to: Point2; risky: boolean; target: string }[] }
/** Kinds that are aimed at enemies, beside spells and abilities. */
/** One blow with the weapon in hand. Where it does not reach, they may charge instead. */
export const isPlain = (what: Shortcut): boolean => what.kind === 'attack' && what.hand === 'main-hand' && !what.thrown
const AT_ENEMIES: readonly string[] = ['attack', 'full-attack', 'charge', 'trip', 'disarm', 'bull-rush']
/** Something that wants another place first. `key` names it among all that can be done with the turn. */
interface Goal {
  key: string
  cost: Cost
  /** Whether it works from a place, asked with them standing there. */
  works: (w: World) => boolean
  /** Too far away from these all the same: asked first, because it is quick. */
  reach?: { of: readonly string[]; feet: number }
  /** Whether it also does all it is made for there. Such a place comes first, as long as nothing bad lies on the way. */
  whole?: (move: MoveOption) => boolean
  /** It lowers their guard: better beside nobody. */
  open?: boolean
  /** Only a wish, for whoever could do it from here as well: nothing is risked for it. */
  wish?: boolean
}
type Walk = { type: 'move'; actor: string; path: Point[] }
type Ordered = { command: AnyCommand; then?: AnyCommand & { target?: string }; /** It leads through something bad: only the second press counts. */ asks?: Peril[] }
type Intent = { arm: Armed } | Ordered | { choose: string; /** All of them so far are only reached from somewhere else. */ way?: Walk } | { problem: string }
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

/** When a walk in a fight wants a second press. `auto`: only if it is dangerous. `always`: also before each walk that the game puts before a skill or a shot. `off`: never. */
export type Confirms = 'always' | 'auto' | 'off'
/** What waits for a second press. */
export interface Asks {
  /** Something bad may come of it. Otherwise the player only wants to see the walk first. */
  danger: boolean
  /** All reasons in words, such as "Wolf may strike first". */
  why: string
  /** What the second press does, such as "to move". */
  deed: string
  /** What was pressed: the place or the enemy, or the button that sends off what has its targets. */
  by: 'place' | 'button'
}
/** One reason why a walk is dangerous. */
interface Danger { kind: 'strikes' | 'flanked' | 'blow' | 'ground'; text: string }

/** What orders are given on: a fight, or a moment of the open world while somebody aims. */
export interface Board {
  readonly snapshot: Pick<Snapshot, 'state' | 'shown' | 'busy' | 'question'>
  readonly content: Content
  readonly scene: Pick<Scene, 'size' | 'objects'>
  subscribe(listener: () => void): () => void
  order(command: AnyCommand): Promise<void> | void
  /** While the turn is written down instead of played, nothing is lost by ending it. */
  readonly score?: { open: boolean }
}
/** What somebody has begun before the fight: at once, or as soon as it is their turn. */
interface Wish { who: string; what: Shortcut; command: AnyCommand | null; /** Whom it is for. */ at: string | null; turns: string[] }
/** A blow that was ordered before the fight. */
interface Blow { who: string; at: string; /** What they strike with. Null: whatever fits into the turn. */ what: Shortcut | null; /** Why it cannot be done with the turn they have. */ fails: (why: string) => void }
/** Something that works against somebody right now. `hit` is where one would click for it. */
export interface Opener { ability: Ability; armed: Armed; chosen: string[]; hit: Hit; command: AnyCommand; /** In percent, if a die has a say or it is sure. */ chance: number | null }
/** So many turns it stays in mind: a spell that takes a whole round has to wait for the second one. */
const PATIENCE = 2

export class Commander<B extends Board = Session> {
  readonly session: B
  armed: Armed | null = null
  /** The end of the turn was asked for while attacks are left. The same once more is a yes. */
  #leaving: { turn: string; left: number; at: number } | null = null
  /** Targets picked so far, for spells with several. */
  chosen: string[] = []
  #careful = new Set<string>()
  /** What lies under the pointer, as it was found. */
  #found: Pointed | null = null
  /** Whom or what one points at. Two on one square: whoever the armed thing is for. */
  get hit(): Hit | null { return this.#meant(this.#found) }
  /** An order that leads through something bad and has been given once. The same one once more is a yes. */
  #asked: { intent: Ordered; order: string; at: number; by: Asks['by'] } | null = null
  /** When a walk wants a second press. The player decides, in the settings. */
  confirms: Confirms = 'auto'
  #listeners = new Set<() => void>()
  #kits: { state: GameState; of: Map<string, Ability[]> } | null = null
  #cache: { state: GameState; options: Options | null; threatened: Set<string>; walks: Map<string, MoveOption | null>; ways: Map<string, { move: MoveOption; risk: number }[]> } | null = null
  #version = 0
  /** The strike at the end of a walk. */
  #next: { actor: string; command: AnyCommand } | null = null
  #actor: string | null = null
  /** What was taken from the bar and is being aimed now. */
  #taken: Shortcut | null = null
  /** Whom somebody has in mind: pointed at last, before they went into the bar. The bar shows how each skill would fare, and aiming begins there. */
  #eyed: string | null = null
  /** Somebody is choosing a skill right now: whoever it would be for is marked. */
  choosing: () => boolean = () => false
  /** The skill that is looked at in the bar right now, if whoever has the turn could use it. */
  looksAt: () => Ability | null = () => null
  /** Hears what somebody has done, not what was only aimed and put away. */
  did: ((who: string, what: Shortcut) => void) | null = null

  #wish: Wish | null = null
  #blow: Blow | null = null

  constructor(session: B) {
    this.session = session
    session.subscribe(() => {
      // While something plays nobody has an order to give, but it is still the same turn.
      if (!session.snapshot.busy && this.actor !== this.#actor) {
        this.#actor = this.actor
        this.armed = null
        this.chosen = []
        this.#asked = null
      }
      // The last attack is done: the next click walks again.
      if (!session.snapshot.busy && this.actor && this.armed?.kind === 'full-attack' && this.options?.fullAttack.problem) this.armed = null
      const next = this.#next
      if (next && !session.snapshot.busy && !session.snapshot.state.pending) {
        this.#next = null
        // Not inside this notice: the session is still in the middle of its own work.
        if (this.actor === next.actor) queueMicrotask(() => { if (this.actor === next.actor) void session.order(next.command) })
      }
      if (!session.snapshot.state.encounter) [this.#wish, this.#blow] = [null, null]
      this.#grant()
      this.#changed()
    })
    this.#actor = this.actor
  }
  /** The fight has begun with this. `command`: its caster was faster than everybody else, so it goes off at once. Otherwise it is ready to be aimed on their turn. */
  expect(who: string, what: Shortcut, command: AnyCommand | null = null, at: string | null = null): void {
    this.#wish = { who, what, command, at, turns: [] }
    this.#grant()
  }
  /** The fight has begun with a blow, and nobody has acted before whoever strikes it: it falls without a second order. */
  strike(who: string, at: string, fails: (why: string) => void = () => {}, what: Shortcut | null = null): void {
    this.#blow = { who, at, fails, what }
    this.#grant()
  }
  /** From where they stand, after a few steps, or as a charge, whatever fits into the turn. Never through something bad: there the player is asked. */
  #strikes({ who, at, fails, what }: Blow): void {
    // Somebody faster of the party stands first. They act together, so nobody loses anything.
    if (this.actor !== who && !this.switchTo(who)) return
    const go = () => {
      if (this.actor !== who || this.armed) return
      this.#eyed = at
      const problem = what && this.use(what)
      // All its attacks are too much for a round of surprise: one now, and the rest of the plan with the next turn.
      const single = what?.kind === 'full-attack' && problem !== null
      if (single) this.expect(who, what, null, at)
      else if (what && problem) {
        // It takes more than the one action of a surprise round: ready with the next turn.
        this.expect(who, what, null, at)
        return fails(problem)
      }
      const falls = this.#falls(at, !what || single || isPlain(what))
      // The player has said so already, when the fight began.
      if (falls === 'as aimed') return this.#press(this.#on(at), true)
      this.arm(null)
      if (falls === 'as a charge') return this.order({ type: 'charge', actor: who, target: at })
      fails(falls.fails)
    }
    queueMicrotask(go)
  }
  /** How the blow in hand would reach them in this turn. `runs`: if not otherwise, they may charge instead. */
  #falls(at: string, runs: boolean): 'as aimed' | 'as a charge' | { fails: string } {
    const intent = this.intent(this.#on(at))
    if (intent && 'command' in intent && !intent.asks) return 'as aimed'
    const way = runs && this.options?.charge.find((t) => t.target === at)?.problem === null ? this.#read((w) => chargePath(w, this.actor!, at)) : null
    if (Array.isArray(way) && this.#read((w) => perilsOn(w, this.actor!, way)).length === 0) return 'as a charge'
    return { fails: intent && 'problem' in intent ? intent.problem : 'the way there is dangerous' }
  }
  /** Why a fight that begins now with this at them would begin with a refusal. Null: it falls, or takes a whole turn and waits for one. */
  whyNotOpen(what: Shortcut, at: string): string | null {
    // Before a fight whoever is no enemy counts as a friend, and nothing says how far a blow at them would go.
    if (this.#isFriend(at)) return null
    this.arm(null)
    this.#eyed = at
    const problem = this.use(what)
    const single = what.kind === 'full-attack' && problem !== null
    if (problem !== null && !single) return problem === 'needs a whole turn' ? null : problem
    const falls = this.#falls(at, single || isPlain(what))
    this.arm(null)
    return typeof falls === 'string' ? null : falls.fails
  }
  #grant(): void {
    const blow = this.#blow
    if (blow && this.actor) {
      this.#blow = null
      // Not inside a notice: the session is still in the middle of its own work.
      queueMicrotask(() => this.#strikes(blow))
    }
    const wish = this.#wish
    if (!wish || this.actor !== wish.who) return
    // Not inside a notice: the session is still in the middle of its own work.
    queueMicrotask(() => {
      if (this.#wish !== wish || this.actor !== wish.who) return
      const { round, surprise } = this.session.snapshot.state.encounter!
      const turn = `${round} ${surprise}`
      if (wish.turns.includes(turn)) return
      wish.turns.push(turn)
      const { command } = wish
      const able = this.kitOf(wish.who).find((a) => keyOf(a.shortcut) === keyOf(wish.what))?.problem === null
      if (able && command) {
        this.#wish = null
        this.did?.(wish.who, wish.what)
        this.order(command)
      } else if (able) {
        this.#wish = null
        if (wish.at !== null) this.#eyed = wish.at
        if (this.armed === null) this.use(wish.what)
      } else if (wish.turns.length >= PATIENCE) this.#wish = null
      else this.#wish = { ...wish, command: null }
    })
  }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
  /** For React: changes with every change. */
  version = (): number => this.#version
  #changed(): void {
    this.#version++
    for (const listener of this.#listeners) listener()
  }

  /** The creature that waits for an order of the player, if any. */
  get actor(): string | null {
    const { state, question, busy } = this.session.snapshot
    if (busy || question || !state.encounter || state.encounter.winner !== null) return null
    const actor = currentActor(state.encounter)
    return actor && steeredBy(state, this.session.content, actor) === 'player' ? actor : null
  }
  /** Whose turn it is by the rules, if the player leads them, also while a film still plays. */
  get upNext(): string | null {
    const { encounter } = this.session.snapshot.state
    const actor = encounter && encounter.winner === null ? currentActor(encounter) : null
    return actor && steeredBy(this.session.snapshot.state, this.session.content, actor) === 'player' ? actor : null
  }
  #read<T>(read: (w: World) => T): T { return look(this.#now, this.session.content, read) }
  #stand: GameState | null = null
  /** How things are, or would be from where one goes first. */
  get #now(): GameState { return this.#stand ?? this.session.snapshot.state }
  /** Answers as if whoever acts stood there already. Null: where they are. */
  #from<T>(at: Point | null, ask: () => T): T {
    if (!at) return ask()
    // What can be done with the turn is found out for the place where they are.
    this.#known()
    const before = this.#stand
    this.#stand = this.#standingAt(at)
    try { return ask() } finally { this.#stand = before }
  }
  get options(): Options | null { return this.#known().options }
  #known() {
    const { state } = this.session.snapshot
    const { actor } = this
    if (this.#cache?.state !== state || this.#cache.options?.actor !== (actor ?? undefined)) {
      this.#cache = { state, options: actor ? this.#read((w) => optionsFor(w, actor)) : null, threatened: actor ? this.#read((w) => threatenedSquares(w, actor)) : new Set(), walks: new Map(), ways: new Map() }
    }
    return this.#cache
  }

  arm(armed: Armed | null): void {
    this.armed = JSON.stringify(armed) === JSON.stringify(this.armed) ? null : armed
    this.#taken = null
    this.chosen = []
    // Whoever takes something else in hand has not said yes.
    this.#asked = null
    this.#changed()
  }
  /** Everything a creature can do, also when it isn't its turn. */
  kitOf(id: string): Ability[] {
    const { state } = this.session.snapshot
    if (this.#kits?.state !== state) this.#kits = { state, of: new Map() }
    const old = this.#kits.of.get(id)
    if (old) return old
    const abilities = kit(state, this.session.content, id).map((a) => (a.shortcut.kind === 'order' && a.shortcut.order === 'cast-defensively' && this.#careful.has(id) ? { ...a, on: true, locked: true } : a))
    this.#kits.of.set(id, abilities)
    return abilities
  }
  /** Who can act right now and may take over from each other. */
  get group(): string[] { return this.actor ? this.#read((w) => together(w)) : [] }
  /** Everybody whose time it is, whoever leads them, also while a film still plays. */
  get sharing(): string[] {
    const { state } = this.session.snapshot
    if (this.#sharing?.state !== state) this.#sharing = { state, ids: this.#read((w) => together(w)) }
    return this.#sharing.ids
  }
  #sharing: { state: GameState; ids: string[] } | null = null
  /** Lets another one of the group go on. */
  switchTo(id: string): boolean {
    const { actor, group } = this
    if (!actor || id === actor || !group.includes(id)) return false
    this.order({ type: 'switch', actor, to: id })
    return true
  }
  /** Does what lies in a slot, or gets it ready to be aimed. Says what is in the way. `lock`: a stance stays on until it is switched off, and not only for this round. */
  use(shortcut: Shortcut, lock = false): string | null {
    const { actor } = this
    if (!actor) return 'nobody waits for an order'
    const key = JSON.stringify(shortcut)
    const ability = this.kitOf(actor).find((a) => JSON.stringify(a.shortcut) === key)
    if (!ability) return 'not there now'
    if (ability.problem !== null) return ability.problem
    const armed = this.#armedFor(ability)
    // In the middle of a full attack the same style again means "go on", not "put it away".
    if (armed?.kind === 'full-attack' && this.attacksLeft) this.armed = null
    if (armed) this.arm(armed)
    else switch (shortcut.kind) {
      case 'order':
        if (shortcut.order === 'little-blessings') return 'only between fights'
        if (shortcut.order === 'cast-defensively') { this.setDefensive(!this.defensive); break }
        this.order(shortcut.order === 'escape' || shortcut.order === 'escape-all' ? { type: 'escape', actor, all: shortcut.order === 'escape-all' } : shortcut.order === 'total-defense' || shortcut.order === 'search' || shortcut.order === 'stand-up' ? { type: shortcut.order, actor } : { type: 'ready', actor, trigger: shortcut.order }); break
      case 'ready': this.order({ type: 'ready', actor, reaction: shortcut.reaction }); break
      case 'spell': {
        const { spell, book, level } = shortcut
        this.order({ type: 'cast', actor, book, spell, level, defensive: this.defensive })
        break
      }
      case 'action': this.order({ type: 'use', actor, action: shortcut.action, ...(ability.on === null ? {} : { lasts: lock ? 'locked' : 'round' }) }); break
      case 'potion': case 'device': this.order({ type: 'use-item', actor, item: ability.item! }); break
    }
    if (this.aims(ability)) this.#taken = this.armed ? shortcut : null
    else this.did?.(actor, shortcut)
    return null
  }
  /** What has to be aimed, ready for it. Null: it is done at once. */
  #armedFor(ability: Ability): Armed | null {
    const { shortcut } = ability
    if (!this.aims(ability)) return null
    switch (shortcut.kind) {
      case 'attack': {
        if (ability.weapon === null) return null
        const { fullAttack } = this.options ?? {}
        if (this.attacksLeft && !shortcut.thrown && (ability.weapon === this.#read((w) => mainWeapon(w, this.actor!)) || fullAttack!.slots.some((s) => s.weapon === ability.weapon))) return { kind: 'full-attack', style: [] }
        return { kind: 'attack', weapon: ability.weapon, thrown: shortcut.thrown }
      }
      case 'full-attack': return { kind: 'full-attack', style: shortcut.style }
      case 'spell': return { kind: 'spell', spell: shortcut.spell, book: shortcut.book, level: shortcut.level }
      case 'action': return { kind: 'action', action: shortcut.action }
      case 'device': return { kind: 'device', base: shortcut.base }
      case 'order': case 'ready': case 'potion': case 'step': return null
      default: return { kind: shortcut.kind }
    }
  }
  /** Whom the bar speaks about, as long as they are there. */
  get eyed(): string | null {
    const id = this.#eyed
    const { encounter, creatures } = this.session.snapshot.state
    return id && encounter?.positions[id] && creatures[id] && !creatures[id].dead ? id : null
  }
  /** Keeps somebody in mind, friend or enemy. */
  eye(id: string | null): void {
    if (id === this.#eyed) return
    this.#eyed = id
    this.#changed()
  }
  /** Everything that works against somebody from here and in this turn, with the best place for whatever has an area. What leads through something bad is left out. */
  openersAgainst(target: string): Opener[] { return this.#meaning(target, (kit) => kit.flatMap((ability) => this.#openerWith(ability, target) ?? [])) ?? [] }
  /** Is there anything of that kind at all? */
  opensAgainst(target: string): boolean { return this.#meaning(target, (kit) => kit.some((ability) => this.#openerWith(ability, target) !== null)) ?? false }
  #meaning<T>(target: string, ask: (kit: Ability[]) => T): T | null {
    const { actor } = this
    if (!actor) return null
    const kept = [this.armed, this.chosen, this.#found, this.#eyed] as const
    this.#eyed = target
    try { return ask(this.kitOf(actor)) } finally { [this.armed, this.chosen, this.#found, this.#eyed] = kept }
  }
  #openerWith(ability: Ability, target: string): Opener | null {
    if (ability.problem !== null || ability.on !== null) return null
    const armed = this.#armedFor(ability)
    if (!armed) return null
    ;[this.armed, this.chosen] = [armed, []]
    const aim = this.aiming()
    if (!aim) return AT_ENEMIES.includes(armed.kind) ? this.#openerAt(ability, armed, [], this.#on(target)) : null
    if (!this.#means(aim.id, target) || this.#unmoved(aim, target) !== null) return null
    const { option } = aim
    if (option.kind === 'self') return this.#caught(aim.id, aim.casterLevel, this.session.snapshot.state.encounter!.positions[this.actor!]!).wanted.includes(target) ? this.#openerAt(ability, armed, [], this.#on(target)) : null
    if (option.kind === 'place') {
      const own = this.middleOf(target)
      for (const spot of [this.#bestPlace(aim), own]) {
        const hit = spot && this.hitAt(spot)
        const at = hit && this.#aimAt(hit)
        const way = at && this.#caught(aim.id, aim.casterLevel, at).wanted.includes(target) ? this.#openerAt(ability, armed, [], hit) : null
        if (way) return way
      }
      return null
    }
    // All of it at them, or if it has to be several, at those beside them too.
    const more = option.count - 1
    const others = this.session.content.action(aim.id).shots !== undefined ? Array<string>(more).fill(target) : this.targets().filter((id) => id !== target && option.targets.some((t) => t.target === id && t.problem === null)).slice(0, more)
    return this.#openerAt(ability, armed, others, this.#on(target)) ?? (others.length > 0 ? this.#openerAt(ability, armed, [], this.#on(target)) : null)
  }
  #openerAt(ability: Ability, armed: Armed, chosen: string[], hit: Hit): Opener | null {
    this.chosen = chosen
    const intent = this.intent(hit)
    if (!intent || 'problem' in intent || 'arm' in intent || ('command' in intent && intent.asks)) return null
    const command = this.commandAt(hit)
    const { state } = this.session.snapshot
    if (!command || whyNot(state, command, this.session.content) !== null) return null
    this.#found = hit
    return { ability, armed, chosen, hit, command, chance: this.hint()?.chance ?? null }
  }
  /** Aims with it, as if somebody pointed there: from now on the ground and the card speak of it. */
  show({ armed, chosen, hit }: Opener): void {
    ;[this.armed, this.chosen, this.#found] = [armed, chosen, hit]
    this.#changed()
  }
  /** Why nobody can be charged from here. Null: one can, or whoever has the turn does not strike with what they hold. */
  whyNoCharge(target: string): string | null {
    const { options, actor } = this
    if (!options || !actor || options.charge.some((t) => t.target === target && t.problem === null) || this.#read((w) => profile(w, actor, mainWeapon(w, actor)).ranged)) return null
    return options.hurdles.charge ?? this.#trouble(target).why
  }
  /** A dry run: what this would do to whoever one has in mind, without arming it. Null: it needs nobody. */
  tryOut(ability: Ability): Hint | null {
    const { eyed, armed, chosen } = this
    const found = this.#found
    const would = eyed === null || !this.actor || eyed === this.actor ? null : this.#armedFor(ability)
    if (!would || ['withdraw', 'crawl', 'delay'].includes(would.kind) || (would.kind === 'action' && this.session.content.action(would.action).target.kind === 'self')) return null
    ;[this.armed, this.chosen, this.#found] = [would, [], this.#on(eyed!)]
    try {
      const hint = this.hint()
      // Too far away, or no time left: what it would do from here is worth knowing all the same.
      return hint?.problem && !POINTLESS.test(hint.problem) ? { ...this.#regardless(would, eyed!), problem: hint.problem, would: true } : hint
    } finally { [this.armed, this.chosen, this.#found] = [armed, chosen, found] }
  }
  #regardless(would: Armed, target: string): Hint {
    const { actor, options } = this
    const aim = this.aiming()
    if (aim && aim.option.kind !== 'place') return this.#aimHint(aim, this.hit!, actor!)
    const { kind } = would
    if (kind === 'attack' && this.#fully(would, options!)) return this.#attackHint({ type: 'full-attack', actor: actor!, target, style: [], index: 0 }, options!)
    if (kind === 'attack') return this.#attackHint({ type: 'attack', actor: actor!, target, weapon: would.weapon, thrown: would.thrown }, options!)
    if (kind === 'full-attack') return this.#attackHint({ type: 'full-attack', actor: actor!, target, style: would.style, index: 0 }, options!)
    if (kind === 'charge' || kind === 'trip' || kind === 'disarm' || kind === 'bull-rush') return this.#maneuverHint(kind, target)
    return { title: '', lines: [], sums: [] }
  }
  #done(): void { if (this.armed && this.#taken && this.actor) this.did?.(this.actor, this.#taken) }
  /** Whether something has to be aimed first. The others are done as soon as they are used. */
  aims({ shortcut, on }: Ability): boolean {
    const aimless = (id: string) => this.session.content.action(id).target.kind === 'self'
    switch (shortcut.kind) {
      case 'order': case 'ready': case 'potion': return false
      case 'spell': return !aimless(shortcut.spell)
      case 'action': return on !== true && !aimless(shortcut.action)
      case 'device': return !aimless(this.session.content.item(shortcut.base).use!)
      default: return true
    }
  }
  /** Is this what is being aimed? */
  isArmed({ shortcut, weapon }: Ability): boolean {
    const { armed } = this
    if (!armed || armed.kind !== shortcut.kind) return false
    switch (shortcut.kind) {
      case 'attack': return armed.kind === 'attack' && armed.weapon === weapon && armed.thrown === shortcut.thrown
      case 'full-attack': return armed.kind === 'full-attack' && armed.style.join() === shortcut.style.join()
      case 'spell': return armed.kind === 'spell' && armed.spell === shortcut.spell && armed.book === shortcut.book && armed.level === shortcut.level
      case 'action': return armed.kind === 'action' && armed.action === shortcut.action
      case 'device': return armed.kind === 'device' && armed.base === shortcut.base
      default: return true
    }
  }
  /** Whether a click on a portrait means this creature as a target. */
  aimsAt(id: string): boolean {
    if (this.armed?.kind !== 'delay' && this.aiming()?.option.kind !== 'creatures') return false
    // The portraits offer only who is meant: a click there is often for choosing a hero.
    if (this.armed?.kind !== 'delay' && !this.targets().includes(id)) return false
    const intent = this.intent(this.#on(id))
    return intent !== null && !('problem' in intent)
  }
  clickOn(id: string): void { this.click(this.#on(id)) }
  pointAt(id: string): void { this.point(this.#on(id)) }
  #on(id: string): Pointed {
    const at = this.middleOf(id)
    return { point: at, square: at && { x: Math.floor(at.x), y: Math.floor(at.y) }, actor: id, thing: null, named: true }
  }
  /** Somebody can stand over a friend on the ground. What is aimed goes to the one of them it is for, whichever of the two the pointer finds. A name that was pressed means nobody else. */
  #meant(hit: Pointed | null): Hit | null {
    const { actor } = hit ?? {}
    const positions = this.session.snapshot.state.encounter?.positions
    if (!hit || !actor || hit.named || !positions?.[actor]) return hit
    const aim = this.aiming()
    if (aim?.option.kind !== 'creatures') return hit
    const { targets } = aim.option
    const here = this.#read((w) => {
      const squares = new Set(space.squaresOf(w, actor).map(space.keyOf))
      return w.present().filter((id) => id !== actor && space.squaresOf(w, id).some((s) => squares.has(space.keyOf(s))))
    })
    if (here.length === 0) return hit
    // First whoever it works on, then whoever it would be for if something were not in the way.
    const suits = (id: string) => {
      const target = targets.find((t) => t.target === id)
      return !target || POINTLESS.test(target.problem ?? '') || !this.#means(aim.id, id) ? 0 : target.problem === null ? 2 : 1
    }
    const { square } = hit
    const on = (id: string) => Number(square !== null && this.#read((w) => space.squaresOf(w, id).some((s) => s.x === square.x && s.y === square.y)))
    const [best] = here.sort((a, b) => suits(b) - suits(a) || on(b) - on(a) || a.localeCompare(b))
    return suits(best!) > suits(actor) ? { ...hit, actor: best! } : hit
  }
  /** Whether whoever acts casts defensively. */
  get defensive(): boolean { return this.actor !== null && this.isCareful(this.actor) }
  isCareful(id: string): boolean { return this.#careful.has(id) }
  /** Somebody casts defensively from now on, until they stop. */
  setDefensive(on: boolean, id: string | null = this.actor): void {
    if (id === null) return
    if (on) this.#careful.add(id)
    else this.#careful.delete(id)
    this.#kits = null
    this.#changed()
  }
  /** What is left of the full attack that has begun, and whether anybody can be struck with it from here. Null: none is running, or it cannot go on. `asks`: the end of the turn waits for a second yes. */
  get attacksLeft(): { left: number; reach: boolean; asks: boolean } | null {
    const running = this.actor ? this.options?.fullAttack : null
    if (!running?.running || running.problem !== null) return null
    const left = running.slots.length
    return { left, reach: running.targets.length > 0, asks: this.#leaving?.turn === this.#turn() && this.#leaving.left === left }
  }
  #turn(): string { return `${this.session.snapshot.state.encounter?.round} ${this.actor}` }
  /** Ends the turn. With attacks left for somebody in reach it asks first, once. */
  endTurn(): void {
    const { actor, attacksLeft: rest } = this
    if (!actor) return
    const now = performance.now()
    if (rest?.reach && !this.session.score?.open) {
      if (!rest.asks) {
        this.#leaving = { turn: this.#turn(), left: rest.left, at: now }
        return this.#changed()
      }
      // The second half of a double click has read nothing yet.
      if (now - this.#leaving!.at < 400) return
    }
    this.#leaving = null
    this.order({ type: 'end-turn', actor })
  }
  /** Everything that needs no aim. */
  order(command: AnyCommand): void {
    this.#next = null
    this.armed = null
    this.chosen = []
    this.#asked = null
    void this.session.order(command)
  }
  point(hit: Hit | null): void {
    const before = this.#found
    this.#found = hit
    if (JSON.stringify(hit && [hit.actor, hit.square, corner(hit)]) === JSON.stringify(before && [before.actor, before.square, corner(before)])) return
    // The way from an enemy down to the bar leads across the others: with the mouse only enemies are kept in mind.
    if (hit?.actor && this.#isEnemy(hit.actor)) this.#eyed = hit.actor
    // Whoever turns to something else has not said yes.
    if (hit && this.#asked && !this.isAsked(this.intent(hit))) this.#asked = null
    this.#changed()
  }
  /** Steps back one thing: the last target, then what is armed. Says whether there was anything. */
  cancel(): boolean {
    if (this.#asked) return this.#asked = null, this.#changed(), true
    if (this.chosen.length > 0) this.chosen = this.chosen.slice(0, -1)
    else if (this.armed) this.armed = null
    else return false
    this.#changed()
    return true
  }

  #opened: { state: GameState; of: Map<string, Foreseen[]> } | null = null
  /** Which enemies would get to strike first if this were done now. Only those one can see: nobody learns of the others here. */
  openingsOf(...commands: AnyCommand[]): string[] { return [...new Set(this.#foreseen(commands).map((it) => it.who))] }
  /** The same with the place on the way where each of them would strike, and how likely it hits. */
  #foreseen(commands: AnyCommand[]): Foreseen[] {
    const { state } = this.session.snapshot
    if (!state.encounter) return []
    const key = JSON.stringify(commands)
    if (this.#opened?.state !== state) this.#opened = { state, of: new Map() }
    const { of } = this.#opened
    if (!of.has(key)) of.set(key, foreseenStrikes(state, commands, this.session.content).filter(({ who }) => this.#read((w) => !this.actor || sees(w, this.actor, who))))
    return of.get(key)!
  }
  /** The same for a skill that needs no aim, or that is only looked at. */
  openingsOfUsing(ability: Ability): string[] { const command = this.#orderOf(ability); return command ? this.openingsOf(command) : [] }
  /** The order a skill gives that needs no aim. */
  #orderOf(ability: Ability): AnyCommand | null {
    const { actor } = this
    if (!actor || ability.problem !== null || ability.on !== null || this.aims(ability)) return null
    const { shortcut } = ability
    return shortcut.kind === 'spell' ? { type: 'cast', actor, book: shortcut.book, spell: shortcut.spell, level: shortcut.level, defensive: this.defensive }
      : shortcut.kind === 'order' && shortcut.order === 'stand-up' ? { type: 'stand-up', actor }
      : shortcut.kind === 'action' ? { type: 'use', actor, action: shortcut.action }
      : shortcut.kind === 'potion' || shortcut.kind === 'device' ? { type: 'use-item', actor, item: ability.item! } : null
  }
  /** One line for it, or none. */
  openingWords(who: readonly string[]): string | null { return who.length === 0 ? null : `${this.#crowd(who)} may strike first` }
  /** Their names. If some are called the same, how many they are. */
  #crowd(who: readonly string[]): string {
    const names = [...new Set(who.map((id) => this.session.snapshot.state.creatures[id]!.name))]
    return names.length < who.length ? `${who.length} enemies` : names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
  }

  /** The spell or ability being aimed. */
  aiming(): { option: AimedOption | SpellOption | DeviceOption; id: string; casterLevel: number } | null { return this.#aimingWith(this.armed) }
  #aimingWith(armed: Armed | null): ReturnType<Commander['aiming']> {
    const { options } = this
    if (!options || !armed) return null
    if (armed.kind === 'spell') {
      const option = options.spells.find((s) => s.spell === armed.spell && s.book === armed.book && s.level === armed.level)
      return option ? { option, id: option.spell, casterLevel: option.casterLevel } : null
    }
    if (armed.kind === 'action') {
      const option = options.actions.find((a) => a.id === armed.action)
      return option ? { option, id: option.id, casterLevel: this.#read((w) => w.stat(options.actor, 'level').total) } : null
    }
    if (armed.kind === 'device') {
      const option = options.devices.find((d) => d.base === armed.base)
      return option ? { option, id: option.id, casterLevel: option.casterLevel } : null
    }
    return null
  }
  #aimAt(hit: Hit | null): Point | null {
    const aim = this.aiming()
    if (!aim || aim.option.kind !== 'place' || !hit) return null
    const { target } = this.session.content.action(aim.id)
    const under = hit.actor ? this.session.snapshot.state.encounter?.positions[hit.actor] : undefined
    if (target.kind === 'burst') {
      const at = under ?? corner(hit)
      return at ? { x: at.x, y: at.y, layer: under ? under.layer : this.#layerAt(hit, at) } : null
    }
    const square = target.kind === 'square' ? hit.square : (under ?? hit.square)
    return square ? { x: square.x, y: square.y, layer: under && square === under ? under.layer : this.#layerAt(hit, square) } : null
  }
  /** How high the floor of a square is that is closest to a height. */
  #floorNear(x: number, y: number, height: number): number {
    const map = this.session.snapshot.state.encounter?.map
    const at = map && space.floorsAt(map, x, y).find((p) => p.layer === this.#layerAt({ point: { x, y, height }, square: null, actor: null, thing: null }, { x, y }))
    return at ? space.heightOf(map, at) : height
  }
  /** The floor that is meant: the one closest in height to where the pointer is. */
  #layerAt({ point }: Hit, { x, y }: { x: number; y: number }): number {
    const map = this.session.snapshot.state.encounter?.map
    if (!map) return 0
    const height = point?.height ?? 0
    const floors = space.floorsAt(map, x, y)
    return floors.reduce<Point | null>((a, b) => (a && Math.abs(space.heightOf(map, a) - height) <= Math.abs(space.heightOf(map, b) - height) ? a : b), null)?.layer ?? 0
  }
  /** Squares above or below the ground, with their height. */
  get raised(): Record<string, number> {
    const map = this.session.snapshot.shown.encounter?.map
    if (!map?.heights) return {}
    if (this.#raised?.map !== map) {
      const closed = new Set([...map.walls, ...map.obstacles, ...(map.holes ?? [])])
      this.#raised = { map, squares: Object.fromEntries(Object.entries(map.heights).filter(([key]) => !closed.has(key))) }
    }
    return this.#raised.squares
  }
  #raised: { map: BattleMap; squares: Record<string, number> } | null = null
  #commandFor(targets: string[] | null, at: Point | null): AnyCommand | null {
    const { armed, actor } = this
    if (!actor || !armed) return null
    const aim = { ...(targets ? { targets } : {}), ...(at ? { at } : {}) }
    if (armed.kind === 'spell') return { type: 'cast', actor, book: armed.book, spell: armed.spell, level: armed.level, defensive: this.defensive, ...aim }
    if (armed.kind === 'device') { const item = this.options?.devices.find((d) => d.base === armed.base)?.item; return item ? { type: 'use-item', actor, item, ...aim } : null }
    return armed.kind === 'action' ? { type: 'use', actor, action: armed.action, ...aim } : null
  }
  /** Sends off a spell with the targets chosen so far, or one that works around the caster. */
  confirm(): void {
    // Whatever waits for a yes gets it, wherever the pointer is.
    if (this.#asked?.by === 'place') return this.#carryOut(this.#asked.intent)
    const aim = this.aiming()
    if (!aim) return
    const chosen = aim.option.kind === 'self' ? null : this.chosen
    const command = chosen?.length === 0 ? null : this.#commandFor(chosen, null)
    if (!command) return
    const way = chosen && this.#wayFor(aim, chosen)
    const actor = this.actor!
    // The press is a yes of its own, so a harmless walk needs no other.
    if (!this.#agreed(this.#withPerils(way ? { command: way, then: command } : { command }), 'button', ['danger'])) return
    this.#done()
    this.order(way ?? command)
    if (way) this.#next = { actor, command }
  }

  // ---- pointing without a mouse ----

  /** What stands on a place on the ground. Whoever is on their feet comes before the fallen. */
  hitAt(spot: Point2): Hit {
    const [x, y] = [Math.floor(spot.x), Math.floor(spot.y)]
    // The floor that is closest: whoever points without a mouse knows where, but not always how high.
    const floor = this.#floorNear(x, y, spot.height ?? 0)
    const point: Point2 = { x: spot.x, y: spot.y, ...(floor ? { height: floor } : {}) }
    const [width, height] = this.session.scene.size
    const inside = x >= 0 && y >= 0 && x < width && y < height
    const there = this.#read((w) => w.present().filter((id) => space.squaresOf(w, id).some((s) => s.x === x && s.y === y && Math.abs(space.heightOf(space.map(w), space.surface(s)) - floor) < 4)).sort((a, b) => Number(w.isUp(b)) - Number(w.isUp(a))))
    return this.#meant({ point, square: inside ? { x, y } : null, actor: there[0] ?? null, thing: null })!
  }
  middleOf(id: string): Point2 | null {
    const { encounter } = this.session.snapshot.state
    const at = encounter?.positions[id]
    if (!at) return null
    const half = this.#read((w) => space.sideOf(w, id)) / 2
    const height = space.heightOf(encounter.map, space.surface(at))
    return { x: at.x + half, y: at.y + half, ...(height ? { height } : {}) }
  }
  /** Everybody the armed spell or ability can be aimed at, also those nobody would want to: friends for a fire bolt, enemies for healing. The free pointer reaches them all, and reads what is in the way where something is. */
  reachable(): string[] {
    const aim = this.aiming()
    // Before a fight those who are no enemies can be struck as well. They are never offered.
    if (this.#beginsWithBlow && this.armed?.kind !== 'attack' && this.actor) return this.#read((w) => w.present().filter((id) => w.isUp(id) && !w.isOwn(this.actor!, id) && this.#inSight(w, id)))
    return aim?.option.kind === 'creatures' ? aim.option.targets.filter((t) => !POINTLESS.test(t.problem ?? '')).map((t) => t.target) : this.targets()
  }
  /** A blow is aimed, and nobody fights yet. Then it is no hurdle to be far away: the fight begins first. */
  get #beginsWithBlow(): boolean {
    const { armed } = this
    if (!armed || !this.session.snapshot.state.encounter?.calm) return false
    return AT_ENEMIES.includes(armed.kind) || (armed.kind === 'action' && this.session.content.action(armed.action).target.range === 'weapon')
  }
  /** No wall between them. Nobody learns of an enemy behind a door by aiming. */
  #inSight(w: World, id: string): boolean { return sees(w, this.actor!, id) && space.hasLine(space.map(w), space.squaresOf(w, this.actor!), space.squaresOf(w, id)) }
  /** Why the armed blow is nothing for them, wherever one stands. Null: it may work, if not from here. */
  refusal(id: string): string | null {
    const intent = this.intent(this.#on(id))
    return intent && 'problem' in intent && !FROM_HERE.test(intent.problem) ? intent.problem : null
  }
  /** Whether the armed blow goes to them with a few steps first. */
  #walksTo(id: string): boolean {
    const intent = this.intent(this.#on(id))
    return this.#walkOf(intent) !== null || (this.armed?.kind === 'bull-rush' && intent !== null && 'command' in intent && intent.command.type === 'charge')
  }
  /** Whom the armed thing can be aimed at, otherwise the enemies on their feet. The nearest come first. */
  targets(): string[] {
    const { options, actor, armed } = this
    if (!options || !actor) return []
    const aim = this.aiming()
    const list = aim?.option.kind === 'creatures' ? aim.option.targets : armed?.kind === 'charge' || armed?.kind === 'trip' || armed?.kind === 'disarm' || armed?.kind === 'bull-rush' ? options[armed.kind] : null
    if (armed?.kind === 'delay') return delayTargets(this.session.snapshot.state)
    // The next attack goes to somebody it reaches, if there is anybody.
    const rest = armed?.kind === 'full-attack' && this.attacksLeft?.reach ? options.fullAttack.targets : null
    // Those too far away are shown when nobody else is there: then one reads why it can't be done.
    const isMeant = (id: string) => (aim ? this.#means(aim.id, id) : !this.#isFriend(id))
    const near = list?.filter((t) => (t.problem === null || this.#walksTo(t.target) || (this.#beginsWithBlow && FROM_HERE.test(t.problem) && this.#read((w) => this.#inSight(w, t.target)))) && isMeant(t.target))
    const ids = list ? (near!.length > 0 || this.#beginsWithBlow ? near! : list.filter((t) => !POINTLESS.test(t.problem ?? ''))).map((t) => t.target) : rest ?? this.#read((w) => aim ? w.present().filter((id) => !w.creature(id).dead) : w.present().filter((id) => w.isUp(id) && !w.isAlly(actor, id) && (!this.#beginsWithBlow || this.#inSight(w, id))))
    const from = this.middleOf(actor)!
    const far = (id: string) => { const at = this.middleOf(id); return at ? Math.hypot(at.x - from.x, at.y - from.y) : Infinity }
    // Enemies are offered what harms them, friends what helps them: healing goes to the undead among the enemies too.
    const all = ids.filter(isMeant)
    // The pointer goes to those who lie there only if nobody stands. Friends who lie there need help the most.
    const up = all.filter((id) => (aim && this.#isFriend(id)) || this.#read((w) => w.isUp(id)))
    return (up.length > 0 ? up : all).sort((a, b) => far(a) - far(b) || a.localeCompare(b))
  }
  /** In the fight, on their feet and against whoever has the turn. While nobody has an order to give, against the one who gave the last, otherwise against the heroes. */
  #isEnemy(id: string): boolean {
    return this.#read((w) => {
      const there = w.present()
      const last = this.actor ?? this.#actor
      const own = last !== null && there.includes(last) ? last : there.find((it) => w.creature(it).side === HEROES && w.controlOf(it) === null)
      return own !== undefined && there.includes(id) && w.isUp(id) && !w.isAlly(own, id)
    })
  }
  #isFriend(id: string): boolean { return id === this.actor || this.#read((w) => w.isAlly(this.actor!, id)) }
  /** A spell or ability as whoever acts does it, with the energy of their blood. */
  #asDone(action: string): Action { return this.#read((w) => actionBy(w, this.actor!, action)) }
  #outcome(action: string, id: string): Outcome { return this.#read((w) => outcomeFor(w, this.actor!, this.session.content.action(action), id)) }
  /** Whether anybody would want to do this to them. */
  #means(action: string, id: string): boolean { return this.#outcome(action, id).does === (this.#isFriend(id) ? 'helps' : 'harms') }
  /** Whom somebody means who only says the next one: from left to right as `x` sees them. */
  targetsAcross(x: (at: Point2) => number): string[] {
    const across = new Map(this.targets().map((id) => { const at = this.middleOf(id); return [id, at ? x(at) : 0] }))
    return [...across.keys()].sort((a, b) => across.get(a)! - across.get(b)!)
  }
  /** Why it does nothing to them, wherever they stand. */
  #unmoved(aim: Pick<Aiming, 'id' | 'casterLevel'>, id: string): string | null { return this.#read((w) => unmoved(w, { actor: this.actor!, action: this.session.content.action(aim.id), casterLevel: aim.casterLevel }, id)) }
  /** Whom an area at this place would catch as one wants it, and whom to one's own harm. Those it spares or does nothing to are in neither. */
  #caught(id: string, casterLevel: number, at: Point): { wanted: string[]; others: string[] } {
    const { actor } = this
    if (!actor) return { wanted: [], others: [] }
    const action = this.session.content.action(id)
    // Whom nobody sees is not given away.
    const all = this.#read((w) => caughtBy(w, { actor, action, casterLevel }, { at }, areaPreview(w, actor, id, casterLevel, at)).filter((it) => this.#isFriend(it) || sees(w, actor, it)))
      .filter((it) => this.#unmoved({ id, casterLevel }, it) === null)
    return { wanted: all.filter((it) => this.#means(id, it)), others: all.filter((it) => !this.#means(id, it) && this.#outcome(id, it).does !== 'nothing') }
  }
  /** Where aiming begins: at whoever one had in mind, for healing at whoever needs it most, and for an area where it catches the most enemies and the fewest friends. */
  aimsFirst(): Point2 | null {
    const aim = this.aiming()
    const targets = this.targets()
    if (aim?.option.kind === 'place') return this.#bestPlace(aim) ?? (targets[0] ? this.middleOf(targets[0]) : null)
    // Healing begins at whoever needs it, and at an enemy it burns only when nobody does.
    const share = (id: string) => (this.#isFriend(id) ? this.#read((w) => w.hp(id) / Math.max(1, w.stat(id, 'hp').total)) : 0.99)
    const { eyed } = this
    const first = eyed && targets.includes(eyed) ? eyed : aim && this.session.content.action(aim.id).heal !== undefined ? [...targets].sort((a, b) => share(a) - share(b))[0] : targets[0]
    return first ? this.middleOf(first) : null
  }
  #bestPlace({ id, casterLevel, option }: { id: string; casterLevel: number; option: AimedOption | SpellOption }): Point2 | null {
    const { actor, eyed } = this
    if (!actor) return null
    const map = this.session.snapshot.state.encounter!.map
    const corner = this.aimsAtCorner()
    const people = this.targets().flatMap((it) => { const at = this.middleOf(it); return at ? [at] : [] })
    const own = this.middleOf(actor)!
    // On somebody, or between two of them.
    const spots = people.flatMap((a, i) => people.slice(i).map((b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, height: a.height ?? 0 })))
    const places = new Map(spots.map((spot) => {
      const [x, y] = corner ? [Math.round(spot.x), Math.round(spot.y)] : [Math.floor(spot.x), Math.floor(spot.y)]
      return [`${x},${y}`, { x, y, layer: this.#layerAt({ point: spot, square: null, actor: null, thing: null }, { x, y }) }]
    }))
    let best: { worth: number; far: number; at: Point } | null = null
    const near = (at: Point) => option.range <= 0 || Math.hypot(at.x - own.x, at.y - own.y) * 5 <= option.range
    // What nobody reaches from here may still be near enough after a walk.
    const all = [...places.values()]
    const within = all.filter(near)
    const aim = this.aiming()
    for (const at of within.length > 0 || !aim ? within : all.filter((it) => 'command' in this.#aimArea(aim, it, null, this.options!))) {
      const far = Math.hypot(at.x - own.x, at.y - own.y)
      const { wanted, others } = this.#caught(id, casterLevel, at)
      const worth = (eyed && wanted.includes(eyed) ? 2.5 : 0) + wanted.length - 2 * others.length
      if (!best || worth > best.worth || (worth === best.worth && far < best.far)) best = { worth, far, at }
    }
    if (!best) return null
    const half = corner ? 0 : 0.5
    return { x: best.at.x + half, y: best.at.y + half, height: space.heightOf(map, best.at) }
  }
  /** Bursts begin at a corner between squares. */
  aimsAtCorner(): boolean {
    const aim = this.aiming()
    return aim?.option.kind === 'place' && this.session.content.action(aim.id).target.kind === 'burst'
  }

  /** The lever, door or barrel one points at. A thing on a square where one can stand has to be pointed at itself. */
  thingAt(hit: Hit | null): Options['things'][number] | null {
    const things = this.options?.things ?? []
    if (!hit || things.length === 0) return null
    const { objects } = this.session.scene
    const key = hit.thing?.kind === 'object' ? objects[hit.thing.index]?.key : undefined
    const direct = things.find((t) => t.thing === key)
    if (direct || !hit.square) return direct ?? null
    const { fixtures, map } = this.session.snapshot.state.encounter!
    const square = `${hit.square.x},${hit.square.y}`
    return map.obstacles.includes(square) || map.walls.includes(square) ? (things.find((t) => fixtures[t.thing]?.squares.includes(square)) ?? null) : null
  }
  /** Uses a thing, or strikes it if an attack is ready or nothing else can be done with it. Whoever stands too far away goes there first. */
  #handle(it: Options['things'][number], options: Options, armed: Armed | null): Intent | null {
    const { actor } = options
    const { use, breaks } = this.session.snapshot.state.encounter!.fixtures[it.thing]!
    const strikes = armed?.kind === 'attack' || !use
    if (armed && armed.kind !== 'attack') return null
    if (strikes && !breaks) return { problem: 'cannot be broken' }
    const weapon = armed?.kind === 'attack' ? armed.weapon : this.#read((w) => mainWeapon(w, actor))
    const thrown = armed?.kind === 'attack' && armed.thrown
    const command: AnyCommand = strikes ? { type: 'smash', actor, thing: it.thing, weapon, thrown } : { type: 'operate', actor, thing: it.thing }
    const missing = (problem: string | null) => (it.aims && (problem === 'needs a place' || problem === 'needs a target') ? null : problem)
    const problem = strikes ? (options.turn.standard < 1 ? (it.smash ?? 'no standard action left') : this.#read((w) => smashProblem(w, actor, it.thing, weapon, thrown))) : it.operate
    if (problem === null) return !strikes && it.aims ? { arm: { kind: 'thing', thing: it.thing } } : { command }
    if (!strikes && it.aims) return { problem }
    if (problem !== 'too far away' && problem !== 'out of reach') return { problem }
    const cost = strikes ? 'standard' : use!.cost
    const walk = this.#waysBefore(options, cost).map((move) => ({ move, risk: this.risks(move.path).length })).sort((a, b) => Number(a.move.harmful) - Number(b.move.harmful) || a.risk - b.risk || a.move.cost - b.move.cost)
      .find(({ move }) => look(this.#standingAt(move.at), this.session.content, (w) => (strikes ? smashProblem(w, actor, it.thing, weapon, thrown) : missing(operateProblem(w, { actor, thing: it.thing })))) === null)?.move
    return walk ? { command: { type: 'move', actor, path: walk.path }, then: command } : { problem }
  }
  /** Where a thing that has to be aimed goes off. */
  #aimThing(thing: string, hit: Hit, actor: string): Intent | null {
    const aim = [...(hit.actor ? [{ targets: [hit.actor] }] : []), ...(hit.square ? [{ at: { ...hit.square, layer: this.#layerAt(hit, hit.square) } }] : [])]
    let because: string | null = null
    for (const one of aim) {
      because = this.#read((w) => operateProblem(w, { actor, thing, ...one }))
      if (because === null) return { command: { type: 'operate', actor, thing, ...one } }
    }
    return because === null ? null : { problem: because }
  }
  /** Everything that takes rounds and is not done yet. */
  get work(): Work[] {
    const { shown } = this.session.snapshot
    if (this.#work?.of !== shown) this.#work = { of: shown, all: shown.encounter && shown.encounter.winner === null ? look(shown, this.session.content, pendingWork) : [] }
    return this.#work.all
  }
  #work: { of: GameState; all: Work[] } | null = null
  /** What a click there would do. */
  intent(hit: Hit | null): Intent | null {
    const intent = this.#intent(hit)
    return intent && 'command' in intent ? this.#withPerils(intent) : intent
  }
  #withPerils(intent: Ordered): Ordered {
    const actor = this.actor!
    const { command } = intent
    const path = command.type === 'charge' ? this.#read((w) => chargePath(w, actor, String(command.target))) : 'path' in command ? (command.path as Point[]) : undefined
    const asks = Array.isArray(path) ? this.#read((w) => perilsOn(w, actor, path)) : []
    return asks.length > 0 ? { ...intent, asks } : intent
  }
  /** Is this what the next press says yes to? */
  isAsked(intent: Intent | null): boolean { return intent !== null && 'command' in intent && this.#asked?.order === JSON.stringify([intent.command, intent.then]) }
  /** Why a press alone is not enough. `danger`: something bad may come of the walk. `walk`: nothing can happen, but the player wants to be asked. */
  #doubt(intent: Intent | null): 'danger' | 'walk' | null {
    if (this.confirms === 'off' || !intent || !('command' in intent)) return null
    if (this.#dangers(intent).length > 0) return 'danger'
    return intent.then && this.armed && this.confirms === 'always' && !this.session.score?.open ? 'walk' : null
  }
  /** What may come of a walk, in words: strikes on the way, standing between two enemies, a blow that is about to fall there, and ground that hurts. Only what the party knows of. Empty: nothing, or nobody walks. */
  #dangers(intent: Ordered): Danger[] {
    const end = this.#endOf(intent)
    if (!end) return []
    const perils = intent.asks ? this.#perilLines(intent.asks).map((text): Danger => ({ kind: 'ground', text })) : []
    // Written down is not done: it can be taken back before anybody walks.
    if (this.session.score?.open) return perils
    const { command, then } = intent
    const target = targetOf(then ?? command)
    // Whoever it is meant for may strike because of the deed itself, as at a trip. That has nothing to do with the walk.
    const strikes = [...this.#foreseen([command]).filter((it) => it.reason === 'moving' || it.who !== target), ...(then ? this.#foreseen([command, then]).filter((it) => it.who !== target) : [])]
    const opening = this.openingWords([...new Set(strikes.map((it) => it.who))])
    const { flankedBy } = this.together(end)
    return [
      ...(opening ? [{ kind: 'strikes' as const, text: opening }] : []),
      ...(flankedBy.length > 0 ? [{ kind: 'flanked' as const, text: `Flanked there by ${this.#crowd(flankedBy)}` }] : []),
      ...this.#blowsAt(end).map((name) => ({ kind: 'blow' as const, text: `${name} will strike there` })),
      ...perils,
    ]
  }
  /** The blows, spells and things that everybody sees coming and that will reach whoever acts at this place. */
  #blowsAt(at: Point): string[] {
    const { content } = this.session
    const under = new Set(this.#read((w) => space.squaresAt(space.map(w), at, space.sideOf(w, this.actor!))).map(space.keyOf))
    return [...new Set(this.work.flatMap(({ who, action, squares }) => (action && who !== this.actor && isHarmful(content.action(action)) && squares.some((it) => under.has(it)) ? [content.action(action).name] : [])))]
  }
  /** Shows what a press there would ask, without doing anything. For fingers: the first tap shows, the second one is the yes. */
  ask(pointed: Hit | null): void {
    const intent = this.intent(this.#meant(pointed))
    if (intent && 'command' in intent && !this.isAsked(intent) && this.#doubt(intent)) this.#askFor(intent, 'place')
  }
  #askFor(intent: Ordered, by: Asks['by']): void {
    this.#asked = { intent, order: JSON.stringify([intent.command, intent.then]), at: performance.now(), by }
    this.#changed()
  }
  /** Asks for the second press if it takes one. True: go. */
  #agreed(intent: Ordered, by: Asks['by'], minds: ('danger' | 'walk')[] = ['danger', 'walk']): boolean {
    const doubt = this.#doubt(intent)
    if (doubt && minds.includes(doubt)) {
      if (!this.isAsked(intent)) return this.#askFor(intent, by), false
      // The second half of a double click has read nothing yet. Where nothing can happen it is a yes.
      if (doubt === 'danger' && performance.now() - this.#asked!.at < 400) return false
    }
    this.#asked = null
    return true
  }
  /** What the second press says yes to. Null: nothing waits for one. */
  get waitsForYes(): Asks | null {
    const { options } = this
    if (!this.#asked || !options) return null
    const { intent, by } = this.#asked
    const dangers = this.#dangers(intent)
    return { danger: dangers.length > 0, why: (dangers.length > 0 ? dangers.map((it) => it.text) : this.#wayLines(options, intent.command).slice(0, 1)).join('. '), deed: intent.then ? 'to do it' : intent.command.type === 'charge' ? 'to charge' : 'to move', by }
  }
  #perilLines(perils: Peril[]): string[] {
    const { title, lines } = perilWords(perils, (id) => this.session.snapshot.state.creatures[id]!.name)
    return [`Leads through ${title}`, ...lines]
  }
  #intent(pointed: Hit | null): Intent | null {
    const { options, actor, armed } = this
    const hit = this.#meant(pointed)
    if (!options || !actor || !hit) return null
    const aim = this.aiming()
    if (aim) {
      if (aim.option.kind === 'self') return { command: this.#commandFor(null, null)! }
      if (aim.option.kind === 'place') {
        const at = this.#aimAt(hit)
        return at && this.#aimArea(aim, at, hit.actor, options)
      }
      if (!hit.actor) return null
      const problem = aim.option.targets.find((t) => t.target === hit.actor)?.problem
      const byWeapon = this.session.content.action(aim.id).target.range === 'weapon'
      if (problem === undefined) return { problem: 'cannot be a target' }
      if (problem !== null && !(FROM_HERE.test(problem) && aim.option.problem === null)) return { problem }
      const repeats = this.session.content.action(aim.id).shots !== undefined
      if (!repeats && this.chosen.includes(hit.actor)) return { problem: 'already chosen' }
      const all = [...this.chosen, hit.actor]
      const way = this.#wayFor(aim, all)
      if (problem !== null && !way) return { problem: byWeapon && problem === 'out of reach' ? outOfReach(options) : tooFar(options, problem) }
      if (all.length < aim.option.count) return { choose: hit.actor, ...(way ? { way } : {}) }
      const command = this.#commandFor(all, null)!
      return way ? { command: way, then: command } : { command }
    }
    if (armed?.kind === 'delay') {
      if (!hit.actor) return null
      return this.targets().includes(hit.actor) ? { command: { type: 'delay', actor, after: hit.actor } } : { problem: 'does not act later this round' }
    }
    if (armed?.kind === 'thing') return this.#aimThing(armed.thing, hit, actor)
    const trap = armed === null && !hit.actor ? this.#trapAt(hit) : null
    if (trap && this.#whyNoDisarm(trap) === null) return { command: { type: 'disarm-trap', actor, trap: trap.id } }
    const thing = hit.actor && hit.actor !== actor ? null : this.thingAt(hit)
    if (thing && (armed === null || armed.kind === 'attack')) return this.#handle(thing, options, armed)
    const moving = armed?.kind === 'withdraw' ? 'withdraw' : 'move'
    const enemy = hit.actor && hit.actor !== actor && !this.#read((w) => w.isAlly(actor, hit.actor!) || w.creature(hit.actor!).dead) ? hit.actor : null
    if (enemy && moving === 'move' && armed?.kind !== 'crawl') {
      if (armed || this.#read((w) => w.isUp(enemy))) return this.#attack(enemy, options, armed)
      // Nobody strikes somebody who lies there by accident. It takes an attack that was chosen.
      return this.#moveTo(hit, options, 'move') ?? { problem: 'unconscious' }
    }
    if (armed && armed.kind !== 'crawl' && moving === 'move') return null
    return this.#moveTo(hit, options, moving)
  }
  /** Casts nobody walks for: between fights everybody can walk as they like, and the deed itself is the order there. */
  #stays({ id }: Aiming): boolean { return this.session.snapshot.state.encounter?.calm === true && this.session.content.action(id).target.range !== 'weapon' }
  /** The walk to a place from which it works on all of them. Null: it does from here, or there is no such place. */
  #wayFor(aim: Aiming, all: readonly string[]): Walk | null {
    const { options, actor } = this
    const { option } = aim
    if (!options || !actor || option.problem !== null || this.#stays(aim)) return null
    const action = this.session.content.action(aim.id)
    const p = { actor, action, casterLevel: aim.casterLevel }
    const works = (w: World) => all.every((id) => targetProblem(w, p, id) === null)
    const goal: Goal = { key: `${aim.id} ${aim.casterLevel} ${[...new Set(all)].sort().join()}`, cost: option.cost, works, open: this.#lowersGuard(aim), reach: { of: all, feet: option.range } }
    if (!all.every((id) => option.targets.find((t) => t.target === id)?.problem === null)) return this.#goTo({ ...goal, ...(all.length === 1 ? { whole: ({ at }: MoveOption) => this.#lacks(aim, all[0]!, at) === null } : {}) }, options)
    return action.attack === 'ranged-touch' ? this.#goNearer(goal, all, tagsOf(action), options) : null
  }
  /** A spell for which somebody beside them could strike first. */
  #lowersGuard({ id }: Aiming): boolean { return this.session.content.action(id).spell !== undefined && !this.defensive }
  /** An area at a place. What goes off in front of them goes there first if the enemy one points at is not in it from here. */
  #aimArea(aim: Aiming, at: Point, pointed: string | null, options: Options): Intent {
    const { actor } = options
    const command = this.#commandFor(null, at)!
    if (aim.option.problem !== null || this.#stays(aim)) return { command }
    const action = this.session.content.action(aim.id)
    const p = { actor, action, casterLevel: aim.casterLevel }
    const goal = { key: `${aim.id} ${aim.casterLevel} at ${space.keyOf(at)} ${pointed}`, cost: aim.option.cost, open: this.#lowersGuard(aim) }
    if (action.target.kind !== 'cone' && action.target.kind !== 'line') {
      const problem = this.#read((w) => aimProblem(w, p, { at }))
      if (problem === null || !FROM_HERE.test(problem)) return { command }
      const way = this.#goTo({ ...goal, works: (w) => aimProblem(w, p, { at }) === null }, options)
      return way ? { command: way, then: command } : { problem: tooFar(options, problem) }
    }
    if (!pointed || this.#isFriend(pointed) || !this.#means(aim.id, pointed) || this.#unmoved(aim, pointed) !== null) return { command }
    const reaches = (w: World) => {
      const from = w.state.encounter!.positions[actor]!
      const [own, theirs] = [space.squaresOf(w, actor), space.squaresOf(w, pointed)]
      if (space.distanceOf(space.map(w), own, theirs) > actionValue(w, p, action.target.size) || space.keyOf(from) === space.keyOf(at)) return false
      const area = new Set(areaPreview(w, actor, aim.id, aim.casterLevel, at).map(space.keyOf))
      return theirs.some((square) => area.has(space.keyOf(square)))
    }
    if (this.#read(reaches)) return { command }
    const way = this.#goTo({ ...goal, works: reaches, whole: ({ at: from }) => this.#from(from, () => this.#caught(aim.id, aim.casterLevel, at)).others.length === 0 }, options)
    return way ? { command: way, then: command } : { command }
  }
  /** The armed trap one points at, on the ground or on a thing, if the party knows of it. */
  #trapAt(hit: Hit): Zone | null {
    const { state } = this.session.snapshot
    const known = knownTraps(state, HEROES)
    if (known.length === 0) return null
    const thing = this.thingAt(hit)?.thing
    const square = hit.square && space.keyOf({ ...hit.square, layer: this.#layerAt(hit, hit.square) })
    return known.find((zone) => (thing !== undefined && zone.trap!.guards === thing) || (square !== null && zone.squares.includes(square))) ?? null
  }
  #whyNoDisarm({ id }: Zone): string | null {
    const { state } = this.session.snapshot
    return whyNot(state, { type: 'disarm-trap', actor: this.actor!, trap: id }, this.session.content)
  }
  /** What can be done about a trap, and by the one whose turn it is. */
  #trapWords(zone: Zone): string[] {
    const { actor } = this
    if (!actor) return []
    const odds = this.#read((w) => disarmOdds(w, actor, zone.id))
    const chances = odds ? [`Disarm: ${odds.chance}%`, ...(odds.risk > 0 ? [`Goes off instead: ${odds.risk}%`] : [])] : []
    const why = odds ? this.#whyNoDisarm(zone) : this.#read((w) => disarmProblem(w, actor, zone.id, { near: true }))
    return [...chances, ...(why ? [`Now not: ${why}`] : [])]
  }
  #moveTo(hit: Hit, options: Options, type: 'move' | 'withdraw'): Intent | null {
    if (!hit.square) return null
    const { x, y } = hit.square
    const layer = this.#layerAt(hit, hit.square)
    const move = options.moves.find((m) => m.at.x === x && m.at.y === y && m.at.layer === layer)
    return move ? { command: { type, actor: options.actor, path: move.path } } : null
  }
  #attack(target: string, options: Options, armed: Armed | null): Intent | null {
    const { actor } = options
    const from = (list: { target: string; problem: string | null }[], type: 'charge' | 'trip' | 'disarm' | 'bull-rush') => {
      const known = list.find((t) => t.target === target)?.problem
      const problem = known && type === 'charge' && options.hurdles.charge === null ? this.#trouble(target).why : known
      const command = { type, actor, target } as AnyCommand
      if (problem === null) return { command }
      const walk = type !== 'charge' && problem && FROM_HERE.test(problem) ? this.#goAndStrike(target, this.#read((w) => mainWeapon(w, actor)), false, command, options) : null
      // Too far to walk there and push: then with a run, if there is one.
      if (!walk && type === 'bull-rush' && problem && FROM_HERE.test(problem)) {
        const run = { type: 'charge', actor, target, push: true } as const
        if (this.#read((w) => whyNot(w.state, run, this.session.content)) === null) return { command: run }
      }
      return walk ?? { problem: type !== 'charge' && problem === 'out of reach' ? outOfReach(options) : problem ?? 'cannot be a target' }
    }
    if (armed?.kind === 'charge' || armed?.kind === 'trip' || armed?.kind === 'disarm' || armed?.kind === 'bull-rush') return from(options[armed.kind], armed.kind)
    const fully = this.#fully(armed, options)
    if (armed?.kind === 'full-attack' || fully || (options.fullAttack.running && options.fullAttack.problem === null && armed === null)) {
      if (options.fullAttack.problem) return { problem: options.fullAttack.problem }
      const style = armed?.kind === 'full-attack' ? armed.style : []
      const command = (index: number) => ({ type: 'full-attack', actor, target, style, index }) as const
      const here = this.#slotAgainst(target, options, style)
      // There is time for a step, and for no walk.
      const goal: Goal = { key: `full ${style.join()} ${target}`, cost: 'full-round', works: (w) => this.#slotIn(w, target, options, style) !== null }
      const shot = here && this.#read((w) => profile(w, actor, here.slot.weapon))
      const way = !here ? this.#goTo(goal, options) : shot!.ranged ? this.#goNearer(goal, [target], shot!.tags, options) : null
      const end = way ? way.path.at(-1)! : null
      const there = end ? look(this.#standingAt(end), this.session.content, (w) => this.#slotIn(w, target, options, style)) : here
      if (there) return way ? { command: way, then: command(there.index) } : { command: command(there.index) }
      // Whoever only has it switched on walks up to them for a single one.
      if (!fully || options.fullAttack.running) return { problem: 'out of reach' }
    }
    const choice = armed?.kind === 'attack' ? options.attacks.find((a) => a.weapon === armed.weapon && a.thrown === armed.thrown) : options.attacks.find((a) => !a.thrown)
    if (!choice) return null
    const problem = choice.problem ?? choice.targets.find((t) => t.target === target)?.problem ?? (choice.targets.some((t) => t.target === target) ? null : 'cannot be seen')
    const command = { type: 'attack', actor, target, weapon: choice.weapon, thrown: choice.thrown } as const
    if (!problem) {
      const way = choice.ranged ? this.#goNearer(this.#shotAt(target, choice.weapon, choice.thrown), [target], this.#read((w) => profile(w, actor, choice.weapon, { thrown: choice.thrown }).tags), options) : null
      return way ? { command: way, then: command } : { command }
    }
    const walk = choice.problem === null ? this.#goAndStrike(target, choice.weapon, choice.thrown, command, options) : null
    if (walk) return walk
    const charge = options.charge.find((t) => t.target === target)
    return { problem: charge && charge.problem === null ? `${problem}, but a charge would do it` : problem === 'out of reach' ? outOfReach(options) : problem }
  }
  /** Whether a plain attack begins a full one or goes on with it, because whoever strikes has it switched on, such as Rapid Shot or both weapons. */
  #fully(armed: Armed | null, { actor, fullAttack }: Options): boolean {
    if (fullAttack.problem !== null || (fullAttack.slots.length < 2 && !fullAttack.running) || (armed !== null && (armed.kind !== 'attack' || armed.thrown))) return false
    return this.#read((w) => (armed === null || armed.weapon === mainWeapon(w, actor)) && attacksFully(w, actor))
  }
  /** Where one could go first and still do it. A 5-foot step takes no time, so that is possible whenever a step is. */
  #waysBefore(options: Options, cost: Cost): Options['moves'] {
    const leaves = leavesFor(options.turn, cost)
    return [...options.moves, ...options.shortcuts].filter((m) => m.actions === 0 || (leaves && m.actions === 1))
  }
  #shotAt(target: string, weapon: string, thrown: boolean): Goal {
    const { actor } = this
    return { key: `${weapon} ${thrown} ${target}`, cost: 'standard', works: (w) => canReach(w, actor!, target, weapon, thrown) === null, open: thrown || this.#read((w) => profile(w, actor!, weapon).ranged) }
  }
  /** Up to them and then the blow, or near enough for the shot, if both fit into the turn. */
  #goAndStrike(target: string, weapon: string, thrown: boolean, then: AnyCommand, options: Options): Intent | null {
    // With Cleave switched on, rather to where the blow goes on, unless the way there is more dangerous.
    const more = this.#read((w) => w.actives(options.actor).some(({ feature }) => feature.attacksAs !== undefined))
    const whole = ({ at, path }: MoveOption) => this.risks(path).length === 0 && look(this.#standingAt(at), this.session.content, (w) => insteadOfAttack(w, options.actor, target, weapon, thrown)) !== null
    const way = this.#goTo({ ...this.#shotAt(target, weapon, thrown), ...(more ? { whole } : {}) }, options)
    return way ? { command: way, then } : null
  }
  /** Nearer to all of them than they have to be, because whoever shoots wants it so. */
  #goNearer(goal: Goal, all: readonly string[], tags: readonly string[], options: Options): Walk | null {
    const { actor } = options
    const feet = this.#read((w) => Number(w.rule(actor, 'comes-within', { tags: [...tags, 'ranged'] })))
    const near = (w: World) => all.every((id) => w.distance(actor, id) <= feet)
    return feet <= 0 || this.#read(near) ? null : this.#goTo({ ...goal, key: `${goal.key} within ${feet}`, works: (w) => near(w) && goal.works(w), wish: true }, options)
  }
  #goTo(goal: Goal, options: Options): Walk | null {
    const walk = this.#walkTo(goal, options)
    return walk ? { type: 'move', actor: options.actor, path: walk.path } : null
  }
  /** Where one could go first, the best ways before the others. Through something bad only if there is no other way, and then the player is asked. `open`: beside an enemy is a risk as well. */
  #waysInOrder(options: Options, cost: Cost, open: boolean): { move: MoveOption; risk: number }[] {
    const known = this.#known()
    const id = `${cost} ${open}`
    let ways = known.ways.get(id)
    if (!ways) {
      const beside = new Set(open ? this.#read((w) => options.moves.concat(options.shortcuts).filter(({ at }) => space.squaresAt(space.map(w), at, space.sideOf(w, options.actor)).some((square) => known.threatened.has(space.keyOf(square)))).map(({ at }) => space.keyOf(at))) : [])
      ways = this.#waysBefore(options, cost).map((move) => ({ move, risk: this.risks(move.path).length + Number(beside.has(space.keyOf(move.at))) }))
        .sort((a, b) => Number(a.move.harmful) - Number(b.move.harmful) || a.risk - b.risk || a.move.cost - b.move.cost)
      known.ways.set(id, ways)
    }
    return ways
  }
  /** The best square one move away from which it works: one where it does all it is made for, then few risks, then few steps. */
  #walkTo({ key, cost, works, whole, open = false, wish = false, reach }: Goal, options: Options): MoveOption | null {
    const known = this.#known()
    const id = `${key} ${cost} ${open}`
    const old = known.walks.get(id)
    if (old !== undefined) return old
    const all = this.#waysInOrder(options, cost, open).filter((way) => !wish || (way.risk === 0 && !way.move.harmful)).map(({ move }) => move)
    // A reach of 10 feet goes one square farther across a corner than feet are counted.
    const ways = !reach ? all : this.#read((w) => {
      const [map, side, goals] = [space.map(w), space.sideOf(w, options.actor), reach.of.map((it) => space.squaresOf(w, it))]
      return all.filter(({ at }) => { const from = space.squaresAt(map, at, side); return goals.every((to) => space.distanceOf(map, from, to) <= reach.feet + 5) })
    })
    const there = (move: MoveOption) => look(this.#standingAt(move.at), this.session.content, works)
    // Never through something bad, only to do more.
    const full = whole && ways.find((move) => !move.harmful && there(move) && whole(move))
    const best = full ?? ways.find(there) ?? null
    known.walks.set(id, best)
    return best
  }
  #standingAt(at: Point): GameState {
    const { state } = this.session.snapshot
    return { ...state, encounter: { ...state.encounter!, positions: { ...state.encounter!.positions, [this.actor!]: at } } }
  }
  /** The next attack of a full attack that can reach this target. */
  #slotAgainst(target: string, options: Options, style: string[]): { index: number; slot: AttackSlot } | null {
    return this.#read((w) => this.#slotIn(w, target, options, style))
  }
  #slotIn(w: World, target: string, options: Options, style: string[]): { index: number; slot: AttackSlot } | null {
    const slots = options.fullAttack.running ? options.fullAttack.slots : slotsOf(w, options.actor, style)
    const index = slots.findIndex((slot) => reaches(w, options.actor, target, slot.weapon))
    return index < 0 ? null : { index, slot: slots[index]! }
  }
  /** The order a click there would give, with everybody chosen so far. */
  commandAt(hit: Hit | null): AnyCommand | null {
    const intent = this.intent(hit)
    if (!intent) return null
    return 'command' in intent ? intent.command : 'choose' in intent ? this.#commandFor([...this.chosen, intent.choose], null) : null
  }
  click(pointed: Hit | null): void { this.#press(pointed) }
  /** `sure`: nothing is asked any more. */
  #press(pointed: Hit | null, sure = false): void {
    const hit = this.#meant(pointed)
    const intent = this.intent(hit)
    if (!intent) return
    if ('choose' in intent) {
      this.chosen = [...this.chosen, intent.choose]
      return this.#changed()
    }
    if ('problem' in intent) return
    if ('arm' in intent) return this.arm(intent.arm)
    this.#carryOut(intent, hit, sure)
  }
  #carryOut(intent: Ordered, hit: Hit | null = this.hit, sure = false): void {
    if (sure) this.#asked = null
    else if (!this.#agreed(intent, 'place')) return
    this.#done()
    if (hit?.actor && this.#read((w) => !w.isAlly(this.actor!, hit.actor!))) this.#eyed = hit.actor
    const keep: Armed | null = (intent.then ?? intent.command).type !== 'full-attack' ? null : this.armed?.kind === 'attack' ? { kind: 'full-attack', style: [] } : this.armed
    this.chosen = []
    this.armed = keep
    this.#next = intent.then ? { actor: this.actor!, command: intent.then } : null
    void this.session.order(intent.command)
  }

  // ---- what friends make possible ----

  #team: { state: GameState; actor: string; weapon: string | undefined; company: Company; full: Map<string, Together>; gains: Map<string, PlaceGains | null>; waits: boolean } | null = null
  #company() {
    const { state } = this.session.snapshot
    const { armed } = this
    const actor = this.actor!
    const weapon = armed?.kind === 'attack' && !armed.thrown ? armed.weapon : undefined
    if (this.#team?.state !== state || this.#team.actor !== actor || this.#team.weapon !== weapon) this.#team = { state, actor, weapon, company: new Company(state, this.session.content, actor, weapon), full: new Map(), gains: new Map(), waits: false }
    return this.#team
  }
  /** What it means to stand at a place, or where they are. */
  together(at?: Point): Together {
    const { company, full } = this.#company()
    const key = at ? space.keyOf(at) : ''
    if (!full.has(key)) full.set(key, company.at(at))
    return full.get(key)!
  }
  /** What the places are good for, as far as it is known. The rest is found out a little at a time, so that no picture has to wait. */
  #helpAt(places: Point[]): NonNullable<Overlays['helps']> {
    const team = this.#company()
    const { gains, company } = team
    const until = performance.now() + SLICE
    const open = places.filter((p) => !gains.has(space.keyOf(p)))
    let left = open.length
    for (const at of open) {
      if (performance.now() > until) break
      gains.set(space.keyOf(at), company.gainsAt(at))
      left--
    }
    if (left > 0 && !team.waits) {
      team.waits = true
      setTimeout(() => { team.waits = false; if (this.#team === team && this.actor === team.actor) this.#changed() })
    }
    const { encounter } = this.session.snapshot.state
    const half = this.#read((w) => space.sideOf(w, team.actor)) / 2
    // Whether an advantage tells places apart is only known once all of them are.
    const signs = signsOf(places.map((p) => gains.get(space.keyOf(p)) ?? null))
    return places.flatMap((p, i) => { const kind = left > 0 && signs[i] === 'team' ? null : signs[i]; return kind ? [{ kind, at: { x: p.x + half, y: p.y + half, height: space.heightOf(encounter!.map, p) } }] : [] })
  }
  #pairs(together: Together, end: Point | null): NonNullable<Overlays['pairs']> {
    const actor = this.actor!
    const { encounter } = this.session.snapshot.state
    const half = (id: string) => this.#read((w) => space.sideOf(w, id)) / 2
    const place = (id: string): Point2 => { const at = id === actor && end ? end : encounter!.positions[id]!; return { x: at.x + half(id), y: at.y + half(id), height: space.heightOf(encounter!.map, at) } }
    return pairsOf(together, actor).map(({ from, to, head }) => ({ from: place(from), to: place(to), head, free: head ? half(to) * 0.75 : 0.32, faint: end === null }))
  }
  /** Whom the lines about the team are about: the enemy between two, or the friend. */
  focusOfTeam(): Point2 | null {
    if (!this.actor) return null
    const end = this.#endOf(this.intent(this.hit))
    return (end && this.#pairs(this.together(end), end)[0]?.to) ?? null
  }
  /** Where a click there would leave them. Null: where they are. */
  #endOf(intent: Intent | null): Point | null {
    const walk = this.#walkOf(intent)
    if (walk) return walk.path.at(-1)!
    if (!intent || !('command' in intent)) return null
    const { command } = intent
    if (command.type === 'charge') { const path = this.#read((w) => chargePath(w, this.actor!, String(command.target))); return typeof path === 'string' ? null : path.at(-1) ?? null }
    return 'path' in command ? (command.path as Point[]).at(-1) ?? null : null
  }
  /** The walk that comes before what one wants to do. Null: none is needed, or the walk is all of it. */
  #walkOf(intent: Intent | null): Walk | null { return !intent ? null : 'choose' in intent ? intent.way ?? null : 'command' in intent && intent.then ? (intent.command as Walk) : null }
  /** Everything a click there leads to, one order after the other. */
  #ordersOf(intent: Intent | null, hit: Hit | null): AnyCommand[] {
    if (!intent) return []
    if ('choose' in intent) return [...(intent.way ? [intent.way] : []), ...[this.commandAt(hit)].filter((it) => it !== null)]
    return 'command' in intent ? [intent.command, ...(intent.then ? [intent.then] : [])] : []
  }
  #teamHint(intent: Intent | null): TeamLine[] {
    const { state } = this.session.snapshot
    if (!intent || !('command' in intent)) return []
    const end = this.#endOf(intent)
    const target = intent.then?.target ?? ('target' in intent.command ? String(intent.command.target) : null)
    const strikes = ['attack', 'full-attack', 'charge'].includes((intent.then ?? intent.command).type)
    if (!end && !strikes) return []
    const now = this.together()
    const there = end ? this.together(end) : now
    // Against one enemy only what counts against them.
    const counts = (boon: Boon) => !target || !strikes || boon.target === target || (boon.target === null && boon.bonuses.some((b) => b.stat === 'attack' || b.stat === 'damage'))
    return teamLines(end ? there : { own: there.own, others: [], flankedBy: [] }, (id) => state.creatures[id]!.name, end ? now : null, counts)
  }

  // ---- what to show ----

  #considered: string | null = null
  /** Somebody whose reaction the player is thinking about. */
  consider(id: string | null): void {
    if (id === this.#considered) return
    this.#considered = id
    this.#changed()
  }
  /** What is drawn: what waits for a yes, otherwise what a click would do. */
  #planned(): Intent | null { return this.#asked?.intent ?? this.intent(this.hit) }
  overlays(): Overlays {
    const shown = this.#overlays()
    const intent = this.options && this.actor ? this.#planned() : null
    const looked = this.armed ? null : this.looksAt()
    const order = looked && this.#orderOf(looked)
    const coming = this.#foreseen(looked ? (order ? [order] : []) : this.#ordersOf(intent, this.hit))
    if (coming.length === 0) return shown
    const notes = { ...shown.notes }
    for (const id of new Set(coming.map((it) => it.who))) notes[id] = { text: [notes[id]?.text, 'Strikes first'].filter(Boolean).join(' · ') }
    return { ...shown, notes, strikes: coming.map(({ who, at, chance }) => ({ from: this.middleOf(who)!, to: this.#middleAt(at), text: `${chance}%` })) }
  }
  /** The middle of whoever acts, if they stood there. */
  #middleAt(at: Point): Point2 {
    const half = this.#read((w) => space.sideOf(w, this.actor!)) / 2
    const height = space.heightOf(this.session.snapshot.state.encounter!.map, space.surface(at))
    return { x: at.x + half, y: at.y + half, ...(height ? { height } : {}) }
  }
  #overlays(): Overlays {
    const { state, shown } = this.session.snapshot
    const { views: ground, zones } = groundsOf(shown, this.session.content, (key) => shown.encounter?.fixtures[key]?.squares ?? [])
    const found = Object.values(shown.secrets).filter((s) => s.found !== null && !shown.zones[s.id]?.trap).map((s) => space.keyOf(s.at))
    const { options, actor, armed, hit, raised } = this
    // Large blows from afar show where they will strike.
    const danger = this.work.flatMap((work) => work.squares)
    const current = shown.encounter && shown.encounter.winner === null ? currentActor(shown.encounter) : null
    // The fight waits for an answer: light on whoever could do something, a mark on all it is about.
    const { question } = this.session.snapshot
    if (question?.offers) {
      const { cause, victims } = question.about as unknown as { cause: string | null; victims: Victim[] }
      return { ground, active: this.#considered ?? question.decider, squares: { zone: zones, found, danger }, marked: [...(cause ? [cause] : []), ...victims.map((v) => v.who)], raised }
    }
    const around = this.#around()
    if (!options || !actor) return { ground, active: current, squares: { zone: zones, found, danger, ...around?.squares }, raised, ...(around ? { notes: around.notes } : {}) }
    const squares: NonNullable<Overlays['squares']> = { zone: zones, found, danger }
    const result: Overlays = { ground, active: actor, squares, marked: [], raised }
    const field = this.#field()
    if (field) {
      const { runs, notes } = field
      Object.assign(result, { notes }, runs && { runs: runs.map(({ target, ...run }) => ({ ...run, faint: hit?.actor !== target })) })
    }
    if (around) {
      Object.assign(squares, around.squares)
      result.notes = around.notes
    }
    const intent = this.#planned()
    // Whoever walks up first does it from there.
    const range = this.#range(this.#walkOf(intent) ? this.#endOf(intent) : null)
    if (range.length > 0) squares.range = range
    if (!armed && this.choosing()) return this.eyed ? { ...result, marked: [this.eyed] } : result
    if (!armed && (field || around?.looked)) {
      if (field?.area) this.#showArea(result, squares, field.area)
      return result
    }
    const aim = this.aiming()
    if (aim) {
      if (aim.option.kind === 'creatures') result.marked = [...this.chosen, ...(hit?.actor && intent && !('problem' in intent) ? [hit.actor] : [])]
      else {
        this.#showArea(result, squares, field?.area)
      }
      const walk = this.#walkOf(intent)
      if (walk) this.#showWay(result, squares, walk)
      return result
    }
    if (armed?.kind === 'delay') return { ...result, marked: this.targets() }
    const walks = armed === null || armed.kind === 'withdraw' || armed.kind === 'crawl'
    if (walks) {
      const acts = (m: MoveOption) => armed?.kind !== 'withdraw' && leavesAction(options, m)
      squares.reach = options.moves.filter(acts).map((m) => space.keyOf(m.at))
      squares.far = options.moves.filter((m) => !acts(m)).map((m) => space.keyOf(m.at))
      squares.through = options.moves.filter((m) => m.harmful).map((m) => space.keyOf(m.at))
    }
    const places = walks ? options.moves.map((m) => m.at) : []
    if (places.length > 0) result.helps = this.#helpAt(places)
    const end = this.#endOf(intent)
    result.pairs = this.#pairs(this.together(end ?? undefined), end)
    if (intent && 'command' in intent) {
      const thing = this.#thingOf(intent.then ?? intent.command)
      if (thing) {
        const area = this.#areaOfThing(thing.key, thing.strikes, 'at' in intent.command ? (intent.command.at as Point) : undefined)
        squares.area = area.map(space.keyOf)
        squares.target = state.encounter!.fixtures[thing.key]!.squares
        if (area.length > 0) result.marked = this.#read((w) => this.inside(w, area))
      }
      const { command } = intent
      if (command.type === 'disarm-trap') squares.area = state.zones[String(command.trap)]?.trap?.area ?? []
      this.#showWay(result, squares, command)
      const target = intent.then?.target ?? ('target' in command ? command.target : undefined)
      if (target) result.marked = [String(target)]
      if (command.type === 'charge') {
        const path = this.#read((w) => chargePath(w, actor, String(target)))
        if (typeof path !== 'string') {
          this.#showWay(result, squares, { type: 'move', actor, path })
        }
      }
    }
    // Why this one can't be charged: the way as it would have to be, and what is wrong on it.
    if (armed?.kind === 'charge' && options.hurdles.charge === null && hit?.actor && intent && 'problem' in intent && options.charge.some((t) => t.target === hit.actor)) {
      const { way, bad } = this.#trouble(hit.actor)
      if (way.length > 0) result.runs = [...(result.runs ?? []), { ...this.#runAlong(way), shut: true, faint: false }]
      squares.blocked = bad.map(space.keyOf)
    }
    return result
  }
  #showArea(result: Overlays, squares: NonNullable<Overlays['squares']>, area: Field['area']): void {
    squares.area = area?.squares ?? []
    result.marked = area?.people ?? []
    // Friends in the fire stand on red.
    if (area?.danger.length) squares.danger = [...(squares.danger ?? []), ...area.danger]
  }
  #trouble(target: string): ReturnType<typeof chargeTrouble> { return this.#read((w) => chargeTrouble(w, this.actor!, target)) }
  #runAlong(way: Point[]): { from: Point2; to: Point2 } {
    const { map, positions } = this.session.snapshot.state.encounter!
    const half = this.#read((w) => space.sideOf(w, this.actor!)) / 2
    const middle = (p: Point): Point2 => ({ x: p.x + half, y: p.y + half, height: space.heightOf(map, p) })
    return { from: middle(positions[this.actor!]!), to: middle(way.at(-1)!) }
  }
  /** What a skill would fall short of against somebody, from here or from where one goes first. */
  #lacks(aim: Aiming, target: string, at?: Point): string | null {
    const p = { actor: this.actor!, action: this.session.content.action(aim.id), casterLevel: aim.casterLevel }
    return look(at ? this.#standingAt(at) : this.#now, this.session.content, (w) => shortfall(w, p, target))
  }
  /** What is armed, or would be after a press on what is looked at in the bar. */
  #inHand(): Armed | null {
    const looked = this.armed ? null : this.looksAt()
    return this.armed ?? (looked && looked.problem === null ? this.#armedFor(looked) : null)
  }
  #reached: { state: GameState; of: Map<string, string[]> } | null = null
  /** How far the skill in hand goes, from here or from where one goes first. Empty without a skill, and if it has no limit here. */
  #range(at: Point | null): string[] {
    const { state } = this.session.snapshot
    const would = this.#inHand()
    if (!would) return []
    const key = JSON.stringify([this.actor, would, at])
    // Asked for every picture, and only another state has other answers. Whoever leafs through the bar comes back to the same skills.
    if (this.#reached?.state !== state) this.#reached = { state, of: new Map() }
    const known = this.#reached.of.get(key)
    if (known) return known
    const squares = look(at ? this.#standingAt(at) : state, this.session.content, (w) => this.#reachOf(w, would)).map(space.keyOf)
    this.#reached.of.set(key, squares)
    return squares
  }
  #reachOf(w: World, would: Armed): Point[] {
    const { actor, options } = this
    if (!actor || !options) return []
    const aim = this.#aimingWith(would)
    if (aim) return rangeSquares(w, { actor, action: this.session.content.action(aim.id), casterLevel: aim.casterLevel })
    switch (would.kind) {
      case 'attack': return weaponSquares(w, actor, would.weapon, would.thrown)
      case 'full-attack': {
        const next = (options.fullAttack.running ? options.fullAttack.slots : slotsOf(w, actor, would.style))[0]
        return next ? weaponSquares(w, actor, next.weapon) : []
      }
      case 'trip': case 'disarm': case 'bull-rush': return weaponSquares(w, actor, mainWeapon(w, actor))
      case 'thing': { const thing = w.state.encounter?.fixtures[would.thing]; return thing ? fixtureRange(w, actor, thing) : [] }
      // A charge shows its runs. The rest goes to nobody.
      default: return []
    }
  }
  #auras: { state: GameState; of: Map<string, AuraReach | null> } | null = null
  #auraOf(who: string, feature: string, casterLevel = 0): AuraReach | null {
    const { state } = this.session.snapshot
    const key = `${who} ${feature} ${casterLevel}`
    // Asked for every picture, and only another state has other answers.
    if (this.#auras?.state !== state) this.#auras = { state, of: new Map() }
    const known = this.#auras.of.get(key)
    if (known !== undefined) return known
    const found = auraReach(state, this.session.content, who, feature, { casterLevel, seenBy: Object.values(state.creatures).filter((c) => c.side === 'heroes').map((c) => c.id) })
    this.#auras.of.set(key, found)
    return found
  }
  /** Where a song or a circle works and on whom: the one looked at in the bar, on or not, or all that is on around the friend under the pointer. */
  #around(): { squares: { range?: string[] }; notes: Record<string, Mark>; looked: boolean } | null {
    const { state } = this.session.snapshot
    const { actor, hit } = this
    if (this.armed || !state.encounter || state.encounter.winner !== null) return null
    const looked = actor ? this.looksAt() : null
    let all: (AuraReach | null)[] = []
    if (looked) {
      const feature = looked.action ? auraOf(this.session.content, this.session.content.action(looked.action)) : null
      const { shortcut } = looked
      const level = shortcut.kind === 'spell' ? this.options?.spells.find((s) => s.spell === shortcut.spell)?.casterLevel : undefined
      if (feature && (looked.on || looked.problem === null)) all = [this.#auraOf(actor!, feature, level)]
    } else if (hit?.actor && state.creatures[hit.actor]?.side === 'heroes') all = this.#read((w) => aurasAround(w, hit.actor!)).map((feature) => this.#auraOf(hit.actor!, feature))
    const found = all.filter((it) => it !== null)
    if (found.length === 0) return null
    const besides = new Set(found.flatMap((it) => it.besides))
    const range = [...new Set(found.flatMap((it) => it.squares.map(space.keyOf)))]
    const reached = [...new Set(found.flatMap((it) => it.reached))]
    return {
      looked: looked !== null,
      squares: range.length > 0 ? { range } : {},
      notes: {
        ...Object.fromEntries(found.flatMap((it) => Object.entries(it.cold)).map(([id, text]): [string, Mark] => [id, { text, fate: 'cold' }])),
        // Enemies who have something of it, too, are a price.
        ...Object.fromEntries(reached.map((id): [string, Mark] => [id, besides.has(id) ? { text: '!', fate: 'sure', bad: true } : { text: '✓', fate: 'sure' }])),
      },
    }
  }
  #seen: { state: GameState; key: string; field: Field | null } | null = null
  /** On whom the skill that is armed, or looked at in the bar, does all that it is made for: whoever a press now would do it to. Null: it is not aimed at anybody. */
  #field(): Field | null {
    const { state } = this.session.snapshot
    const { armed, chosen } = this
    const found = this.#found
    const would = this.#inHand()
    if (!would) return null
    const key = JSON.stringify([this.actor, would, chosen, this.defensive, armed ? [this.#aimAt(this.hit), this.hit?.actor] : null])
    // Asked for every picture, and only another state has another answer.
    if (this.#seen?.state === state && this.#seen.key === key) return this.#seen.field
    this.armed = would
    try { this.#seen = { state, key, field: this.#lookAround(would) } } finally { [this.armed, this.#found] = [armed, found] }
    return this.#seen.field
  }
  /** Who stands in an area, and what it does to them. Around whoever does it, it also says why it is nobody. */
  #fieldOfArea(aim: Aiming): Field | null {
    const walk = aim.option.kind === 'place' ? this.intent(this.hit) : null
    return this.#from(this.#walkOf(walk) ? this.#endOf(walk) : null, () => this.#fieldFrom(aim))
  }
  #fieldFrom(aim: Aiming): Field | null {
    const { state } = this.session.snapshot
    const actor = this.actor!
    const around = aim.option.kind === 'self'
    const at = around ? state.encounter!.positions[actor]! : this.#aimAt(this.hit)
    if (!at) return null
    const action = this.session.content.action(aim.id)
    const { wanted, others } = this.#caught(aim.id, aim.casterLevel, at)
    const squares = this.#read((w) => areaPreview(w, actor, aim.id, aim.casterLevel, at)).map(space.keyOf)
    const within = new Set(squares)
    const notes: Field['notes'] = {}
    for (const id of this.#visible()) {
      if (wanted.includes(id) || others.includes(id)) {
        const chance = this.#chanceIn(aim, id)
        notes[id] = { text: others.includes(id) ? '!' : chance === null ? '✓' : `${chance}%`, fate: chance === 100 ? 'sure' : 'maybe', ...(others.includes(id) ? { bad: true } : {}) }
        continue
      }
      if (id === actor) continue
      const meant = action.target.who === 'anyone' ? isHarmful(action) !== this.#isFriend(id) : (action.target.who === 'allies') === this.#isFriend(id)
      const why = meant ? this.#unmoved(aim, id) : null
      if (why && this.#read((w) => space.squaresOf(w, id).some((s) => within.has(space.keyOf(s))))) notes[id] = { text: why, fate: 'cold' }
      // With nobody to use it on, those who would be right say why as well.
      else if (meant && around && wanted.length === 0) notes[id] = { text: why ?? 'too far' }
    }
    return { notes, area: { squares, people: [...wanted, ...others], danger: this.#read((w) => others.flatMap((id) => space.squaresOf(w, id).map(space.keyOf))) } }
  }
  /** Everybody alive whom the one who acts can see. */
  #visible(): string[] { return this.#read((w) => w.present().filter((id) => !w.creature(id).dead && (this.#isFriend(id) || sees(w, this.actor!, id)))) }
  /** How likely it does all of it to somebody, once it goes off there. Null: nobody can say. */
  #chanceIn(aim: Aiming, id: string): number | null {
    const action = this.#asDone(aim.id)
    const actor = this.actor!
    const works = this.#getsThrough(aim)
    return this.#read((w) => {
      const dc = 'dc' in aim.option ? aim.option.dc : actionDc(w, actor, action)
      const p = { actor, action, casterLevel: aim.casterLevel }
      const saved = previewSave(w, { ...p, dc }, id, tagsOf(action))
      if (saved) return Math.round((goodFaces(coatsAgainst(saved.parts, saved.roll).at(-1)!.faces) / 20) * saved.passes * works * 100)
      return worksWithoutRoll(w, p, id) ? Math.round(previewResistance(w, p, id, tagsOf(action)).passes * works * 100) : null
    })
  }
  #lookAround(would: Armed): Field | null {
    const { options } = this
    const aim = this.aiming()
    if (aim && aim.option.kind !== 'creatures') return this.#fieldOfArea(aim)
    if (!options || (!aim && !AT_ENEMIES.includes(would.kind))) return null
    const meant = (aim ? aim.option.targets : options.charge).map((t) => t.target).filter((id) => (aim ? this.#means(aim.id, id) : !this.#isFriend(id)))
    // Those who lie there count only if nobody stands. Friends who lie there need help the most.
    const up = meant.filter((id) => (aim && this.#isFriend(id)) || this.#read((w) => w.isUp(id)))
    const [notes, off, runs]: [Field['notes'], Field['notes'], NonNullable<Field['runs']>] = [{}, {}, []]
    for (const id of up.length > 0 ? up : meant) {
      if (this.chosen.includes(id) && !(aim && this.session.content.action(aim.id).shots !== undefined)) continue
      this.#found = this.#on(id)
      const intent = this.intent(this.#found)
      if (!intent || 'arm' in intent) continue
      const end = this.#endOf(intent)
      const why = 'problem' in intent ? intent.problem : aim ? this.#lacks(aim, id, end ?? undefined) : null
      if (why !== null) {
        off[id] = { text: why.split(/[:,]/)[0]! }
        continue
      }
      const way = 'command' in intent ? (intent.command.type === 'charge' ? this.#read((w) => chargePath(w, this.actor!, id)) as Point[] : (intent.command as { path?: Point[] }).path) : (this.#walkOf(intent)?.path)
      const risky = ('command' in intent && intent.asks !== undefined) || (way !== undefined && this.risks(way).length > 0)
      const chance = this.#hint()?.chance
      notes[id] = { text: `${chance === undefined ? '✓' : `${chance}%`}${risky ? ' !' : ''}`, fate: chance === 100 ? 'sure' : 'maybe' }
      if (would.kind === 'charge' && way) runs.push({ ...this.#runAlong(way), risky, target: id })
    }
    const works = Object.keys(notes).length > 0
    // Who stands near enough, and it leaves them cold.
    const cold = aim ? this.#visible().flatMap((id): [string, Mark][] => {
      const action = this.session.content.action(aim.id)
      if (notes[id] || id === this.actor || isHarmful(action) === this.#isFriend(id) || this.chosen.includes(id)) return []
      const why = this.#unmoved(aim, id)
      return why && this.#read((w) => reachProblem(w, { actor: this.actor!, action, casterLevel: aim.casterLevel }, id)) === null ? [[id, { text: why, fate: 'cold' }]] : []
    }) : []
    // With nobody to use it on, everybody says why.
    return { notes: { ...(works ? notes : off), ...Object.fromEntries(cold) }, ...(would.kind === 'charge' ? { runs } : {}) }
  }
  #showWay(result: Overlays, squares: NonNullable<Overlays['squares']>, command: AnyCommand): void {
    if (!('path' in command)) return
    const { map } = this.session.snapshot.state.encounter!
    const path = command.path as Point[]
    const side = this.#read((w) => space.sideOf(w, this.actor!))
    result.path = path.map((p) => ({ x: p.x + side / 2, y: p.y + side / 2, height: space.heightOf(map, space.surface(p)) }))
    if (command.type === 'move') result.risky = this.risks(path)
    squares.hover = this.#read((w) => space.squaresAt(space.map(w), path.at(-1)!, side)).map(space.keyOf)
  }
  /** Steps of a path on which somebody may strike: they leave a square an enemy threatens. A 5-foot step has none. */
  risks(path: Point[]): number[] { return this.isStep(path) ? [] : this.#watched(path) }
  /** Is this one square and nothing else, so that it takes no time? */
  isStep(path: Point[]): boolean { return path.length === 1 && (this.options?.moves.some((m) => m.actions === 0 && space.keyOf(m.at) === space.keyOf(path[0]!)) ?? false) }
  #watched(path: Point[]): number[] {
    const { threatened } = this.#known()
    const start = this.session.snapshot.state.encounter!.positions[this.actor!]!
    return this.#read((w) => {
      if (!w.rule(this.actor!, 'provokes-by-moving')) return []
      const side = space.sideOf(w, this.actor!)
      return path.flatMap((_, i) => (space.squaresAt(space.map(w), i === 0 ? start : path[i - 1]!, side).some((s) => threatened.has(space.keyOf(s))) ? [i] : []))
    })
  }
  inside(w: World, area: Point[]): string[] {
    const keys = new Set(area.map(space.keyOf))
    return w.present().filter((id) => !w.creature(id).dead && space.squaresOf(w, id).some((s) => keys.has(space.keyOf(s))))
  }

  #thingOf(command: AnyCommand): { key: string; strikes: boolean } | null {
    return command.type === 'operate' || command.type === 'smash' ? { key: String(command['thing']), strikes: command.type === 'smash' } : null
  }
  /** What a thing would cover when it goes off. A barrel only does so when it breaks. */
  #areaOfThing(key: string, strikes: boolean, at?: Point): Point[] {
    const thing = this.session.snapshot.state.encounter!.fixtures[key]!
    const id = strikes ? thing.breaks?.action : thing.use?.action
    return id ? this.#read((w) => fixtureArea(w, this.actor!, thing, this.session.content.action(id), at)) : []
  }
  /** What a lever does nobody writes on it. How well a blow would do stands there. */
  #thingHint({ key, strikes }: { key: string; strikes: boolean }, actor: string): Hint {
    const { fixtures } = this.session.snapshot.state.encounter!
    const { name, state, use, breaks } = fixtures[key]!
    const { content } = this.session
    if (strikes) {
      const chance = this.#read((w) => smashChance(w, actor, key, this.armed?.kind === 'attack' ? this.armed.weapon : undefined, this.armed?.kind === 'attack' && this.armed.thrown))
      return { title: `Break: ${name}`, chance, lines: [`AC ${breaks!.ac}, ${breaks!.hp} hit points${breaks!.hardness ? `, hardness ${breaks!.hardness}` : ''}`, ...(breaks!.action ? [content.action(breaks!.action).name] : [])], sums: [] }
    }
    const action = use!.action ? content.action(use!.action) : null
    const word = { open: 'Open', closed: 'Close', up: 'Pull', down: 'Pull' }[use!.next?.[state] ?? ''] ?? 'Use'
    const rounds = use!.cost === '1-round' ? Math.max(1, action?.rounds ?? 1) : 0
    return { title: `${word}: ${name}`, lines: [
      rounds > 0 ? `Takes ${rounds === 1 ? 'a round' : `${rounds} rounds`}. Whoever does it can be disturbed.` : { swift: 'Swift action', move: 'Move action', standard: 'Standard action', 'full-round': 'The whole turn' }[use!.cost as 'move'],
      ...(action ? [action.name] : []), ...(use!.uses === undefined ? [] : [`Can be used ${use!.uses === 1 ? 'once' : `${use!.uses} times`} more`]),
    ], sums: [] }
  }
  /** Words beside the pointer: what a click does and how likely it works. */
  hint(): Hint | null {
    const hint = this.#hint()
    const { hit, actor } = this
    if (!hint || !hit || !actor) return hint
    const intent = this.intent(hit)
    const team = this.aiming() ? [] : this.#teamHint(intent)
    if (team.length > 0) hint.team = team
    const openings = this.openingsOf(...this.#ordersOf(intent, hit))
    if (openings.length > 0) hint.openings = openings
    const doubt = this.#doubt(intent)
    const words = this.isAsked(intent) ? AGAIN : 'Wants a second press'
    if (doubt === 'walk') return { ...hint, lines: [hint.lines[0]!, words, ...hint.lines.slice(1)] }
    // Strikes stand in `openings`, and who flanks them among the lines about friends.
    const dangers = intent && 'command' in intent ? this.#dangers(intent).filter(({ kind }) => kind !== 'strikes' && (kind !== 'flanked' || team.length === 0)).map((it) => it.text) : []
    if (!doubt && dangers.length === 0) return hint
    // Friends in the fire are still there.
    return { ...hint, warning: [...(hint.warning ? [hint.warning.replace(/\.$/, '')] : []), ...dangers, ...(doubt ? [words] : [])].join('. ') }
  }
  /** What lies on the square under the pointer. */
  #groundHint(hit: Hit): string[] {
    const { actor } = this
    if (!hit.square || !actor) return []
    const { x, y } = hit.square
    const trap = this.#trapAt(hit)
    return [...(trap ? [trap.name, ...this.#trapWords(trap)] : []), ...this.#read((w) => groundWords(w, space.keyOf({ x, y, layer: this.#layerAt(hit, hit.square!) }), actor))
      .map(({ name, left, tells }) => [name, ...(left === null ? [] : [left === 1 ? 'one more round' : `${left} more rounds`]), ...tells].join(', '))]
  }
  #hint(): Hint | null {
    const { hit, options, actor } = this
    if (!hit) return null
    const trap = !hit.actor && !this.armed && actor ? this.#trapAt(hit) : null
    const secret = !hit.actor && !this.armed && !trap && hit.square ? Object.values(this.session.snapshot.shown.secrets).find((s) => s.found !== null && s.at.x === hit.square!.x && s.at.y === hit.square!.y) : undefined
    if (secret) return { title: secret.name, lines: secret.text ? [secret.text] : [], sums: [] }
    if (!options || !actor) return null
    const intent = this.intent(hit)
    const { state } = this.session.snapshot
    const name = (id: string) => state.creatures[id]!.name
    if (!intent && !hit.actor && hit.square && !this.armed && options.turn.stepped && options.moves.length === 0) return { title: 'Move', lines: [], problem: 'has already taken a 5-foot step', sums: [] }
    if (!intent) return hit.actor ? { title: name(hit.actor), lines: [], sums: [] } : null
    const aim = this.aiming()
    const pointed = this.armed?.kind === 'thing' ? null : this.thingAt(hit)
    if ('problem' in intent && pointed && !hit.actor) return { title: pointed.name, lines: [], problem: intent.problem, sums: [] }
    if ('arm' in intent) return this.#thingHint({ key: pointed!.thing, strikes: false }, actor)
    if ('problem' in intent) {
      if (!hit.actor && !aim) return null
      const plain: Hint = { title: hit.actor ? name(hit.actor) : aim!.option.name, lines: [], problem: intent.problem, sums: [] }
      // Out of reach or no time left: how it would go is what the next move is planned with.
      if (!hit.actor || hit.actor === actor || POINTLESS.test(intent.problem) || this.#read((w) => w.creature(hit.actor!).dead) || (!aim && this.#isFriend(hit.actor))) return plain
      const first = options.attacks.find((a) => !a.thrown)
      const would = this.armed ?? (first ? { kind: 'attack', weapon: first.weapon, thrown: false } as const : null)
      const then = would && this.#regardless(would, hit.actor)
      return then?.title ? { ...then, problem: intent.problem, would: true } : plain
    }
    if (aim) {
      const walk = this.#walkOf(intent)
      const hint = this.#from(walk ? this.#endOf(intent) : null, () => this.#aimHint(aim, hit, actor, intent))
      if (walk) hint.lines.unshift(...this.#wayLines(options, walk))
      return hint
    }
    if (!('command' in intent)) return null
    const { command } = intent
    if (command.type === 'disarm-trap') { const zone = state.zones[String(command.trap)]!; return { title: zone.name, lines: this.#trapWords(zone), sums: [] } }
    if (command.type === 'delay') return { title: `Act after ${name(command.after)}`, lines: ['Ends this turn for now'], sums: [] }
    const thing = this.#thingOf(intent.then ?? command)
    if (thing && command.type !== 'move') return this.#thingHint(thing, actor)
    if (intent.then && command.type === 'move') {
      const path = command.path as Point[]
      const there = this.#standingAt(path.at(-1)!)
      const then = intent.then as AnyCommand & { target: string }
      const hint = thing ? this.#thingHint(thing, actor) : isManeuver(then.type) ? this.#maneuverHint(then.type, then.target, there) : this.#attackHint(then, options, there)
      hint.lines.unshift(...this.#wayLines(options, command))
      return hint
    }
    if (command.type === 'attack' || command.type === 'full-attack') return this.#attackHint(command as AnyCommand & { target: string }, options)
    if ('target' in command && command.target) {
      const { type, target } = command
      return type === 'charge' || isManeuver(type) ? this.#maneuverHint(type, target, undefined, command.type === 'charge' && command.push === true) : { title: `${type}: ${name(target)}`, lines: [], sums: [] }
    }
    if (command.type === 'move' || command.type === 'withdraw') {
      const move = options.moves.find((m) => m.path === command.path)
      const from = this.session.snapshot.state.encounter!.positions[command.actor]!
      const path = command.path as Point[]
      if (command.type === 'move' && this.isStep(path)) {
        const ends = this.#watched(path).length > 0
        return { title: '5-foot step', lines: ['Takes no action', ends ? 'Nobody can strike, but it is all the walking of this turn' : 'You can walk on from there', ...this.#groundHint(hit)], sums: [] }
      }
      const feet = lengthOf(from, path, options.turn.onward)
      return { title: `${command.type === 'withdraw' ? 'Withdraw' : options.lies ? 'Crawl' : 'Move'} ${feet} feet`, lines: [...(move && move.cost > feet ? [`Difficult ground: takes ${move.cost} feet of movement`] : []), ...(move && move.actions > 1 ? ['Uses the standard action too'] : []), ...this.#groundHint(hit)], sums: [] }
    }
    return null
  }
  /** What the way to a blow costs. */
  #wayLines(options: Options, command: AnyCommand): string[] {
    const { path } = command as unknown as { path: Point[] }
    return [this.isStep(path) ? '5-foot step first' : `Walks ${[...options.moves, ...options.shortcuts].find((m) => m.path === path)?.cost ?? ''} feet first`]
  }
  #before: { state: GameState; key: string; seen: GroundPreview | null } | null = null
  /** What it would make of the ground, found out on a copy. */
  #groundAfter({ option, id, casterLevel }: NonNullable<ReturnType<Commander['aiming']>>, command: AnyCommand): GroundPreview | null {
    const { state } = this.session.snapshot
    const now = this.#now
    const key = JSON.stringify([command, now.encounter?.positions[this.actor!]])
    if (this.#before?.state !== state || this.#before.key !== key) {
      const { content } = this.session
      const action = this.#asDone(id)
      const { at, targets } = command as { at?: Point; targets?: string[] }
      const dc = 'dc' in option ? option.dc : this.#read((w) => actionDc(w, this.actor!, action))
      this.#before = { state, key, seen: groundPreview(now, content, { actor: this.actor!, action, aim: { ...(at ? { at } : {}), ...(targets ? { targets } : {}) }, casterLevel, dc, tags: [], level: 'level' in option ? option.level : 0 }) }
    }
    return this.#before.seen
  }
  /** What can go wrong before it reaches anybody. */
  #hurdles({ option }: Aiming): { obeys: number; failure: number; kept: ReturnType<typeof previewDefensive> | null } {
    const { state } = this.session.snapshot
    const actor = this.actor!
    return {
      // A scroll that is too difficult has to obey first.
      obeys: 'chance' in option && option.chance !== null ? option.chance / 100 : 1,
      // A spell can be lost on the way to them, in armor or on one's guard.
      failure: 'failure' in option ? option.failure : 0,
      kept: 'book' in option && this.defensive && state.encounter ? this.#read((w) => previewDefensive(w, actor, spellbooks(w, actor).find((b) => b.id === option.book)!, option.spell, option.level)) : null,
    }
  }
  #getsThrough(aim: Aiming): number { const { obeys, failure, kept } = this.#hurdles(aim); return obeys * (1 - failure / 100) * (kept?.passes ?? 1) }
  /** What a spell or an ability does to whoever is under the pointer. */
  #aimHint(aim: NonNullable<ReturnType<Commander['aiming']>>, hit: Hit, actor: string, intent = this.intent(hit)): Hint {
    const { state } = this.session.snapshot
    const name = (id: string) => state.creatures[id]!.name
    const { option } = aim
    const spell = 'dc' in option ? option : null
    const { obeys, failure, kept } = this.#hurdles(aim)
    const works = this.#getsThrough(aim)
    const action = this.#asDone(aim.id)
    const { save, attack } = action
    const touch = attack && hit.actor && option.kind === 'creatures' ? this.#read((w) => previewTouch(w, { actor, action }, hit.actor!, tagsOf(action))) : null
    const lines = [
      ...(option.count > 1 && option.kind === 'creatures' ? [`Target ${this.chosen.length + 1} of ${option.count}`] : []),
      ...(spell && save && !save.harmless ? [`${{ fort: 'Fortitude', ref: 'Reflex', will: 'Will' }[save.type]} DC ${spell.dc} ${{ negates: 'negates', half: 'for half', partial: 'partly' }[save.effect]}`] : []),
      ...(touch ? [`Touch attack ${signed(touch.roll.bonus)} against AC ${touch.roll.goal}`] : attack ? ['Touch attack'] : []),
      ...(touch?.veil ? [this.#veiled(touch.veil)] : []),
      ...(obeys < 1 ? [`${Math.round(obeys * 100)}% to make it work`] : []),
      ...(failure > 0 ? [`${failure}% to fail in this armor`] : []),
      ...(kept && kept.passes < 1 ? [`Concentration ${signed(kept.bonus)} against DC ${kept.dc}: ${Math.round(kept.passes * 100)}% keep the spell`] : []),
    ]
    let warning = ''
    let struck = option.kind === 'creatures'
    if (option.kind !== 'creatures') {
      const area = option.kind === 'self' ? state.encounter!.positions[actor]! : this.#aimAt(hit)
      const { wanted, others } = area ? this.#caught(aim.id, aim.casterLevel, area) : { wanted: [], others: [] }
      struck = hit.actor !== null && [...wanted, ...others].includes(hit.actor)
      if (wanted.length > 0) lines.push(wanted.map(name).join(', '))
      // What only makes smoke or calls somebody catches nobody anyway.
      if (area && wanted.length + others.length === 0 && (action.damage.length > 0 || action.heal || action.apply.length > 0)) lines.push('Nobody there it would do anything to')
      if (others.length > 0) warning = `And ${others.map((id) => (id === actor ? 'yourself' : name(id))).join(', ')}!`
    }
    const command = intent && 'command' in intent && intent.then ? intent.then : this.commandAt(hit)
    const ground = command && this.#groundAfter(aim, command)
    if (ground?.refused !== undefined) return { title: option.name, lines, problem: ground.refused, sums: [], ...(warning ? { warning } : {}) }
    if (ground) {
      const told = groundLines(ground, this.session.content, name, (id) => id === actor || this.#isFriend(id))
      lines.push(...told.lines)
      if (told.warning) warning = [warning, told.warning].filter(Boolean).join(' ')
    }
    const target = struck ? hit.actor : null
    const outcome: Outcome | null = target ? this.#outcome(aim.id, target) : null
    const immune = outcome?.does === 'nothing'
    if (target && outcome) {
      // Their nature turns it around: that is worth a line of its own.
      if (outcome.why && outcome.does !== 'nothing') lines.push(`${outcome.does === 'harms' ? 'Harms' : 'Heals'} ${name(target)}: ${outcome.why}${outcome.does === 'harms' ? ' energy' : ''}`)
      if (immune) lines.push(outcome.why ? `Immune: ${outcome.why}` : 'Does nothing to them')
      if (option.kind === 'creatures' && !immune && !this.#means(aim.id, target)) warning = outcome.does === 'helps' ? `This helps ${name(target)}!` : target === actor ? 'This strikes yourself!' : `${name(target)} is ${this.#read((w) => w.isOwn(actor, target)) ? 'one of yours' : 'no enemy of yours'}!`
    }
    const short = target && this.#lacks(aim, target, this.#endOf(intent) ?? undefined)
    if (short) warning = [warning, `Only a part of it works: ${short}`].filter(Boolean).join(' ')
    const saved = target && !touch && !immune ? this.#read((w) => previewSave(w, { actor, action, casterLevel: aim.casterLevel, dc: spell?.dc ?? actionDc(w, actor, action) }, target, tagsOf(action))) : null
    const span = outcome?.does === 'harms' ? this.#read((w) => damageSpan(w, action, actor, aim.casterLevel, target)) : null
    if (span && span.most > 0) lines.push(`${spanWords(span)}${/average/.test(spanWords(span)) ? '' : ' damage'}`.replace(/^(\d+ to \d+)/, '$1 damage') + (save?.effect === 'half' && saved ? ', half if they save' : ''))
    const past = target && !immune ? this.#read((w) => previewResistance(w, { actor, action, casterLevel: aim.casterLevel }, target, tagsOf(action))) : null
    if (past && past.resistance > 0) lines.push(`Spell resistance ${past.resistance}: ${Math.round(past.passes * 100)}% get past it`)
    if (target && !touch && !saved && outcome?.does === 'harms' && (action.damage.length > 0 || action.shots !== undefined)) lines.push('Strikes without a roll')
    const title = hit.actor && option.kind === 'creatures' ? `${option.name}: ${name(hit.actor)}` : option.name
    if (saved) {
      const faces = coatsAgainst(saved.parts, saved.roll)
      lines.push('The die is theirs: bright sides fail the save')
      return { title, lines, chance: Math.round((goodFaces(faces.at(-1)!.faces) / 20) * saved.passes * works * 100), coats: faces, sums: [{ title: `Save ${signed(saved.roll.bonus)}`, parts: saved.parts }], ...(warning ? { warning } : {}) }
    }
    const aid = action.aid && target && option.kind === 'creatures' && !option.targets.find((t) => t.target === target)?.problem?.startsWith('is ') ? this.#read((w) => previewAid(w, actor, action.aid!, target)) : null
    if (aid && action.aid) {
      const skill = this.session.content.skill(action.aid.skill)?.name ?? 'Check'
      lines.push(`${skill} ${signed(aid.roll.bonus)} against DC ${aid.roll.goal}`)
      return { title, lines, chance: goodFaces(facesOf(aid.roll)) * 5, coats: coats(aid.parts, aid.roll), sums: [{ title: `${skill} ${signed(aid.roll.bonus)}`, parts: aid.parts }], ...(warning ? { warning } : {}) }
    }
    if (!touch) {
      const sure = target !== null && !short && this.#read((w) => worksWithoutRoll(w, { actor, action }, target))
      return { title, lines, sums: [], ...(sure ? { chance: Math.round((past?.passes ?? 1) * works * 100) } : {}), ...(warning ? { warning } : {}) }
    }
    const { roll, veil } = touch
    return { title, lines, ...(warning ? { warning } : {}), chance: Math.round((goodFaces(facesOf(roll)) / 20) * (100 - (veil?.chance ?? 0)) * (past?.passes ?? 1) * works), coats: coats(touch.attack.parts, roll), sums: [{ title: `Attack ${signed(roll.bonus)}`, parts: touch.attack.parts }, { title: `Touch AC ${roll.goal}`, parts: touch.ac.parts }] }
  }
  #veiled(veil: Veil): string { return `${veil.chance}% miss chance: ${veilWords(veil.why, this.session.content).because}` }
  #maneuverHint(type: 'charge' | Maneuver, target: string, state = this.session.snapshot.state, push = false): Hint {
    const actor = this.actor!
    if (type === 'charge') {
      const path = this.#read((w) => chargePath(w, actor, target))
      const there = typeof path === 'string' || path.length === 0 ? state : this.#standingAt(path.at(-1)!)
      const running = change(there, this.session.content, (w) => { w.applyFeature(actor, 'feature.charging', { source: actor, duration: { rounds: 1 } }) }).state
      const hint = push ? this.#maneuverHint('bull-rush', target, running, true) : this.#attackHint({ type: 'charge', actor, target }, this.options!, running)
      return { ...hint, title: `${push ? 'Charge and push' : 'Charge'}: ${state.creatures[target]!.name}`, lines: [...hint.lines, '-2 to AC until the next turn'] }
    }
    const { roll, parts, goalParts } = look(state, this.session.content, (w) => maneuverRoll(w, actor, target, type, push ? ['charge'] : []))
    return {
      title: `${{ trip: 'Trip', disarm: 'Disarm', 'bull-rush': 'Bull rush' }[type]}: ${state.creatures[target]!.name}`, chance: goodFaces(facesOf(roll)) * 5, coats: coats(parts, roll), lines: [`${signed(roll.bonus)} against CMD ${roll.goal}`],
      sums: [{ title: `Maneuver ${signed(roll.bonus)}`, parts }, { title: `CMD ${roll.goal}`, parts: goalParts }],
    }
  }
  /** What a hit with this does instead of damage, in the words of what lies on the weapon. */
  #bringsWith(w: World, id: string, weapon: string): string[] {
    return w.actives(id).filter((it) => it.item === weapon && it.feature.text).map((it) => it.feature.text!)
  }
  #attackHint(command: AnyCommand & { target: string }, options: Options, state = this.session.snapshot.state): Hint {
    return look(state, this.session.content, (w) => {
      const { actor } = options
      const style = ('style' in command ? command.style as string[] | undefined : []) ?? []
      // Out of reach of them all it is the first attack that counts.
      const full = command.type === 'full-attack' ? this.#slotIn(w, command.target, options, style) ?? { slot: slotsOf(w, actor, style)[0]! } : null
      const thrown = command.type === 'attack' && command.thrown === true
      const slot = full?.slot ?? { weapon: (command.type === 'attack' ? command.weapon : undefined) ?? mainWeapon(w, actor), label: 'attack', penalty: 0, offHand: false }
      const preview = previewAttack(w, { attacker: actor, target: command.target, slot, thrown, tags: full ? ['full-attack'] : command.type === 'charge' ? ['charge'] : [] })
      // Against some it is another attack than the one that was chosen.
      const p = preview.profile
      const damage = w.stat(actor, 'damage.weapon', { tags: preview.tags, target: command.target, weapon: p.ref, ability: p.ability, strength: p.strength })
      const low = threatLow(w, actor, p, { tags: preview.tags, target: command.target, weapon: p.ref })
      // What a stance makes of it, such as a cleave.
      const instead = command.type === 'attack' ? insteadOfAttack(w, actor, command.target, slot.weapon, thrown) : null
      // Switched on, but there is no time for all of them.
      const all = command.type === 'attack' && !thrown && !instead && slot.weapon === mainWeapon(w, actor) && attacksFully(w, actor) ? slotsOf(w, actor, []).length : 0
      const lying = preview.parts.filter((it) => it.source === 'feature.prone').reduce((n, it) => n + it.value, 0)
      return {
        title: `${p.name}: ${w.name(command.target)}`, chance: hitChance(w, preview, actor),
        coats: coats(preview.parts, attackRoll(w, preview, actor, { tags: preview.tags, target: command.target, weapon: p.ref, ability: p.ability, strength: p.strength })),
        lines: [
          `${signed(preview.bonus)} against AC ${preview.ac}`, ...(p.dice === '0' ? ['No damage', ...this.#bringsWith(w, actor, p.ref)] : [`${p.dice}${damage.total ? ` ${signed(damage.total)}` : ''} damage, ${Math.floor(averageHit(w, actor, command.target, preview))} on average, ${low < 20 ? `${low}–20` : '20'}/×${p.crit[1]}`]),
          ...(preview.veil ? [this.#veiled(preview.veil)] : []),
          ...(all > 1 ? [`One attack only. All ${all} take the whole turn`] : []),
          ...(instead ? [`${instead.name}: ${instead.text}`] : []),
          ...(options.lies ? [`From the ground${lying ? `: ${signed(lying)} to hit` : ''}`] : []),
          ...(full ? [attacksWords((options.fullAttack.running ? options.fullAttack.slots : slotsOf(w, actor, style)).length, options.fullAttack.running)] : []),
        ],
        sums: [{ title: `Attack ${signed(preview.bonus)}`, parts: preview.parts }, { title: `AC ${preview.ac}`, parts: preview.acParts }],
      }
    })
  }
}
/** `named`: not found by a pointer, somebody pressed their face or name. */
type Pointed = Hit & { named?: boolean }
/** Whom something is not for at all. Any other problem, such as the distance, may be gone a moment later. */
const AGAIN = 'The same once more does it'
const POINTLESS = /^(only|does not|is not|cannot be|already dead)/
/** Only the place is wrong: from somewhere else, or a moment later, it works. */
const FROM_HERE = /^(cannot be seen|out of (reach|range)|(already )?too (far|close)|no line|(there is )?no free|cannot go back|difficult ground)|in the way$/
/** The grid intersection closest to the pointer. */
const corner = (hit: Hit | null) => (hit?.point ? { x: Math.round(hit.point.x), y: Math.round(hit.point.y) } : null)
/** Is there still time for this after one move? Whoever has moved already walks on with the standard action, and what takes the whole turn leaves none for the way. */
function leavesFor({ move, standard }: Options['turn'], cost: Cost): boolean {
  const after = move >= 1 ? { move: move - 1, standard } : { move, standard: standard - 1 }
  switch (cost) {
    case 'standard': return after.standard >= 1
    case 'move': return after.move >= 1 || after.standard >= 1
    case 'full-round':
    case '1-round': return after.move >= 1 && after.standard >= 1
    default: return true
  }
}
type Maneuver = 'trip' | 'disarm' | 'bull-rush'
const isManeuver = (type: string): type is Maneuver => type === 'trip' || type === 'disarm' || type === 'bull-rush'
/** Why nobody walks up to them. */
/** Whether somebody who walks there can still strike or cast this turn. In the middle of a full attack a 5-foot step leaves the other attacks. */
export const leavesAction = ({ turn, fullAttack }: Pick<Options, 'turn' | 'fullAttack'>, { actions }: Pick<MoveOption, 'actions'>): boolean =>
  turn.standard - Math.max(0, actions - Math.max(0, turn.move)) >= 1 || (actions === 0 && fullAttack.running && fullAttack.problem === null)
/** The same with the reason why nobody goes there first. */
const tooFar = ({ turn }: Options, problem: string): string => (turn.move < 1 ? `${problem}, and no move action is left` : problem)
const outOfReach = (options: Options): string => (options.turn.move < 1 ? 'out of reach, and no move action is left' : 'out of reach')
/** Whom an order is for. */
const targetOf = (command: AnyCommand): string | null => { const { target, targets } = command as { target?: string; targets?: string[] }; return target ?? targets?.[0] ?? null }
/** So long it may look for places at a time, in milliseconds. */
const SLICE = 5
const slotsOf = (w: World, id: string, style: string[]): AttackSlot[] => fullAttack(w, id, style)
const attacksWords = (count: number, running: boolean): string => `${count} ${count === 1 ? 'attack' : 'attacks'}${running ? ' left' : ''}`
const reaches = (w: World, id: string, target: string, weapon: string): boolean => canReach(w, id, target, weapon) === null
