// What a creature can do right now, and why the rest isn't possible. The interface and the AI both live from this.
import { actionsOf, aimProblem, areaOf, castable, costOf, isLocked, maxTargets, needProblem, rangeOf, spellFailure, switchesOff, targetProblem, type CastOption } from './actions.ts'
import { spellbooks } from './build.ts'
import * as combat from './combat.ts'
import { chargeFeet } from './combat.ts'
import { atHand } from './containers.ts'
import { aidNeed, aidProblem, previewAid } from './aid.ts'
import { facesOf, goodFaces } from './faces.ts'
import { chargesOf, deviceCost, deviceOf, deviceProblem, hurdleOf } from './devices.ts'
import { begunWalk, chargeCost, chargeHurdle, COMMANDS, costProblem, moveSpeed, rushProblem, standUpCost, tripProblem } from './commands.ts'
import { BROKEN, fixturesFor, operateProblem, pendingWork, smashChance, smashProblem, type Work } from './fixtures.ts'
import { avoided, edgesAt, harmfulSquares } from './harm.ts'
import type { Cost } from './schema.ts'
import * as space from './space.ts'
import type { AttackSlot, Point, Turn } from './state.ts'
import type { World } from './world.ts'

export interface TargetOption {
  target: string
  problem: string | null
  /** Percent; null where nothing is rolled for it. */
  chance: number | null
}
export interface AttackOption {
  weapon: string
  name: string
  ranged: boolean
  thrown: boolean
  problem: string | null
  targets: TargetOption[]
  /** What takes its place, and against whom. */
  instead: { name: string; against: string[] }[]
}
export interface AimedOption {
  id: string
  name: string
  text: string
  cost: Cost
  problem: string | null
  kind: 'self' | 'creatures' | 'place'
  /** How many creatures may be chosen. */
  count: number
  range: number
  targets: TargetOption[]
  toggled: boolean | null
  /** Switched on until somebody switches it off, and not only for this round. */
  locked: boolean
  uses: number | null
}
/** `charges` says how often it can still be used, `held` how many of them there are. `chance`: in percent, if it takes a check to make it work. */
export interface DeviceOption extends AimedOption { item: string; base: string; charges: number | null; held: number; chance: number | null; casterLevel: number; dc: number }
export interface SpellOption extends AimedOption, CastOption { failure: number }
/** `actions`: 0 is a 5-foot step. `harmful`: it leads through something bad for them, or ends in it. */
export interface MoveOption { at: Point; path: Point[]; cost: number; actions: number; provokes: boolean; harmful: boolean }
export interface Options {
  actor: string
  turn: Turn
  /** Squares reachable with the move actions that are left; `actions` says how many each needs. */
  moves: MoveOption[]
  /** Quicker ways to some of these squares, through something bad: what takes both actions around it takes one through it. */
  shortcuts: MoveOption[]
  steps: Point[]
  attacks: AttackOption[]
  /** The full attack as it would be, or what is left of the running one. */
  fullAttack: { problem: string | null; slots: AttackSlot[]; targets: string[]; running: boolean }
  styles: { id: string; name: string }[]
  /** Why a maneuver cannot be used now, whoever it would be for. The lists below say it for each enemy. */
  hurdles: Record<'charge' | 'trip' | 'disarm' | 'bull-rush', string | null>
  charge: TargetOption[]
  /** The whole turn, or the only action somebody has. */
  chargeCost: Cost
  /** How far that goes, in feet. */
  chargeFeet: number
  trip: TargetOption[]
  disarm: TargetOption[]
  'bull-rush': TargetOption[]
  actions: AimedOption[]
  spells: SpellOption[]
  /** Things that are used on oneself. */
  potions: { item: string; name: string; action: string; problem: string | null }[]
  /** Things that are aimed, such as scrolls and wands: one of each kind, the one that is nearest to being used up. */
  devices: DeviceOption[]
  /** On the ground, and awake: they could get up, now or later. */
  lies: boolean
  standUp: string | null
  standUpCost: Cost
  totalDefense: string | null
  /** Getting out of the fight: alone, or everybody together. */
  escape: string | null
  escapeAll: string | null
  search: string | null
  /** Things to use and to break. Null: it is possible from here. `chance` is for breaking, in percent. */
  things: { thing: string; name: string; state: string; operate: string | null; smash: string | null; chance: number | null; cost: Cost | null; aims: boolean }[]
  /** Working on something that takes rounds. */
  work: Work | null
}

export function optionsFor(w: World, actor: string): Options {
  const encounter = combat.fight(w)
  const turn = encounter.turns[actor]!
  const others = w.present().filter((id) => id !== actor && !w.creature(id).dead && combat.sees(w, actor, id))
  const enemies = others.filter((id) => !w.isAlly(actor, id))
  const attackProblem = w.rule(actor, 'can-attack') ? costProblem(w, actor, 'standard') : 'cannot attack now'

  const chanceOf = (target: string, slot: AttackSlot, thrown = false): number => combat.hitChance(w, combat.previewAttack(w, { attacker: actor, target, slot, thrown }), actor)
  const attacks = combat.weaponsOf(w, actor).flatMap((weapon): AttackOption[] => {
    const plain = combat.profile(w, actor, weapon)
    const instead = combat.naturals(w, actor).find((it) => it.ref === weapon)?.instead.map(({ attack }) => ({ name: attack.name, against: [attack.against!].flat() })) ?? []
    const throwable = plain.weapon?.melee && plain.weapon.range !== undefined
    return (throwable ? [false, true] : [false]).map((thrown) => ({
      weapon, name: plain.name, ranged: plain.ranged || thrown, thrown, problem: attackProblem, instead,
      targets: enemies.map((target) => {
        const problem = combat.canReach(w, actor, target, weapon, thrown)
        return { target, problem, chance: problem ? null : chanceOf(target, { weapon, label: 'attack', penalty: 0, offHand: false }, thrown) }
      }),
    }))
  })

  const running = turn.attacks.length > 0
  const slots = running ? turn.attacks : combat.fullAttack(w, actor)
  const fullProblem = !w.rule(actor, 'can-attack')
    ? 'cannot attack now'
    : running ? (turn.move >= 1 || turn.move === -1 ? null : 'has moved since the first attack') : (costProblem(w, actor, 'full-round') ?? (turn.moved ? 'has already moved' : null))

  const simple = (type: 'charge' | 'trip' | 'disarm' | 'bull-rush'): TargetOption[] => enemies.map((target) => {
    const problem = type === 'trip' || type === 'bull-rush' ? (attackProblem ?? (type === 'trip' ? tripProblem : rushProblem)(w, actor, target)) : COMMANDS[type].problem(w, { type, actor, target } as never)
    return { target, problem, chance: null }
  })

  const aimed = (id: string, casterLevel: number): AimedOption => {
    const action = w.content.action(id)
    const p = { actor, action, casterLevel }
    const off = switchesOff(w, actor, action)
    const kind = off ? 'self' : action.target.kind
    const cost = costOf(w, actor, action)
    const uses = action.uses ? Math.max(0, w.usesLeft(actor, action.uses)) : null
    const choosing = kind === 'creature' || kind === 'creatures' || (action.shots !== undefined && !off)
    return {
      id, name: action.name, text: action.text ?? '', cost, uses, count: maxTargets(w, p), range: rangeOf(w, p),
      problem: costProblem(w, actor, cost) ?? (uses !== null && uses < 1 && !off ? 'no uses left' : null) ?? (off ? null : needProblem(w, actor, action) ?? aidProblem(w, actor, action) ?? (kind === 'self' && w.state.encounter ? aimProblem(w, p, {}) : null)),
      kind: choosing ? 'creatures' : kind === 'self' || (kind === 'burst' && action.target.range === 0) ? 'self' : 'place',
      targets: choosing ? [actor, ...others].map((target) => ({ target, problem: targetProblem(w, p, target), chance: action.aid && aidNeed(w, action.aid, target) === null ? goodFaces(facesOf(previewAid(w, actor, action.aid, target).roll)) * 5 : null })) : [],
      toggled: action.toggle ? w.has(actor, action.toggle) : null,
      locked: action.toggle ? isLocked(w, actor, action.toggle) : false,
    }
  }
  const books = new Map(spellbooks(w, actor).map((book) => [book.id, book]))
  const spells = castable(w, actor).map((option): SpellOption => {
    const base = aimed(option.spell, option.casterLevel)
    return {
      ...base, ...option, failure: spellFailure(w, actor, books.get(option.book)!, w.content.action(option.spell)),
      problem: w.rule(actor, 'can-cast') ? (option.left < 1 ? 'no such spell left today' : base.problem) : 'cannot cast now',
    }
  })

  const things = atHand(w, actor).flatMap((item) => { const device = deviceOf(w, item.id); return device ? [{ item, device }] : [] })
  return {
    actor, turn, attacks, styles: combat.attackStyles(w, actor),
    fullAttack: { problem: fullProblem, slots, running, targets: enemies.filter((target) => slots.some((slot) => combat.canReach(w, actor, target, slot.weapon) === null)) },
    ...movement(w, actor, turn),
    hurdles: { charge: chargeHurdle(w, actor), trip: attackProblem, disarm: attackProblem, 'bull-rush': attackProblem },
    charge: simple('charge'), chargeCost: chargeCost(w, actor), chargeFeet: chargeFeet(w, actor), trip: simple('trip'), disarm: simple('disarm'), 'bull-rush': simple('bull-rush'),
    actions: actionsOf(w, actor).map((id) => aimed(id, w.stat(actor, 'level').total)),
    spells,
    potions: things.filter(({ device }) => !device.definition.aims).map(({ item, device }) => ({
      item: item.id, name: item.name ?? device.definition.name, action: device.action.id, problem: deviceProblem(w, actor, device) ?? costProblem(w, actor, 'standard'),
    })),
    devices: [...new Set(things.filter(({ device }) => device.definition.aims).map(({ item }) => item.base))].map((base): DeviceOption => {
      const same = things.filter(({ item }) => item.base === base).sort((a, b) => chargesOf(w, a.item.id) - chargesOf(w, b.item.id) || (a.item.id < b.item.id ? -1 : 1))
      const { item, device } = same[0]!
      const cost = deviceCost(w, actor, device)
      return {
        ...aimed(device.action.id, device.casterLevel), cost, problem: deviceProblem(w, actor, device) ?? costProblem(w, actor, cost), name: item.name ?? device.definition.name, item: item.id, base, held: same.length,
        charges: device.definition.charges === undefined ? null : chargesOf(w, item.id), chance: hurdleOf(w, actor, device)?.chance ?? null, casterLevel: device.casterLevel, dc: device.dc, uses: null,
      }
    }),
    lies: w.has(actor, 'feature.prone') && w.isUp(actor),
    standUp: w.has(actor, 'feature.prone') ? costProblem(w, actor, standUpCost(w, actor)) : 'is not on the ground',
    standUpCost: standUpCost(w, actor),
    totalDefense: costProblem(w, actor, 'standard'),
    escape: tooClose(w, actor, [actor]), escapeAll: tooClose(w, actor, w.present().filter((id) => w.isUp(id) && w.isOwn(id, actor))),
    search: COMMANDS.search.problem(w, { type: 'search', actor }),
    things: fixturesFor(w, actor).filter(([, thing]) => thing.state !== BROKEN).map(([thing, { name, state, use, breaks }]) => {
      const action = use?.action ? w.content.action(use.action) : null
      const aims = Boolean(action && !use?.at && action.target.kind !== 'self' && !(action.target.kind === 'burst' && action.target.range === 0))
      const weapon = combat.mainWeapon(w, actor)
      const smash = breaks ? (attackProblem ?? smashProblem(w, actor, thing, weapon, false)) : 'cannot be broken'
      // Where it is aimed is asked last. Without a place, only that is missing.
      const problem = operateProblem(w, { actor, thing })
      return {
        thing, name, state, aims, smash, chance: smash === null ? smashChance(w, actor, thing, weapon) : null, cost: use?.cost ?? null,
        operate: (aims && (problem === 'needs a place' || problem === 'needs a target') ? null : problem) ?? costProblem(w, actor, use!.cost),
      }
    }),
    work: pendingWork(w).find(({ who }) => who === actor) ?? null,
  }
}
/** Only where somebody can walk, for whoever needs nothing else: it is a small part of the work. */
export const movesOf = (w: World, actor: string): MoveOption[] => movement(w, actor, combat.fight(w).turns[actor]!).moves
function movement(w: World, actor: string, turn: Turn): Pick<Options, 'moves' | 'steps' | 'shortcuts'> {
  if (!w.rule(actor, 'can-move')) return { moves: [], steps: [], shortcuts: [] }
  const speed = moveSpeed(w, actor)
  const actions = turn.stepped && turn.onward === undefined ? 0 : Math.max(0, turn.move) + Math.max(0, turn.standard)
  const threatened = combat.threatenedSquares(w, actor)
  const start = combat.fight(w).positions[actor]!
  const bad = harmfulSquares(w, actor)
  const m = space.map(w)
  const side = space.sideOf(w, actor)
  const shut = avoided(w, actor, bad)
  const wary = w.rule(actor, 'provokes-by-moving') ? threatened : new Set<string>()
  const begun = begunWalk(turn)?.feet ?? 0
  const toMove = (r: space.Reached): MoveOption => ({ at: r.at, path: r.path, cost: r.cost - begun, actions: Math.ceil(r.cost / speed), provokes: r.threats > 0, harmful: r.harm > 0 || (bad.size > 0 && space.squaresAt(m, r.at, side).some((s) => bad.has(space.keyOf(s)))) || edgesAt(w, actor, r.at).length > 0 })
  const stops = (ways: Map<string, space.Reached>) => [...ways.values()].filter((r) => r.canStop && r.path.length > 0).map(toMove)
  const { ways, quick } = speed <= 0 || actions === 0 ? { ways: new Map<string, space.Reached>(), quick: null } : space.waysOf(w, actor, speed * actions, wary, shut, begunWalk(turn))
  const walks = stops(ways)
  const taking = new Map(walks.map((move) => [space.keyOf(move.at), move.actions]))
  const shortcuts = quick === null || quick === ways ? [] : stops(quick).filter((move) => move.actions < (taking.get(space.keyOf(move.at)) ?? 0))
  const steps = turn.stepped || turn.moved
    ? []
    : space.NEIGHBOURS.flatMap(([dx, dy]) => space.stepFrom(space.map(w), start, dx, dy) ?? []).filter((to) => COMMANDS.step.problem(w, { type: 'step', actor, to }) === null)
  // One square and nothing else is the step, and costs nothing.
  const single = new Map(steps.map((at) => [space.keyOf(at), toMove({ at, path: [at], cost: 5, threats: 0, harm: 0, canStop: true })]))
  const moves = [...walks.map((move) => { const step = single.get(space.keyOf(move.at)); single.delete(space.keyOf(move.at)); return step ? { ...step, actions: 0, harmful: step.harmful || move.harmful } : move }), ...[...single.values()].map((step) => ({ ...step, actions: 0 }))]
  return { moves, steps, shortcuts }
}
/** The squares an area would cover, for the preview under the pointer. */
export function areaPreview(w: World, actor: string, actionId: string, casterLevel: number, at: Point): Point[] {
  return areaOf(w, { actor, action: w.content.action(actionId), casterLevel }, at)
}

function tooClose(w: World, actor: string, leaving: string[]): string | null {
  for (const id of leaving) {
    if (combat.fight(w).positions[id]!.down) return `${w.name(id)} is down in a pit`
    const near = combat.escapeProblem(w, id)
    if (near) return `${w.name(near.by)} is too close${id === actor ? '' : ` to ${w.name(id)}`}: it takes ${near.feet} feet`
  }
  return null
}
