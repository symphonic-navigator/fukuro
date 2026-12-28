// Turns pointing and clicking into orders. It knows what is armed, what lies under the pointer and what would happen.
import { type BattleMap, fixtureArea, operateProblem, pendingWork, smashChance, smashProblem, type Work,
  areaPreview, attackRoll, canReach, currentActor, fullAttack, facesOf, goodFaces, hitChance, lengthOf, look, mainWeapon, maneuverRoll, optionsFor, previewAttack, previewTouch, profile, space, threatenedSquares, threatLow, together,
  tagsOf, type AimedOption, type AnyCommand, type AttackSlot, type CountedPart, type DeviceOption, type GameState, type Options, type Point, type SpellOption, type World,
} from '@fukuro/rules'
import { coats, delayTargets, kit, type Coat, type Ability, type Shortcut } from '@fukuro/crpg'
import type { Hit, Overlays, Point2 } from '@fukuro/render'
import type { Session } from './session.ts'

export type Armed =
  | { kind: 'attack'; weapon: string; thrown: boolean }
  | { kind: 'full-attack'; style: string[] }
  | { kind: 'charge' } | { kind: 'trip' } | { kind: 'disarm' } | { kind: 'bull-rush' }
  | { kind: 'step' } | { kind: 'withdraw' } | { kind: 'delay' }
  | { kind: 'spell'; spell: string; book: string; level: number }
  | { kind: 'action'; action: string }
  | { kind: 'device'; base: string }
  /** A thing that has to be aimed. */
  | { kind: 'thing'; thing: string }
export interface Hint {
  title: string
  /** Percent to hit. */
  chance?: number
  /** The die in its colors, one bonus after the other. */
  coats?: Coat[]
  lines: string[]
  problem?: string
  sums: { title: string; parts: CountedPart[] }[]
}
type Intent = { arm: Armed } | { command: AnyCommand; then?: AnyCommand & { target?: string } } | { choose: string } | { problem: string }
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

export class Commander {
  readonly session: Session
  armed: Armed | null = null
  /** Targets picked so far, for spells with several. */
  chosen: string[] = []
  defensive = false
  hit: Hit | null = null
  #listeners = new Set<() => void>()
  #kits: { state: GameState; of: Map<string, Ability[]> } | null = null
  #cache: { state: GameState; options: Options | null; threatened: Set<string>; walks: Map<string, Options['moves'][number] | null> } | null = null
  #version = 0
  /** The strike at the end of a walk. */
  #next: { actor: string; command: AnyCommand } | null = null
  #actor: string | null = null

  constructor(session: Session) {
    this.session = session
    session.subscribe(() => {
      // While something plays nobody has an order to give, but it is still the same turn.
      if (!session.snapshot.busy && this.actor !== this.#actor) {
        this.#actor = this.actor
        this.armed = null
        this.chosen = []
      }
      const next = this.#next
      if (next && !session.snapshot.busy && !session.snapshot.state.pending) {
        this.#next = null
        // Not inside this notice: the session is still in the middle of its own work.
        if (this.actor === next.actor) queueMicrotask(() => { if (this.actor === next.actor) void session.order(next.command) })
      }
      this.#changed()
    })
    this.#actor = this.actor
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
    return actor && state.creatures[actor]!.controller === 'player' ? actor : null
  }
  #read<T>(read: (w: World) => T): T { return look(this.session.snapshot.state, this.session.content, read) }
  get options(): Options | null { return this.#known().options }
  #known() {
    const { state } = this.session.snapshot
    const { actor } = this
    if (this.#cache?.state !== state || this.#cache.options?.actor !== (actor ?? undefined)) {
      this.#cache = { state, options: actor ? this.#read((w) => optionsFor(w, actor)) : null, threatened: actor ? this.#read((w) => threatenedSquares(w, actor)) : new Set(), walks: new Map() }
    }
    return this.#cache
  }

  arm(armed: Armed | null): void {
    this.armed = JSON.stringify(armed) === JSON.stringify(this.armed) ? null : armed
    this.chosen = []
    this.#changed()
  }
  /** Everything a creature can do, also when it isn't its turn. */
  kitOf(id: string): Ability[] {
    const { state } = this.session.snapshot
    if (this.#kits?.state !== state) this.#kits = { state, of: new Map() }
    const old = this.#kits.of.get(id)
    if (old) return old
    const abilities = kit(state, this.session.content, id)
    this.#kits.of.set(id, abilities)
    return abilities
  }
  /** Who can act right now and may take over from each other. */
  get group(): string[] { return this.actor ? this.#read((w) => together(w)) : [] }
  /** Lets another one of the group go on. */
  switchTo(id: string): boolean {
    const { actor, group } = this
    if (!actor || id === actor || !group.includes(id)) return false
    this.order({ type: 'switch', actor, to: id })
    return true
  }
  /** Does what lies in a slot, or gets it ready to be aimed. Says what is in the way. */
  use(shortcut: Shortcut): string | null {
    const { actor } = this
    if (!actor) return 'nobody waits for an order'
    const key = JSON.stringify(shortcut)
    const ability = this.kitOf(actor).find((a) => JSON.stringify(a.shortcut) === key)
    if (!ability) return 'not there now'
    if (ability.problem !== null) return ability.problem
    switch (shortcut.kind) {
      case 'attack': this.arm({ kind: 'attack', weapon: ability.weapon!, thrown: shortcut.thrown }); break
      case 'full-attack': this.arm({ kind: 'full-attack', style: shortcut.style }); break
      case 'order': this.order(shortcut.order === 'escape' || shortcut.order === 'escape-all' ? { type: 'escape', actor, all: shortcut.order === 'escape-all' } : shortcut.order === 'total-defense' || shortcut.order === 'search' ? { type: shortcut.order, actor } : { type: 'ready', actor, trigger: shortcut.order }); break
      case 'spell': {
        const { spell, book, level } = shortcut
        if (!this.aims(ability)) this.order({ type: 'cast', actor, book, spell, level, defensive: this.defensive })
        else this.arm({ kind: 'spell', spell, book, level })
        break
      }
      case 'action':
        if (!this.aims(ability)) this.order({ type: 'use', actor, action: shortcut.action })
        else this.arm({ kind: 'action', action: shortcut.action })
        break
      case 'potion': this.order({ type: 'use-item', actor, item: ability.item! }); break
      case 'device':
        if (!this.aims(ability)) this.order({ type: 'use-item', actor, item: ability.item! })
        else this.arm({ kind: 'device', base: shortcut.base })
        break
      default: this.arm({ kind: shortcut.kind })
    }
    return null
  }
  /** Whether something has to be aimed first. The others are done as soon as they are used. */
  aims({ shortcut, on }: Ability): boolean {
    const aimless = (id: string) => this.session.content.action(id).target.kind === 'self'
    switch (shortcut.kind) {
      case 'order': case 'potion': return false
      case 'spell': return !aimless(shortcut.spell)
      case 'action': return on === null && !aimless(shortcut.action)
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
    const intent = this.intent(this.#on(id))
    return intent !== null && !('problem' in intent)
  }
  clickOn(id: string): void { this.click(this.#on(id)) }
  pointAt(id: string): void { this.point(this.#on(id)) }
  #on(id: string): Hit {
    const at = this.middleOf(id)
    return { point: at, square: at && { x: Math.floor(at.x), y: Math.floor(at.y) }, actor: id, thing: null }
  }
  setDefensive(on: boolean): void {
    this.defensive = on
    this.#changed()
  }
  /** Everything that needs no aim. */
  order(command: AnyCommand): void {
    this.#next = null
    this.armed = null
    this.chosen = []
    void this.session.order(command)
  }
  point(hit: Hit | null): void {
    if (JSON.stringify(hit && [hit.actor, hit.square, corner(hit)]) === JSON.stringify(this.hit && [this.hit.actor, this.hit.square, corner(this.hit)])) {
      this.hit = hit
      return
    }
    this.hit = hit
    this.#changed()
  }
  /** Steps back one thing: the last target, then what is armed. Says whether there was anything. */
  cancel(): boolean {
    if (this.chosen.length > 0) this.chosen = this.chosen.slice(0, -1)
    else if (this.armed) this.armed = null
    else return false
    this.#changed()
    return true
  }

  /** The spell or ability being aimed. */
  aiming(): { option: AimedOption | SpellOption | DeviceOption; id: string; casterLevel: number } | null {
    const { armed, options } = this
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
    const aim = this.aiming()
    if (!aim) return
    const command = aim.option.kind === 'self' ? this.#commandFor(null, null) : this.chosen.length > 0 ? this.#commandFor(this.chosen, null) : null
    if (command) this.order(command)
  }

  // ---- pointing without a mouse ----

  /** What stands on a place on the ground. Whoever is on their feet comes before the fallen. */
  hitAt(point: Point2): Hit {
    const [x, y] = [Math.floor(point.x), Math.floor(point.y)]
    const [width, height] = this.session.scene.size
    const inside = x >= 0 && y >= 0 && x < width && y < height
    const there = this.#read((w) => w.present().filter((id) => space.squaresOf(w, id).some((s) => s.x === x && s.y === y && Math.abs(space.heightOf(space.map(w), s) - (point.height ?? 0)) < 4)).sort((a, b) => Number(w.isUp(b)) - Number(w.isUp(a))))
    return { point, square: inside ? { x, y } : null, actor: there[0] ?? null, thing: null }
  }
  middleOf(id: string): Point2 | null {
    const { encounter } = this.session.snapshot.state
    const at = encounter?.positions[id]
    if (!at) return null
    const half = this.#read((w) => space.sideOf(w, id)) / 2
    const height = space.heightOf(encounter.map, at)
    return { x: at.x + half, y: at.y + half, ...(height ? { height } : {}) }
  }
  /** Whom the armed thing can be aimed at, otherwise the enemies on their feet. The nearest come first. */
  targets(): string[] {
    const { options, actor, armed } = this
    if (!options || !actor) return []
    const aim = this.aiming()
    const list = aim?.option.kind === 'creatures' ? aim.option.targets : armed?.kind === 'charge' || armed?.kind === 'trip' || armed?.kind === 'disarm' || armed?.kind === 'bull-rush' ? options[armed.kind] : null
    if (armed?.kind === 'delay') return delayTargets(this.session.snapshot.state)
    const ids = list ? list.filter((t) => t.problem === null).map((t) => t.target) : this.#read((w) => w.present().filter((id) => w.isUp(id) && !w.isAlly(actor, id)))
    const from = this.middleOf(actor)!
    const far = (id: string) => { const at = this.middleOf(id); return at ? Math.hypot(at.x - from.x, at.y - from.y) : Infinity }
    // What harms is offered enemies, what helps friends. The others only when nobody else is there.
    const action = aim && this.session.content.action(aim.id)
    const helps = action ? !action.attack && action.damage.length === 0 && action.shots === undefined && (!action.save || action.save.harmless) : false
    const meant = ids.filter((id) => this.#read((w) => id === actor || w.isAlly(actor, id)) === helps)
    // The pointer goes to those who lie there only if nobody stands.
    const all = meant.length > 0 ? meant : ids
    const up = helps ? [] : all.filter((id) => this.#read((w) => w.isUp(id)))
    return (up.length > 0 ? up : all).sort((a, b) => far(a) - far(b) || a.localeCompare(b))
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
    // Work that takes the whole turn leaves none for the way.
    if ((!strikes && (use!.cost === 'full-round' || use!.cost === '1-round')) || (problem !== 'too far away' && problem !== 'out of reach')) return { problem }
    const walk = options.moves.filter((m) => m.actions === 1).map((move) => ({ move, risk: this.risks(move.path).length })).sort((a, b) => a.risk - b.risk || a.move.cost - b.move.cost)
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
  intent(hit: Hit | null, stepping = false): Intent | null {
    const { options, actor, armed } = this
    if (!options || !actor || !hit) return null
    const aim = this.aiming()
    if (aim) {
      if (aim.option.kind === 'self') return { command: this.#commandFor(null, null)! }
      if (aim.option.kind === 'place') {
        const at = this.#aimAt(hit)
        return at ? { command: this.#commandFor(null, at)! } : null
      }
      if (!hit.actor) return null
      const target = aim.option.targets.find((t) => t.target === hit.actor)
      if (!target || target.problem) return { problem: target?.problem ?? 'cannot be a target' }
      const repeats = this.session.content.action(aim.id).shots !== undefined
      if (!repeats && this.chosen.includes(hit.actor)) return { problem: 'already chosen' }
      const all = [...this.chosen, hit.actor]
      return all.length >= aim.option.count ? { command: this.#commandFor(all, null)! } : { choose: hit.actor }
    }
    if (armed?.kind === 'delay') {
      if (!hit.actor) return null
      return this.targets().includes(hit.actor) ? { command: { type: 'delay', actor, after: hit.actor } } : { problem: 'does not act later this round' }
    }
    if (armed?.kind === 'thing') return this.#aimThing(armed.thing, hit, actor)
    const thing = hit.actor && hit.actor !== actor ? null : this.thingAt(hit)
    if (thing && !stepping && (armed === null || armed.kind === 'attack')) return this.#handle(thing, options, armed)
    const moving = armed?.kind === 'step' || (stepping && armed === null) ? 'step' : armed?.kind === 'withdraw' ? 'withdraw' : 'move'
    const enemy = hit.actor && hit.actor !== actor && !this.#read((w) => w.isAlly(actor, hit.actor!) || w.creature(hit.actor!).dead) ? hit.actor : null
    if (enemy && moving === 'move') {
      if (armed || this.#read((w) => w.isUp(enemy))) return this.#attack(enemy, options, armed)
      // Nobody strikes somebody who lies there by accident. It takes an attack that was chosen.
      return this.#moveTo(hit, options, 'move') ?? { problem: 'unconscious' }
    }
    if (armed && moving === 'move') return null
    if (moving !== 'step') return this.#moveTo(hit, options, moving)
    if (!hit.square) return null
    const { x, y } = hit.square
    const layer = this.#layerAt(hit, hit.square)
    const to = options.steps.find((s) => s.x === x && s.y === y && s.layer === layer)
    return to ? { command: { type: 'step', actor, to } } : { problem: 'not a 5-foot step' }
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
      const problem = list.find((t) => t.target === target)?.problem
      return problem === null ? { command: { type, actor, target } as AnyCommand } : { problem: problem ?? 'cannot be a target' }
    }
    if (armed?.kind === 'charge' || armed?.kind === 'trip' || armed?.kind === 'disarm' || armed?.kind === 'bull-rush') return from(options[armed.kind], armed.kind)
    if (armed?.kind === 'full-attack' || (options.fullAttack.running && options.fullAttack.problem === null && armed === null)) {
      if (options.fullAttack.problem) return { problem: options.fullAttack.problem }
      const index = this.#slotAgainst(target, options, armed?.kind === 'full-attack' ? armed.style : [])
      return index === null ? { problem: 'out of reach' } : { command: { type: 'full-attack', actor, target, style: armed?.kind === 'full-attack' ? armed.style : [], index: index.index } }
    }
    const choice = armed?.kind === 'attack' ? options.attacks.find((a) => a.weapon === armed.weapon && a.thrown === armed.thrown) : options.attacks.find((a) => !a.thrown)
    if (!choice) return null
    const problem = choice.problem ?? choice.targets.find((t) => t.target === target)?.problem ?? (choice.targets.some((t) => t.target === target) ? null : 'cannot be seen')
    const command = { type: 'attack', actor, target, weapon: choice.weapon, thrown: choice.thrown } as const
    if (!problem) return { command }
    const walk = choice.problem === null && !choice.ranged && !choice.thrown ? this.#walkTo(target, choice.weapon, options) : null
    if (walk) return { command: { type: 'move', actor, path: walk.path }, then: command }
    const charge = options.charge.find((t) => t.target === target)
    return { problem: charge && charge.problem === null ? `${problem}, but a charge would do it` : problem }
  }
  /** The best square one move away from which this weapon reaches: few risks first, then few steps. */
  #walkTo(target: string, weapon: string, options: Options): Options['moves'][number] | null {
    const known = this.#known()
    const key = `${target} ${weapon}`
    const old = known.walks.get(key)
    if (old !== undefined) return old
    const best = options.moves.filter((m) => m.actions === 1).map((move) => ({ move, risk: this.risks(move.path).length }))
      .sort((a, b) => a.risk - b.risk || a.move.cost - b.move.cost)
      .find(({ move }) => look(this.#standingAt(move.at), this.session.content, (w) => canReach(w, options.actor, target, weapon) === null))?.move ?? null
    known.walks.set(key, best)
    return best
  }
  #standingAt(at: Point): GameState {
    const { state } = this.session.snapshot
    return { ...state, encounter: { ...state.encounter!, positions: { ...state.encounter!.positions, [this.actor!]: at } } }
  }
  /** The next attack of a full attack that can reach this target. */
  #slotAgainst(target: string, options: Options, style: string[]): { index: number; slot: AttackSlot } | null {
    return this.#read((w) => {
      const slots = options.fullAttack.running ? options.fullAttack.slots : slotsOf(w, options.actor, style)
      const index = slots.findIndex((slot) => reaches(w, options.actor, target, slot.weapon))
      return index < 0 ? null : { index, slot: slots[index]! }
    })
  }
  click(hit: Hit | null, stepping = false): void {
    const intent = this.intent(hit, stepping)
    if (!intent) return
    if ('choose' in intent) {
      this.chosen = [...this.chosen, intent.choose]
      return this.#changed()
    }
    if ('problem' in intent) return
    if ('arm' in intent) return this.arm(intent.arm)
    const keep = intent.command.type === 'full-attack' ? this.armed : null
    this.chosen = []
    this.armed = keep
    this.#next = intent.then ? { actor: this.actor!, command: intent.then } : null
    void this.session.order(intent.command)
  }

  // ---- what to show ----

  overlays(stepping = false): Overlays {
    const { state, shown } = this.session.snapshot
    const zones = Object.values(shown.zones).flatMap((zone) => zone.squares)
    const found = Object.values(shown.secrets).filter((s) => s.found !== null).map((s) => space.keyOf(s.at))
    const { options, actor, armed, hit, raised } = this
    // Large blows from afar show where they will strike.
    const danger = this.work.flatMap((work) => work.squares)
    const current = shown.encounter && shown.encounter.winner === null ? currentActor(shown.encounter) : null
    if (!options || !actor) return { active: current, squares: { zone: zones, found, danger }, raised }
    const squares: NonNullable<Overlays['squares']> = { zone: zones, found, danger }
    const result: Overlays = { active: actor, squares, marked: [], raised }
    const intent = this.intent(hit, stepping)
    const aim = this.aiming()
    if (aim) {
      if (aim.option.kind === 'creatures') result.marked = [...this.chosen, ...(this.chosen.length < aim.option.count ? aim.option.targets.filter((t) => t.problem === null).map((t) => t.target) : [])]
      else {
        const at = aim.option.kind === 'self' ? state.encounter!.positions[actor]! : this.#aimAt(hit)
        const area = at ? this.#read((w) => areaPreview(w, actor, aim.id, aim.casterLevel, at)) : []
        squares.area = area.map(space.keyOf)
        result.marked = this.#read((w) => this.inside(w, area))
      }
      return result
    }
    if (armed?.kind === 'delay') return { ...result, marked: this.targets() }
    const steppingNow = armed?.kind === 'step' || (stepping && armed === null)
    if (steppingNow) squares.reach = options.steps.map(space.keyOf)
    else if (armed === null || armed.kind === 'withdraw') {
      squares.reach = options.moves.filter((m) => m.actions === 1).map((m) => space.keyOf(m.at))
      squares.far = options.moves.filter((m) => m.actions > 1).map((m) => space.keyOf(m.at))
    }
    if (intent && 'command' in intent) {
      const thing = this.#thingOf(intent.then ?? intent.command)
      if (thing) {
        const area = this.#areaOfThing(thing.key, thing.strikes, 'at' in intent.command ? (intent.command.at as Point) : undefined)
        squares.area = area.map(space.keyOf)
        squares.target = state.encounter!.fixtures[thing.key]!.squares
        if (area.length > 0) result.marked = this.#read((w) => this.inside(w, area))
      }
      const { command } = intent
      if ('path' in command || 'to' in command) {
        const path = ('path' in command ? command.path : [command.to]) as Point[]
        const half = this.#read((w) => space.sideOf(w, actor)) / 2
        result.path = path.map((p) => ({ x: p.x + half, y: p.y + half, height: space.heightOf(state.encounter!.map, p) }))
        if (command.type === 'move') result.risky = this.risks(path)
        const end = path.at(-1)!
        squares.hover = this.#read((w) => space.squaresAt(space.map(w), end, space.sideOf(w, actor))).map(space.keyOf)
      }
      const target = intent.then?.target ?? ('target' in command ? command.target : undefined)
      if (target) result.marked = [String(target)]
    }
    return result
  }
  /** Steps of a path that leave a square an enemy threatens. */
  risks(path: Point[]): number[] {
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
  hint(stepping = false): Hint | null {
    const { hit, options, actor } = this
    if (!hit) return null
    const secret = !hit.actor && !this.armed && hit.square ? Object.values(this.session.snapshot.shown.secrets).find((s) => s.found !== null && s.at.x === hit.square!.x && s.at.y === hit.square!.y) : undefined
    if (secret) return { title: secret.name, lines: secret.text ? [secret.text] : [], sums: [] }
    if (!options || !actor) return null
    const intent = this.intent(hit, stepping)
    const { state } = this.session.snapshot
    const name = (id: string) => state.creatures[id]!.name
    if (!intent) return hit.actor ? { title: name(hit.actor), lines: [], sums: [] } : null
    const aim = this.aiming()
    const pointed = this.armed?.kind === 'thing' ? null : this.thingAt(hit)
    if ('problem' in intent && pointed && !hit.actor) return { title: pointed.name, lines: [], problem: intent.problem, sums: [] }
    if ('arm' in intent) return this.#thingHint({ key: pointed!.thing, strikes: false }, actor)
    if ('problem' in intent) return hit.actor || aim ? { title: hit.actor ? name(hit.actor) : aim!.option.name, lines: [], problem: intent.problem, sums: [] } : null
    if (aim) {
      const { option } = aim
      const spell = 'dc' in option ? option : null
      const action = this.session.content.action(aim.id)
      const { save, attack } = action
      const touch = attack && hit.actor && option.kind === 'creatures' ? this.#read((w) => previewTouch(w, { actor, action }, hit.actor!, tagsOf(action))) : null
      const lines = [
        ...(option.count > 1 && option.kind === 'creatures' ? [`Target ${this.chosen.length + 1} of ${option.count}`] : []),
        ...(spell && save && !save.harmless ? [`${{ fort: 'Fortitude', ref: 'Reflex', will: 'Will' }[save.type]} DC ${spell.dc} ${{ negates: 'negates', half: 'for half', partial: 'partly' }[save.effect]}`] : []),
        ...(touch ? [`Touch attack ${signed(touch.roll.bonus)} against AC ${touch.roll.goal}`] : attack ? ['Touch attack'] : []),
        ...(touch && touch.missChance > 0 ? [`${touch.missChance}% to strike past`] : []),
        ...('chance' in option && option.chance !== null ? [`${option.chance}% to make it work`] : []),
        ...(spell && 'failure' in spell && spell.failure > 0 ? [`${spell.failure}% to fail in this armor`] : []),
      ]
      if (option.kind !== 'creatures') {
        const area = option.kind === 'self' ? state.encounter!.positions[actor]! : this.#aimAt(hit)
        const caught = area ? this.#read((w) => this.inside(w, areaPreview(w, actor, aim.id, aim.casterLevel, area))) : []
        if (caught.length > 0) lines.push(caught.map(name).join(', '))
      }
      const title = hit.actor && option.kind === 'creatures' ? `${option.name}: ${name(hit.actor)}` : option.name
      if (!touch) return { title, lines, sums: [] }
      const { roll, missChance } = touch
      return { title, lines, chance: Math.round((goodFaces(facesOf(roll)) / 20) * (100 - missChance)), coats: coats(touch.attack.parts, roll), sums: [{ title: `Attack ${signed(roll.bonus)}`, parts: touch.attack.parts }, { title: `Touch AC ${roll.goal}`, parts: touch.ac.parts }] }
    }
    if (!('command' in intent)) return null
    const { command } = intent
    if (command.type === 'delay') return { title: `Act after ${name(command.after)}`, lines: ['Ends this turn for now'], sums: [] }
    const thing = this.#thingOf(intent.then ?? command)
    if (thing && command.type !== 'move') return this.#thingHint(thing, actor)
    if (intent.then && command.type === 'move') {
      const path = command.path as Point[]
      const hint = thing ? this.#thingHint(thing, actor) : this.#attackHint(intent.then as AnyCommand & { target: string }, options, this.#standingAt(path.at(-1)!))
      hint.lines.unshift(`Walks ${options.moves.find((m) => m.path === command.path)?.cost ?? ''} feet first`, ...(this.risks(path).length > 0 ? ['Allows an attack of opportunity'] : []))
      return hint
    }
    if (command.type === 'attack' || command.type === 'full-attack') return this.#attackHint(command as AnyCommand & { target: string }, options)
    if ('target' in command && command.target) {
      const title = { charge: 'Charge', trip: 'Trip', disarm: 'Disarm', 'bull-rush': 'Bull rush' }[command.type as 'charge'] ?? command.type
      const { type, target } = command
      if (type !== 'trip' && type !== 'disarm' && type !== 'bull-rush') return { title: `${title}: ${name(target)}`, lines: [], sums: [] }
      const { roll, parts, goalParts } = this.#read((w) => maneuverRoll(w, actor, target, type))
      return {
        title: `${title}: ${name(target)}`, chance: goodFaces(facesOf(roll)) * 5, coats: coats(parts, roll), lines: [`${signed(roll.bonus)} against CMD ${roll.goal}`],
        sums: [{ title: `Maneuver ${signed(roll.bonus)}`, parts }, { title: `CMD ${roll.goal}`, parts: goalParts }],
      }
    }
    if (command.type === 'move' || command.type === 'withdraw') {
      const move = options.moves.find((m) => m.path === command.path)
      const from = this.session.snapshot.state.encounter!.positions[command.actor]!
      const feet = lengthOf(from, command.path as Point[])
      const risky = command.type === 'move' && this.risks(command.path as Point[]).length > 0
      return { title: `${command.type === 'move' ? 'Move' : 'Withdraw'} ${feet} feet`, lines: [...(move && move.cost > feet ? [`Difficult ground: takes ${move.cost} feet of movement`] : []), ...(move && move.actions > 1 ? ['Uses the standard action too'] : []), ...(risky ? ['Allows an attack of opportunity'] : [])], sums: [] }
    }
    return { title: '5-foot step', lines: [], sums: [] }
  }
  #attackHint(command: AnyCommand & { target: string }, options: Options, state = this.session.snapshot.state): Hint {
    return look(state, this.session.content, (w) => {
      const { actor } = options
      const full = command.type === 'full-attack' ? this.#slotAgainst(command.target, options, ('style' in command ? command.style : []) ?? []) : null
      const thrown = command.type === 'attack' && command.thrown === true
      const slot = full?.slot ?? { weapon: (command.type === 'attack' ? command.weapon : undefined) ?? mainWeapon(w, actor), label: 'attack', penalty: 0, offHand: false }
      const preview = previewAttack(w, { attacker: actor, target: command.target, slot, thrown, tags: full ? ['full-attack'] : [] })
      const p = profile(w, actor, slot.weapon, { thrown, offHand: slot.offHand })
      const damage = w.stat(actor, 'damage.weapon', { tags: preview.tags, target: command.target, weapon: slot.weapon, ability: p.ability, strength: p.strength })
      const low = threatLow(w, actor, p, { tags: preview.tags, target: command.target, weapon: slot.weapon })
      return {
        title: `${p.name}: ${w.name(command.target)}`, chance: hitChance(w, preview, actor),
        coats: coats(preview.parts, attackRoll(w, preview, actor, { tags: preview.tags, target: command.target, weapon: slot.weapon, ability: p.ability, strength: p.strength })),
        lines: [
          `${signed(preview.bonus)} against AC ${preview.ac}`, `${p.dice}${damage.total ? ` ${signed(damage.total)}` : ''} damage, ${low < 20 ? `${low}–20` : '20'}/×${p.crit[1]}`,
          ...(preview.missChance > 0 ? [`${preview.missChance}% to strike past`] : []),
          ...(full ? [`${options.fullAttack.running ? options.fullAttack.slots.length : slotsOf(w, actor, ('style' in command ? command.style : []) ?? []).length} attacks${options.fullAttack.running ? ' left' : ''}`] : []),
        ],
        sums: [{ title: `Attack ${signed(preview.bonus)}`, parts: preview.parts }, { title: `AC ${preview.ac}`, parts: preview.acParts }],
      }
    })
  }
}
/** The grid intersection closest to the pointer. */
const corner = (hit: Hit | null) => (hit?.point ? { x: Math.round(hit.point.x), y: Math.round(hit.point.y) } : null)
const slotsOf = (w: World, id: string, style: string[]): AttackSlot[] => fullAttack(w, id, style)
const reaches = (w: World, id: string, target: string, weapon: string): boolean => canReach(w, id, target, weapon) === null
