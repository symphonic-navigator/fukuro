// Everything a creature can be told to do in a fight. Each command first says whether it is possible.
import { z } from 'zod'
import { aidProblem } from './aid.ts'
import { actionsOf, aimProblem, begin, cast, castable, costOf, lose, needProblem, insteadOfAttack, switchesOff, useAction, type Aim } from './actions.ts'
import { equip, inSlot, removeItem, rest, slotsFor, unequip } from './build.ts'
import { stack, type CountedPart, type Part, type Total } from './bonus.ts'
import * as combat from './combat.ts'
import { isAtHand, placeFor } from './containers.ts'
import { deviceAimProblem, deviceCost, deviceOf, deviceProblem, useDevice } from './devices.ts'
import { LevelUpShape, levelProblem, levelUp } from './level.ts'
import { moveItem } from './owed.ts'
import { LONGEST_NAME } from './pets.ts'
import { RetrainShape, retrain, retrainProblem } from './retrain.ts'
import type { Content } from './content.ts'
import type { GameEvent } from './events.ts'
import { facesOf, type Roll } from './faces.ts'
import { operate, operateProblem, smash, smashProblem } from './fixtures.ts'
import { makeItem, makingProblem } from './crafting.ts'
import { copyProblem, copySpell, planProblem, prepare } from './prepare.ts'
import { type Cost, type Json, type Slot } from './schema.ts'
import { reactionsOf, READIED_ATTACK, settingsOf, useSettings, type Settings } from './reactions.ts'
import { search } from './secrets.ts'
import { disarmProblem, disarmTrap, setTrap, springTrap, trapAt } from './traps.ts'
import { breakPeace } from './sides.ts'
import { arrange, arrangeProblem, changesHands, handsOf, missingPieces, rememberSets, setsOf, undoesHands } from './sets.ts'
import * as space from './space.ts'
import { TRAP_STATES, BattleMapSchema, copyState, EnmitySchema, FixtureSchema, HandSetSchema, OUTCOMES, PointSchema, type Answer, type Command, type GameState, type Point, type Turn } from './state.ts'
import { QuestionSignal, Refusal, RuleError, World, type Question } from './world.ts'

export type Result =
  | { status: 'done'; state: GameState; events: GameEvent[] }
  /** `state` holds the open command; `preview` shows how things stand at the moment of the question. */
  | { status: 'question'; state: GameState; question: Question; preview: GameState; events: GameEvent[] }
  | { status: 'rejected'; reason: string }

interface CommandType<S extends z.ZodType> {
  doc: string
  schema: S
  /** Does it need to be the actor's turn? With 'fight' it does in a fight, and at any other time it is free. */
  turn: boolean | 'fight'
  problem(w: World, command: z.output<S>): string | null
  run(w: World, command: z.output<S>): void
}
const command = <S extends z.ZodType>(definition: CommandType<S>): CommandType<S> => definition

const actor = z.string()
const AimShape = { targets: z.array(z.string()).optional(), at: PointSchema.optional() }

const turnOf = (w: World, id: string): Turn => {
  const turn = combat.fight(w).turns[id]
  if (!turn) throw new RuleError(`${w.name(id)} has no turn yet`)
  return turn
}
/** Why the cost can't be paid, or null. A standard action can be used as a move action. */
/** What it costs somebody to get up from the ground. */
export const standUpCost = (w: World, id: string): Cost => (w.rule(id, 'stands-up-freely') ? 'free' : 'move')
export function costProblem(w: World, id: string, cost: Cost): string | null {
  // Between fights there is time enough.
  if (!w.state.encounter) return w.isUp(id) && w.rule(id, 'can-act') ? null : 'cannot act now'
  const turn = turnOf(w, id)
  if (turn.attacks.length > 0 && turn.standard < 1 && cost === 'standard') return 'the standard action is used'
  switch (cost) {
    case 'free': return null
    case 'swift':
    case 'immediate': return turn.swift >= 1 ? null : 'the swift action is used'
    case 'move': return turn.move >= 1 || turn.standard >= 1 ? null : turn.single ? 'only one action in this turn' : 'no move action left'
    case 'standard': return turn.standard >= 1 ? null : turn.single ? 'only one action in this turn' : 'the standard action is used'
    case '1-round':
    case 'full-round': return turn.standard >= 1 && turn.move >= 1 ? null : 'needs a whole turn'
  }
}
/** Exertion at 0 hit points hurts, but only once the deed is done, and not if the deed has healed its doer. */
function strain(w: World): void {
  for (const id of w.run.strained) {
    if (!w.isUp(id) || !w.has(id, 'feature.disabled')) continue
    w.creature(id).damage++
    w.log({ type: 'note', who: id, feature: 'feature.disabled', text: 'costs 1 hit point', data: {} })
    w.checkDown(id, id, null)
  }
}
export function pay(w: World, id: string, asked: Cost): void {
  const cost = asked === '1-round' ? 'full-round' : asked
  const tires = cost === 'standard' || cost === 'full-round'
  if (tires && w.has(id, 'feature.disabled')) w.run.strained.add(id)
  if (!w.state.encounter) return
  const turn = turnOf(w, id)
  if (cost === 'swift' || cost === 'immediate') turn.swift--
  if (cost === 'move') turn.move >= 1 ? turn.move-- : turn.standard--
  if (tires) turn.standard--
  if (cost === 'full-round') turn.move--
  if (cost !== 'free' && cost !== 'swift' && cost !== 'immediate') {
    combat.finishAttacks(w, id)
    turn.attacks = []
  }
}
const free = (w: World, id: string, rule: 'can-attack' | 'can-cast' | 'can-move'): string | null =>
  w.rule(id, rule) ? null : { 'can-attack': 'cannot attack now', 'can-cast': 'cannot cast now', 'can-move': 'cannot move now' }[rule]
/** A charge takes the whole turn. Whoever has only one action spends that one. */
export const chargeCost = (w: World, id: string): Cost => (combat.isShort(w, id) ? 'standard' : 'full-round')
/** Why somebody cannot charge now, whoever it would be. */
export const chargeHurdle = (w: World, id: string): string | null => firstProblem(
  free(w, id, 'can-move'), free(w, id, 'can-attack'), w.rule(id, 'can-charge') ? null : 'cannot charge now', costProblem(w, id, chargeCost(w, id)), w.state.encounter && turnOf(w, id).moved ? 'has already moved' : null, turnOf(w, id).stepped ? 'has already taken a 5-foot step' : null, w.rule(id, 'prone') ? 'is lying on the ground' : null,
  () => (combat.profile(w, id, combat.mainWeapon(w, id)).ranged ? 'needs a melee weapon' : null),
)
const firstProblem = (...problems: (string | null | (() => string | null))[]): string | null => {
  for (const problem of problems) {
    const result = typeof problem === 'function' ? problem() : problem
    if (result) return result
  }
  return null
}
const owns = (w: World, id: string, item: string): string | null => {
  return w.state.items[item] && isAtHand(w, id, w.itemState(item)) ? null : 'does not have this item'
}
const inHands = (w: World, slot: Slot): string | null => (w.content.slots.some((it) => it.quick && it.id === `slot.${slot}`) ? null : 'takes too long in a fight')
const attackShape = { target: z.string(), weapon: z.string().optional(), thrown: z.boolean().default(false) }

/** What comes before a blow: whoever has waited for it, and the attacks it provokes. False: nothing comes of it any more. */
function begins(w: World, id: string, target: string, weapon: string, thrown = false): boolean {
  combat.triggerReady(w, 'enemy-attacks', id)
  if (!w.isUp(id) || !w.rule(id, 'can-act')) return false
  const p = combat.profile(w, id, weapon, { thrown })
  if (p.ranged && w.rule(id, 'provokes-by-shooting', { tags: p.tags })) combat.provoke(w, id, 'shooting')
  if (weapon === 'unarmed' && !w.rule(id, 'unarmed-threatens')) combat.provoke(w, id, 'maneuver', { only: target })
  if (!w.isUp(id)) return false
  breakPeace(w, id, target)
  return true
}
function strike(w: World, id: string, target: string, slot: combat.AttackOptions['slot'], options: { thrown?: boolean; tags?: string[] } = {}): void {
  const p = combat.profile(w, id, slot.weapon, { thrown: options.thrown ?? false })
  if (!begins(w, id, target, slot.weapon, options.thrown)) return
  combat.resolveAttack(w, { attacker: id, target, slot, ...options })
  if (options.thrown && w.state.items[slot.weapon]) {
    const at = combat.fight(w).positions[target]
    rememberSets(w, id)
    moveItem(w, slot.weapon, { at: 'ground', point: at ? { ...at } : null })
    w.log({ type: 'item', item: slot.weapon, creature: id, change: 'dropped' })
  }
  // Loaded weapons take their time.
  const load = p.weapon?.load
  if (load && load !== 'none' && !w.rule(id, 'loads-freely')) {
    const turn = turnOf(w, id)
    turn.attacks = []
    turn.move = Math.max(0, turn.move - 1)
  }
}

/** A combat maneuver before the roll. */
export function previewManeuver(w: World, id: string, target: string, kind: string, more: string[] = []): { cmb: Total; cmd: Total } {
  const tags = [kind, 'maneuver', ...more]
  return { cmb: w.stat(id, 'cmb', { tags, target }), cmd: w.stat(target, 'cmd', { tags: [...tags, ...(combat.losesDex(w, target, id) ? ['flat-footed'] : [])], target: id }) }
}
/** Without a weapon in hand it is harder to take one away. */
const disarmBonus = (w: World, id: string): number => { const weapon = combat.mainWeapon(w, id); return weapon === 'unarmed' || weapon.startsWith('natural') ? -4 : 0 }
/** What the die has to do for a trip or for disarming somebody. */
export function maneuverRoll(w: World, id: string, target: string, kind: 'trip' | 'disarm' | 'bull-rush', more: string[] = []): { roll: Roll; parts: CountedPart[]; goalParts: CountedPart[] } {
  const { cmb, cmd } = previewManeuver(w, id, target, kind, more)
  const extra = kind === 'disarm' ? disarmBonus(w, id) : 0
  return { roll: { goal: cmd.total, bonus: cmb.total + extra }, parts: stack([...cmb.parts, ...(extra ? [{ value: extra, type: 'untyped' as const, label: 'no weapon in hand', source: 'situation' }] : [])]).parts, goalParts: cmd.parts }
}
export function maneuver(w: World, id: string, target: string, kind: string, options: { provokes?: boolean; bonus?: number; tags?: string[] } = {}): { success: boolean; margin: number } {
  breakPeace(w, id, target)
  let hurt = 0
  if (options.provokes !== false && w.rule(id, 'provokes-by-maneuver', { tags: [kind] })) {
    const before = w.run.events.length
    combat.provoke(w, id, 'maneuver', { only: target })
    if (!w.isUp(id)) return { success: false, margin: -99 }
    // What the target does to them in between makes it that much harder.
    for (const e of w.run.events.slice(before)) if (e.type === 'damage' && e.source === target && e.target === id) hurt += e.amount
  }
  const tags = [kind, 'maneuver', ...(options.tags ?? [])]
  const { cmb, cmd } = previewManeuver(w, id, target, kind, options.tags)
  const before = w.emit('maneuver.before', { actor: id, target, maneuver: kind, bonus: options.bonus ?? 0 })
  const extra = before.bonus - hurt
  const roll = w.d20(id, kind, tags)
  const total = roll.natural + cmb.total + extra + roll.bonus
  const success = roll.natural === 20 || (roll.natural !== 1 && total >= cmd.total)
  const after = w.emit('maneuver.after', { actor: id, target, maneuver: kind, success, margin: total - cmd.total })
  const situation: Part[] = [
    ...(before.bonus ? [{ value: before.bonus, type: 'untyped', label: 'situation', source: 'situation' } as const] : []),
    ...(hurt ? [{ value: -hurt, type: 'untyped', label: `hit by ${w.name(target)}`, source: 'hurt' } as const] : []),
  ]
  w.log({ type: 'check', actor: id, target, check: kind, natural: roll.natural, bonus: cmb.total + extra + roll.bonus, total, dc: cmd.total, success: after.success, parts: stack([...cmb.parts, ...situation]).parts, faces: facesOf({ goal: cmd.total, bonus: cmb.total + extra + roll.bonus }) })
  return { success: after.success, margin: after.margin }
}
export function knockProne(w: World, target: string, source: string): boolean {
  return w.applyFeature(target, 'feature.prone', { source }) !== null
}
export function tripProblem(w: World, id: string, target: string): string | null {
  if (w.isOwn(id, target)) return 'only against enemies'
  if (w.rule(target, 'prone')) return 'already on the ground'
  if (w.rule(target, 'immune.trip')) return 'cannot be tripped'
  if (space.sideOf(w, target) > space.sideOf(w, id) + 1) return 'too big'
  return combat.canReach(w, id, target, combat.mainWeapon(w, id))
}

const tooBig = (w: World, id: string, target: string): boolean => space.sideOf(w, target) > space.sideOf(w, id) + 1
export function rushProblem(w: World, id: string, target: string): string | null {
  if (w.isOwn(id, target)) return 'only against enemies'
  if (tooBig(w, id, target)) return 'too big'
  return combat.canReach(w, id, target, combat.mainWeapon(w, id))
}
/** Pushes somebody straight back if the roll says so: 5 feet, and 5 more for every 5 above their defense. */
export function bullRush(w: World, id: string, target: string, options: { provokes?: boolean; tags?: string[] } = {}): void {
  const { success, margin } = maneuver(w, id, target, 'bull-rush', options)
  if (success) combat.push(w, target, id, 1 + Math.max(0, Math.floor(margin / 5)))
}
/** Would leaving the square they stand on give somebody a chance to strike? */
const provokesFrom = (w: World, id: string): boolean => {
  if (!w.rule(id, 'provokes-by-moving')) return false
  const threatened = combat.threatenedSquares(w, id)
  return space.squaresOf(w, id).some((p) => threatened.has(space.keyOf(p)))
}
const leaving = (w: World, c: { actor: string; all: boolean }): string[] =>
  (c.all ? combat.fight(w).order.map((e) => e.creature).filter((id) => w.isUp(id) && w.isOwn(id, c.actor)) : [c.actor])

/** A walk right after a 5-foot step begins with the 5 feet of the step. */
export const begunWalk = (turn: Turn): space.Begun | undefined => (turn.onward === undefined ? undefined : { feet: 5, odd: turn.onward })
/** One square and nothing else is a 5-foot step, wherever one is possible. */
const isStep = (w: World, c: { actor: string; path: Point[] }): boolean => c.path.length === 1 && COMMANDS.step.problem(w, { type: 'step', actor: c.actor, to: c.path[0]! }) === null

export const COMMANDS = {
  move: command({
    doc: 'Walk along a path of neighbouring squares. Uses one or two move actions. A single square is a 5-foot step, if one is possible: see `step`.',
    schema: z.strictObject({ type: z.literal('move'), actor, path: z.array(PointSchema).min(1) }),
    turn: true,
    problem(w, c) {
      if (isStep(w, c)) return null
      const turn = turnOf(w, c.actor)
      const cost = space.pathCost(w, c.actor, c.path, begunWalk(turn))
      const speed = moveSpeed(w, c.actor)
      return firstProblem(
        free(w, c.actor, 'can-move'),
        turn.stepped && turn.onward === undefined ? 'has already taken a 5-foot step' : null,
        cost === null ? 'the path is blocked' : null,
        speed <= 0 ? 'cannot move' : null,
        () => (Math.ceil(cost! / speed) > turn.move + turn.standard ? 'too far' : null),
        () => (space.fits(w, c.actor, c.path.at(-1)!) ? null : 'the square is taken'),
      )
    },
    run(w, c) {
      if (isStep(w, c)) return COMMANDS.step.run(w, { type: 'step', actor: c.actor, to: c.path[0]! })
      const turn = turnOf(w, c.actor)
      const speed = moveSpeed(w, c.actor)
      const actions = Math.ceil(space.pathCost(w, c.actor, c.path, begunWalk(turn))! / speed)
      for (let i = 0; i < actions; i++) pay(w, c.actor, 'move')
      delete turn.onward
      Object.assign(turn, { moved: true, stepped: false })
      if (!combat.walk(w, c.actor, c.path, 'move')) settle(w, c.actor)
    },
  }),
  step: command({
    doc: 'A 5-foot step: one square without provoking, if nothing else moves you this turn. If nobody could have struck anyway, the walk can go on right after it, and the step was its first 5 feet.',
    schema: z.strictObject({ type: z.literal('step'), actor, to: PointSchema }),
    turn: true,
    problem(w, c) {
      const turn = turnOf(w, c.actor)
      return firstProblem(
        free(w, c.actor, 'can-move'),
        turn.stepped ? 'has already taken a 5-foot step' : turn.moved ? 'has already moved' : null,
        w.rule(c.actor, 'prone') ? 'is lying on the ground' : null,
        w.stat(c.actor, 'speed').total < 10 ? 'is too slow for a step' : null,
        space.pathCost(w, c.actor, [c.to]) === null ? 'the square is blocked' : null,
        () => (space.pathCost(w, c.actor, [c.to])! > 5 ? 'difficult terrain' : null),
        () => (space.fits(w, c.actor, c.to) ? null : 'the square is taken'),
      )
    },
    run(w, c) {
      const turn = turnOf(w, c.actor)
      const from = combat.fight(w).positions[c.actor]!
      turn.stepped = true
      if (!provokesFrom(w, c.actor)) turn.onward = from.x !== c.to.x && from.y !== c.to.y ? 1 : 0
      if (!combat.walk(w, c.actor, [c.to], 'step')) delete turn.onward
    },
  }),
  'stand-up': command({
    doc: 'Get up from the ground. A move action that provokes, or a free one with the rule stands-up-freely.',
    schema: z.strictObject({ type: z.literal('stand-up'), actor }),
    turn: true,
    problem: (w, c) => firstProblem(w.has(c.actor, 'feature.prone') ? null : 'is not on the ground', () => costProblem(w, c.actor, standUpCost(w, c.actor))),
    run(w, c) {
      pay(w, c.actor, standUpCost(w, c.actor))
      combat.provoke(w, c.actor, 'standing-up')
      if (w.isUp(c.actor)) w.removeFeature(c.actor, 'feature.prone', 'stood up')
    },
  }),
  attack: command({
    doc: 'One attack as a standard action.',
    schema: z.strictObject({ type: z.literal('attack'), actor, ...attackShape }),
    turn: true,
    problem(w, c) {
      const weapon = c.weapon ?? combat.mainWeapon(w, c.actor)
      return firstProblem(
        free(w, c.actor, 'can-attack'), costProblem(w, c.actor, 'standard'),
        w.state.creatures[c.target] ? null : 'no such target', c.target === c.actor ? 'not against oneself' : null,
        () => (combat.weaponsOf(w, c.actor).includes(weapon) || weapon === 'unarmed' ? null : 'does not hold this weapon'),
        () => combat.canReach(w, c.actor, c.target, weapon, c.thrown),
      )
    },
    run(w, c) {
      const weapon = c.weapon ?? combat.mainWeapon(w, c.actor)
      pay(w, c.actor, 'standard')
      if (!insteadOfAttack(w, c.actor, c.target, weapon, c.thrown)) strike(w, c.actor, c.target, { weapon, label: 'attack', penalty: 0, offHand: false }, { thrown: c.thrown })
      else if (begins(w, c.actor, c.target, weapon)) {
        // Whoever waited for this blow may have changed who stands where.
        const action = insteadOfAttack(w, c.actor, c.target, weapon)
        if (action) useAction(w, c.actor, action, { targets: [c.target] })
        else combat.resolveAttack(w, { attacker: c.actor, target: c.target, slot: { weapon, label: 'attack', penalty: 0, offHand: false } })
      }
      turnOf(w, c.actor).hits = []
    },
  }),
  'full-attack': command({
    doc: 'The next attack of a full attack. The first one uses the standard action; from the second on the move action is gone too, so you can still change your mind after the first.',
    schema: z.strictObject({ type: z.literal('full-attack'), actor, target: z.string(), style: z.array(z.string()).default([]), index: z.number().int().min(0).default(0) }),
    turn: true,
    problem(w, c) {
      const turn = turnOf(w, c.actor)
      const running = turn.attacks.length > 0
      const attacks = running ? turn.attacks : combat.fullAttack(w, c.actor, c.style)
      const slot = attacks[c.index]
      return firstProblem(
        free(w, c.actor, 'can-attack'),
        running ? (turn.move >= 1 || turn.move === -1 ? null : 'has moved since the first attack') : costProblem(w, c.actor, 'full-round'),
        !running && turn.moved ? 'has already moved' : null,
        w.state.creatures[c.target] ? null : 'no such target', c.target === c.actor ? 'not against oneself' : null,
        slot ? null : 'no such attack left',
        () => combat.canReach(w, c.actor, c.target, slot!.weapon),
      )
    },
    run(w, c) {
      const turn = turnOf(w, c.actor)
      if (turn.attacks.length === 0) {
        const attacks = combat.fullAttack(w, c.actor, c.style)
        pay(w, c.actor, 'standard')
        turn.attacks = attacks
        turn.hits = []
      } else if (turn.move >= 1) turn.move = -1
      const [slot] = turn.attacks.splice(c.index, 1)
      strike(w, c.actor, c.target, slot!, { tags: ['full-attack'] })
      if (turn.attacks.length === 0) combat.finishAttacks(w, c.actor)
    },
  }),
  charge: command({
    doc: 'Run at least 10 feet in a straight line and attack with +2, at -2 to AC. Up to twice the speed, for the whole turn. Whoever has only one action, as in a surprise round, gets as far as their speed. With `push` it ends in a bull rush with +2 in place of the blow.',
    schema: z.strictObject({ type: z.literal('charge'), actor, target: z.string(), push: z.boolean().optional() }),
    turn: true,
    problem(w, c) {
      return firstProblem(
        chargeHurdle(w, c.actor),
        w.state.creatures[c.target] && !w.isOwn(c.actor, c.target) && !w.creature(c.target).dead ? null : 'no such enemy',
        () => (combat.sees(w, c.actor, c.target) ? null : 'cannot be seen'),
        () => { const path = combat.chargePath(w, c.actor, c.target); return typeof path === 'string' ? path : null },
        () => (c.push && tooBig(w, c.actor, c.target) ? 'too big' : null),
      )
    },
    run(w, c) {
      const path = combat.chargePath(w, c.actor, c.target)
      if (typeof path === 'string') return
      pay(w, c.actor, chargeCost(w, c.actor))
      turnOf(w, c.actor).moved = true
      w.applyFeature(c.actor, 'feature.charging', { source: c.actor, duration: { rounds: 1 } })
      if (!combat.walk(w, c.actor, path, 'charge')) return settle(w, c.actor)
      const weapon = combat.mainWeapon(w, c.actor)
      if (c.push) { if (rushProblem(w, c.actor, c.target) === null) bullRush(w, c.actor, c.target, { tags: ['charge'] }) }
      else if (combat.canReach(w, c.actor, c.target, weapon) === null) strike(w, c.actor, c.target, { weapon, label: 'charge', penalty: 0, offHand: false }, { tags: ['charge'] })
      turnOf(w, c.actor).hits = []
    },
  }),
  withdraw: command({
    doc: 'Leave a fight: up to twice the speed, and leaving the first square does not provoke.',
    schema: z.strictObject({ type: z.literal('withdraw'), actor, path: z.array(PointSchema).min(1) }),
    turn: true,
    problem(w, c) {
      const cost = space.pathCost(w, c.actor, c.path)
      return firstProblem(
        free(w, c.actor, 'can-move'), costProblem(w, c.actor, 'full-round'), turnOf(w, c.actor).stepped || turnOf(w, c.actor).moved ? 'has already moved' : null,
        w.rule(c.actor, 'prone') ? 'is lying on the ground' : null,
        cost === null ? 'the path is blocked' : cost > 2 * w.stat(c.actor, 'speed').total ? 'too far' : null,
        () => (space.fits(w, c.actor, c.path.at(-1)!) ? null : 'the square is taken'),
      )
    },
    run(w, c) {
      pay(w, c.actor, 'full-round')
      turnOf(w, c.actor).moved = true
      if (!combat.walk(w, c.actor, c.path, 'withdraw')) settle(w, c.actor)
    },
  }),
  'total-defense': command({
    doc: 'Only defend: +4 dodge bonus to AC until the next turn, no attacks of opportunity.',
    schema: z.strictObject({ type: z.literal('total-defense'), actor }),
    turn: true,
    problem: (w, c) => costProblem(w, c.actor, 'standard'),
    run(w, c) {
      pay(w, c.actor, 'standard')
      w.applyFeature(c.actor, 'feature.total-defense', { source: c.actor, duration: { rounds: 1 } })
    },
  }),
  trip: command({
    doc: 'Bring an enemy to the ground, instead of an attack.',
    schema: z.strictObject({ type: z.literal('trip'), actor, target: z.string() }),
    turn: true,
    problem: (w, c) => firstProblem(free(w, c.actor, 'can-attack'), costProblem(w, c.actor, 'standard'), w.state.creatures[c.target] ? null : 'no such target', () => tripProblem(w, c.actor, c.target)),
    run(w, c) {
      pay(w, c.actor, 'standard')
      const { success, margin } = maneuver(w, c.actor, c.target, 'trip')
      if (success) knockProne(w, c.target, c.actor)
      // A weapon made for tripping can be let go of in time.
      else if (margin <= -10 && margin > -99 && !combat.profile(w, c.actor, combat.mainWeapon(w, c.actor)).weapon?.trip) knockProne(w, c.actor, c.target)
    },
  }),
  disarm: command({
    doc: 'Strike the weapon from an enemy\'s hand, instead of an attack.',
    schema: z.strictObject({ type: z.literal('disarm'), actor, target: z.string() }),
    turn: true,
    problem: (w, c) => firstProblem(
      free(w, c.actor, 'can-attack'), costProblem(w, c.actor, 'standard'), w.state.creatures[c.target] && !w.isOwn(c.actor, c.target) ? null : 'no such enemy',
      () => (inSlot(w, c.target, 'main-hand') ? null : 'holds nothing'), () => combat.canReach(w, c.actor, c.target, combat.mainWeapon(w, c.actor)),
    ),
    run(w, c) {
      pay(w, c.actor, 'standard')
      const { success, margin } = maneuver(w, c.actor, c.target, 'disarm', { bonus: disarmBonus(w, c.actor) })
      const loser = success ? c.target : margin <= -10 && margin > -99 ? c.actor : null
      const item = loser ? inSlot(w, loser, 'main-hand') : undefined
      if (item && loser) dropItem(w, item.id, loser)
    },
  }),
  'bull-rush': command({
    doc: 'Push an enemy straight back, instead of an attack: 5 feet, and 5 more for every 5 above their defense. Over an edge they fall.',
    schema: z.strictObject({ type: z.literal('bull-rush'), actor, target: z.string() }),
    turn: true,
    problem: (w, c) => firstProblem(free(w, c.actor, 'can-attack'), costProblem(w, c.actor, 'standard'), w.state.creatures[c.target] ? null : 'no such target', () => rushProblem(w, c.actor, c.target)),
    run(w, c) {
      pay(w, c.actor, 'standard')
      bullRush(w, c.actor, c.target)
    },
  }),
  cast: command({
    doc: 'Cast a spell from a spellbook. Without a fight only what is meant for oneself or for friends. Casting defensively avoids attacks of opportunity but needs a concentration check.',
    schema: z.strictObject({ type: z.literal('cast'), actor, book: z.string(), spell: z.string(), level: z.number().int().min(0), defensive: z.boolean().default(false), ...AimShape }),
    turn: 'fight',
    problem(w, c) {
      const option = castable(w, c.actor).find((o) => o.book === c.book && o.spell === c.spell && o.level === c.level)
      if (!option) return 'does not have this spell ready'
      if (option.left < 1) return 'no such spell left today'
      const action = w.content.action(c.spell)
      return firstProblem(free(w, c.actor, 'can-cast'), costProblem(w, c.actor, costOf(w, c.actor, action)), aimProblem(w, { actor: c.actor, action, casterLevel: option.casterLevel }, c as Aim))
    },
    run(w, c) {
      pay(w, c.actor, costOf(w, c.actor, w.content.action(c.spell)))
      cast(w, c)
    },
  }),
  use: command({
    doc: 'Use a special action that comes from a feature. Without a fight only what is meant for oneself or for friends.',
    schema: z.strictObject({ type: z.literal('use'), actor, action: z.string(), /** For what is switched on and off: until the next turn, or until it is switched off. */ lasts: z.enum(['round', 'locked']).optional(), ...AimShape }),
    turn: 'fight',
    problem(w, c) {
      if (!actionsOf(w, c.actor).includes(c.action)) return 'does not have this ability'
      const action = w.content.action(c.action)
      const paid = costProblem(w, c.actor, costOf(w, c.actor, action))
      // Stopping needs nobody to aim at.
      if (paid || switchesOff(w, c.actor, action)) return paid
      return firstProblem(
        action.uses && w.usesLeft(c.actor, action.uses) < 1 ? 'no uses left' : null,
        needProblem(w, c.actor, action),
        aidProblem(w, c.actor, action),
        aimProblem(w, { actor: c.actor, action, casterLevel: w.stat(c.actor, 'level').total }, c as Aim),
      )
    },
    run(w, c) {
      const action = w.content.action(c.action)
      const off = switchesOff(w, c.actor, action)
      pay(w, c.actor, costOf(w, c.actor, action))
      if (action.uses && !off && !w.spend(c.actor, action.uses)) return
      if (action.provokes) combat.provoke(w, c.actor, action.aid ? 'opening' : 'casting')
      if (!w.isUp(c.actor)) return
      if (w.state.encounter && action.cost === '1-round') begin(w, c, action.rounds)
      else useAction(w, c.actor, action, c)
    },
  }),
  operate: command({
    doc: 'Use a thing on a neighbouring square: throw a lever, turn a wheel, load and shoot a catapult. What it costs and does stands with the thing.',
    schema: z.strictObject({ type: z.literal('operate'), actor, thing: z.string(), ...AimShape }),
    turn: true,
    problem: (w, c) => firstProblem(operateProblem(w, c as { actor: string; thing: string } & Aim), () => costProblem(w, c.actor, combat.fight(w).fixtures[c.thing]!.use!.cost)),
    run(w, c) {
      const { cost, action } = combat.fight(w).fixtures[c.thing]!.use!
      pay(w, c.actor, cost)
      if (cost === '1-round') begin(w, c, action ? w.content.action(action).rounds : 1)
      else operate(w, c as { actor: string; thing: string } & Aim)
    },
  }),
  smash: command({
    doc: 'Strike or shoot at a thing, as a standard action. Its hardness takes a part of the damage. What breaks may go off.',
    schema: z.strictObject({ type: z.literal('smash'), actor, thing: z.string(), weapon: z.string().optional(), thrown: z.boolean().default(false) }),
    turn: true,
    problem: (w, c) => firstProblem(free(w, c.actor, 'can-attack'), costProblem(w, c.actor, 'standard'), () => smashProblem(w, c.actor, c.thing, c.weapon ?? combat.mainWeapon(w, c.actor), c.thrown)),
    run(w, c) {
      const weapon = c.weapon ?? combat.mainWeapon(w, c.actor)
      pay(w, c.actor, 'standard')
      combat.triggerReady(w, 'enemy-attacks', c.actor)
      if (w.isUp(c.actor)) smash(w, c.actor, c.thing, weapon, c.thrown)
      if (c.thrown && w.state.items[weapon]) {
        moveItem(w, weapon, { at: 'ground', point: space.fromKey(combat.fight(w).fixtures[c.thing]!.squares[0]!) })
        w.log({ type: 'item', item: weapon, creature: c.actor, change: 'dropped' })
      }
    },
  }),
  'let-go': command({
    doc: 'Break off a work that takes rounds. The turn is free again, the work is lost.',
    schema: z.strictObject({ type: z.literal('let-go'), actor }),
    turn: true,
    problem: (w, c) => (combat.fight(w).casting[c.actor] ? null : 'is not at work on anything'),
    run(w, c) {
      const encounter = combat.fight(w)
      const before = encounter.turns[c.actor]!
      // In the turn in which it was begun the turn is spent.
      const fresh = Number((encounter.casting[c.actor] as { left?: number; of?: number }).left ?? 1) < Number((encounter.casting[c.actor] as { of?: number }).of ?? 1)
      lose(w, c.actor)
      if (fresh) encounter.turns[c.actor] = { ...combat.newTurn(w, c.actor, encounter.surprise), swift: before.swift }
    },
  }),
  'use-item': command({
    doc: 'Drink a potion, read a scroll, use a wand. A standard action, or as long as the spell takes, and no matter without a fight. Potions and scrolls provoke and are used up, wands lose a charge.',
    schema: z.strictObject({ type: z.literal('use-item'), actor, item: z.string(), ...AimShape }),
    turn: 'fight',
    problem(w, c) {
      const device = deviceOf(w, c.item)
      if (!device) return 'cannot be used like that'
      return firstProblem(
        owns(w, c.actor, c.item), () => costProblem(w, c.actor, deviceCost(w, c.actor, device)), () => deviceProblem(w, c.actor, device),
        () => deviceAimProblem(w, c.actor, device, (device.definition.aims ? c : { targets: [c.actor], ...c }) as Aim),
      )
    },
    run(w, c) {
      const device = deviceOf(w, c.item)!
      pay(w, c.actor, deviceCost(w, c.actor, device))
      useDevice(w, c.actor, c.item, device, c as Aim)
    },
  }),
  prepare: command({
    doc: 'Says which spells lie in which slot: `spells` is the whole list for this book. After a night and before the first spell of the day it counts at once. Later on only empty slots can be filled; where a spell is taken out, the new one waits for the next night.',
    schema: z.strictObject({ type: z.literal('prepare'), actor, book: z.string(), spells: z.array(z.strictObject({ spell: z.string(), level: z.number().int().min(0) })) }),
    turn: false,
    problem: (w, c) => firstProblem(w.state.creatures[c.actor] ? null : 'someone in the list does not exist', w.state.encounter ? 'not during a fight' : null, () => (w.creature(c.actor).dead ? 'is dead' : planProblem(w, c.actor, c.book, c.spells))),
    run: (w, c) => prepare(w, c.actor, c.book, c.spells),
  }),
  'copy-spell': command({
    doc: 'Copies the spell of a scroll into the spellbook of somebody who writes one. The scroll is used up.',
    schema: z.strictObject({ type: z.literal('copy-spell'), actor, book: z.string(), item: z.string() }),
    turn: false,
    problem(w, c) {
      if (!w.state.creatures[c.actor]) return 'someone in the list does not exist'
      const device = deviceOf(w, c.item)
      return firstProblem(w.state.encounter ? 'not during a fight' : null, costProblem(w, c.actor, 'free'), device?.definition.teaches ? null : 'holds no spell that could be copied', () => owns(w, c.actor, c.item), () => copyProblem(w, c.actor, c.book, device!.action.id))
    },
    run(w, c) {
      const { action } = deviceOf(w, c.item)!
      removeItem(w, c.item)
      copySpell(w, c.actor, c.book, action.id)
    },
  }),
  'make-item': command({
    doc: 'Makes a thing out of a spell that is ready, such as a scroll. It takes the spell for the day and half the price, and lies in the bag then.',
    schema: z.strictObject({ type: z.literal('make-item'), actor, book: z.string(), spell: z.string(), level: z.number().int().min(1), item: z.string() }),
    turn: false,
    problem: (w, c) => firstProblem(w.state.creatures[c.actor] ? null : 'someone in the list does not exist', w.state.encounter ? 'not during a fight' : null, () => free(w, c.actor, 'can-cast'), () => makingProblem(w, c.actor, c)),
    run: (w, c) => makeItem(w, c.actor, c),
  }),
  equip: command({
    doc: 'Take something out of the bag into its slot. In a fight weapons and shields take a move action, and everything else is not possible. Otherwise it is free.',
    schema: z.strictObject({ type: z.literal('equip'), actor, item: z.string(), slot: z.string() }),
    turn: 'fight',
    problem: (w, c) => firstProblem(
      owns(w, c.actor, c.item), () => (slotsFor(w, c.item).includes(c.slot) ? null : 'does not go there'),
      () => { const { where } = w.itemState(c.item); return where.at === 'worn' && where.slot === c.slot ? 'is there already' : null },
      () => (w.state.encounter ? firstProblem(inHands(w, c.slot), costProblem(w, c.actor, w.rule(c.actor, 'draws-freely') ? 'free' : 'move')) : null),
    ),
    run(w, c) {
      if (w.state.encounter) pay(w, c.actor, w.rule(c.actor, 'draws-freely') ? 'free' : 'move')
      equip(w, c.actor, c.item, c.slot)
    },
  }),
  stow: command({
    doc: 'Take something off, or put it away. In a fight it has to be in a hand and takes a move action; sheathing a weapon provokes. Otherwise it is free.',
    schema: z.strictObject({ type: z.literal('stow'), actor, item: z.string() }),
    turn: 'fight',
    problem(w, c) {
      const where = w.state.items[c.item]?.where
      if (where?.at !== 'worn' || where.creature !== c.actor) return 'is not worn'
      return w.state.encounter ? firstProblem(inHands(w, where.slot), costProblem(w, c.actor, 'move')) : null
    },
    run(w, c) {
      if (w.state.encounter) {
        pay(w, c.actor, 'move')
        if (w.content.item(w.itemState(c.item).base).weapon) combat.provoke(w, c.actor, 'item')
        if (!w.isUp(c.actor)) return
      }
      unequip(w, c.item)
    },
  }),
  arrange: command({
    doc: 'Says anew what is in all sets for the hands, and which one is in use. Each set names the item in each slot; the same item can be in several of them. In a fight it takes one move action if something else is in the hands afterwards, provokes nothing, and costs nothing more as long as nothing else happens in between. Going back to what was in the hands before gives the action back. `draw` also takes up what belongs to the set in use and is not in the hands.',
    schema: z.strictObject({ type: z.literal('arrange'), actor, sets: z.array(HandSetSchema), active: z.number().int().min(0), draw: z.boolean().optional() }),
    turn: 'fight',
    problem: (w, c) => firstProblem(w.state.creatures[c.actor] ? null : 'someone in the list does not exist', () => arrangeProblem(w, c), () => {
      if (!w.state.encounter || !changesHands(w, c) || turnOf(w, c.actor).arranged) return null
      return firstProblem(w.rule(c.actor, 'can-act') ? null : 'cannot act now', costProblem(w, c.actor, w.rule(c.actor, 'draws-freely') ? 'free' : 'move'))
    }),
    run(w, c) {
      if (w.state.encounter && changesHands(w, c)) {
        const turn = turnOf(w, c.actor)
        const back = undoesHands(w, c)
        if (!turn.arranged) {
          const { list, active } = setsOf(w, c.actor)
          const free = w.rule(c.actor, 'draws-freely')
          const paid = free ? 'none' : turn.attacks.length > 0 || turn.hits.length > 0 ? 'over' : turn.move >= 1 ? 'move' : 'standard'
          const before = { hands: handsOf(w, c.actor), sets: list, active, paid } as const
          pay(w, c.actor, free ? 'free' : 'move')
          turn.arranged = before
        } else if (back && (turn.arranged.paid === 'move' || turn.arranged.paid === 'standard')) {
          turn[turn.arranged.paid]++
          delete turn.arranged
        }
      }
      arrange(w, c)
    },
  }),
  'pick-up': command({
    doc: 'Pick up an item from the own or a neighbouring square. A move action that provokes.',
    schema: z.strictObject({ type: z.literal('pick-up'), actor, item: z.string() }),
    turn: true,
    problem(w, c) {
      const where = w.state.items[c.item]?.where
      if (where?.at !== 'ground' || !where.point) return 'is not on the ground'
      return firstProblem(space.isAdjacent(space.map(w), space.squaresOf(w, c.actor), [where.point]) ? null : 'too far away', costProblem(w, c.actor, 'move'))
    },
    run(w, c) {
      pay(w, c.actor, 'move')
      combat.provoke(w, c.actor, 'item')
      if (!w.isUp(c.actor)) return
      takeUp(w, c.actor, c.item)
    },
  }),
  search: command({
    doc: 'Search everything within 10 feet for hidden things. A move action.',
    schema: z.strictObject({ type: z.literal('search'), actor }),
    turn: true,
    problem: (w, c) => firstProblem(w.rule(c.actor, 'blind') ? 'cannot see anything' : null, costProblem(w, c.actor, 'move')),
    run(w, c) {
      pay(w, c.actor, 'move')
      search(w, c.actor)
    },
  }),
  'disarm-trap': command({
    doc: 'Try to make a trap beside you harmless. A whole turn, if the trap does not say otherwise. It provokes. Failing by 5 or more sets it off. `trap`: which one, by its id in `zones`.',
    schema: z.strictObject({ type: z.literal('disarm-trap'), actor, trap: z.string() }),
    turn: true,
    problem: (w, c) => firstProblem(disarmProblem(w, c.actor, c.trap), () => costProblem(w, c.actor, trapAt(w, c.trap)!.trap.disarm!.cost)),
    run(w, c) {
      pay(w, c.actor, trapAt(w, c.trap)!.trap.disarm!.cost)
      combat.provoke(w, c.actor, 'item')
      if (w.isUp(c.actor) && w.rule(c.actor, 'can-act')) disarmTrap(w, c.actor, c.trap)
    },
  }),
  ready: command({
    doc: 'Wait with an attack until an enemy comes close, casts or attacks. `reaction`: wait with this one instead, if it has the cost "readied"; then `trigger` is not needed.',
    schema: z.strictObject({ type: z.literal('ready'), actor, trigger: z.enum(combat.TRIGGERS).optional(), reaction: z.string().default(READIED_ATTACK) }),
    turn: true,
    problem: (w, c) => firstProblem(
      c.reaction === READIED_ATTACK && c.trigger === undefined ? 'needs something to wait for' : null,
      reactionsOf(w, c.actor).some((it) => it.id === c.reaction && it.cost === 'readied') ? null : 'cannot be readied',
      c.reaction === READIED_ATTACK ? free(w, c.actor, 'can-attack') : null, costProblem(w, c.actor, 'standard'),
    ),
    run(w, c) {
      pay(w, c.actor, 'standard')
      combat.fight(w).ready[c.actor] = { trigger: c.trigger ?? w.content.reaction(c.reaction).on, command: { reaction: c.reaction } }
      combat.endTurn(w)
    },
  }),
  delay: command({
    doc: 'Act later: directly after the named creature, from now on.',
    schema: z.strictObject({ type: z.literal('delay'), actor, after: z.string() }),
    turn: true,
    problem(w, c) {
      const { order, current } = combat.fight(w)
      const turn = turnOf(w, c.actor)
      return firstProblem(
        order.findIndex((e) => e.creature === c.after) > current ? null : 'only after someone who acts later this round',
        turn.moved || turn.stepped || turn.standard < 1 ? 'has already acted' : null,
      )
    },
    run(w, c) {
      const encounter = combat.fight(w)
      const [entry] = encounter.order.splice(encounter.current, 1)
      const index = encounter.order.findIndex((e) => e.creature === c.after)
      entry!.initiative = encounter.order[index]!.initiative
      encounter.order.splice(index + 1, 0, entry!)
      encounter.current--
      encounter.waiting.push(c.actor)
      combat.passTurn(w)
    },
  }),
  switch: command({
    doc: 'Let a friend act in the middle of the turn. Possible among creatures of one side that follow each other in the order and are played by the same hand. The turn waits and goes on later. With `goOn` in the fight this also leads back to a turn that has been ended, as long as only such friends have acted since.',
    schema: z.strictObject({ type: z.literal('switch'), actor, to: z.string() }),
    turn: true,
    problem: (w, c) => firstProblem(
      c.to === c.actor ? 'acts already' : null, w.state.creatures[c.to] ? null : 'no such creature',
      () => (w.isUp(c.to) && w.rule(c.to, 'can-act') ? null : 'cannot act now'),
      () => (combat.together(w).includes(c.to) ? null : `does not act together with ${w.name(c.actor)}`),
    ),
    run: (w, c) => combat.switchTurn(w, c.to),
  }),
  'end-turn': command({
    doc: 'Finish the turn. See `switch` for the way back.',
    schema: z.strictObject({ type: z.literal('end-turn'), actor }),
    turn: true,
    problem: () => null,
    run: (w) => combat.endTurn(w),
  }),
  'start-combat': command({
    doc: 'Begin a fight: everyone goes to the nearest free square, initiative is rolled. The unaware miss the surprise round, and `first` strikes first in it. `enmity` says which sides are friends (0) or hate each other most (2); the others are enemies. `fixtures`: things to use and to break. `coming`: who is still expected; the fight does not end before they have come. `together`: groups that roll once and act one after another. `partyCanDie: false`: the party and its pets fall, but do not die. `goOn`: a turn that the player has ended can be taken up again with `switch`, as long as only friends have acted since. `place`: what it is called here, for remembering where somebody was met first.',
    schema: z.strictObject({ type: z.literal('start-combat'), map: BattleMapSchema, positions: z.record(z.string(), PointSchema), unaware: z.array(z.string()).default([]), enmity: z.array(EnmitySchema).default([]), first: z.string().optional(), fixtures: z.record(z.string(), FixtureSchema).default({}), coming: z.array(z.string()).default([]), together: z.array(z.array(z.string())).default([]), partyCanDie: z.boolean().default(true), goOn: z.boolean().default(false), place: z.string().optional() }),
    turn: false,
    problem: (w, c) => firstProblem(
      w.state.encounter && w.state.encounter.winner === null ? 'a fight is already going on' : null,
      Object.keys(c.positions).every((id) => w.state.creatures[id]) ? null : 'someone in the list does not exist',
      () => (new Set(Object.keys(c.positions).filter((id) => w.isUp(id)).map((id) => w.sideOf(id))).size < 2 ? 'a fight needs two sides' : null),
    ),
    run: (w, c) => combat.startCombat(w, c.positions, c.map, c.unaware, { enmity: c.enmity, first: c.first, fixtures: c.fixtures, coming: c.coming, together: c.together, partyCanDie: c.partyCanDie, goOn: c.goOn, place: c.place }),
  }),
  'join-combat': command({
    doc: 'Creatures come into a running fight. They roll initiative and act when the order comes to them. `sides` says on which side they fight, if it is not the one they had.',
    schema: z.strictObject({ type: z.literal('join-combat'), creatures: z.record(z.string(), PointSchema), enmity: z.array(EnmitySchema).default([]), sides: z.record(z.string(), z.string()).default({}) }),
    turn: false,
    problem: (w, c) => firstProblem(
      w.state.encounter && w.state.encounter.winner === null ? null : 'there is no fight going on',
      Object.keys(c.creatures).every((id) => w.state.creatures[id]) ? null : 'someone in the list does not exist',
      () => { const known = Object.keys(c.creatures).find((id) => w.state.encounter!.positions[id]); return known === undefined ? null : `${w.name(known)} is in the fight already` },
    ),
    run(w, c) {
      for (const [id, side] of Object.entries(c.sides)) if (c.creatures[id]) w.creature(id).side = side
      combat.comeLate(w, c.creatures, c.enmity)
    },
  }),
  'call-off': command({
    doc: 'Creatures that were still expected in this fight do not come any more. If nobody else is left to fight, it is over.',
    schema: z.strictObject({ type: z.literal('call-off'), creatures: z.array(z.string()).min(1) }),
    turn: false,
    problem: (w) => (w.state.encounter && w.state.encounter.winner === null ? null : 'there is no fight going on'),
    run: (w, c) => combat.callOff(w, c.creatures),
  }),
  escape: command({
    doc: 'Get out of the fight, and stay out of it until it is over. No enemy may be near. `all`: everybody on this side who still stands.',
    schema: z.strictObject({ type: z.literal('escape'), actor, all: z.boolean().default(false) }),
    turn: true,
    problem(w, c) {
      for (const id of leaving(w, c)) {
        if (combat.fight(w).positions[id]!.down) return `${w.name(id)} is down in a pit`
        const near = combat.escapeProblem(w, id)
        if (near) return `${w.name(near.by)} is too close${id === c.actor ? '' : ` to ${w.name(id)}`}: it takes ${near.feet} feet`
      }
      return null
    },
    run: (w, c) => combat.escape(w, leaving(w, c)),
  }),
  beg: command({
    doc: 'Ask an enemy to be spared, also for others of the own side. Whoever plays the enemy decides. Those who are spared are out of the fight. Costs nothing.',
    schema: z.strictObject({ type: z.literal('beg'), actor, to: z.string(), for: z.array(z.string()).default([]) }),
    turn: true,
    problem: (w, c) => firstProblem(
      w.state.encounter!.positions[c.to] && w.isUp(c.to) && !w.isAlly(c.actor, c.to) ? null : 'there is nobody to ask',
      () => (c.for.every((id) => w.state.encounter!.positions[id] && w.isUp(id) && w.isOwn(id, c.actor)) ? null : 'nobody can speak for them'),
    ),
    run(w, c) {
      const all = [...new Set([c.actor, ...c.for])]
      const granted = w.ask({
        kind: 'mercy', decider: c.to, prompt: `${w.name(c.actor)} begs for mercy.`, about: { who: c.actor, for: all },
        options: [{ id: 'spare', label: 'Spare' }, { id: 'refuse', label: 'No mercy' }],
      }) === 'spare'
      w.log({ type: 'begs', who: c.actor, for: all, to: c.to, granted })
      if (granted) combat.escape(w, all, 'spared')
    },
  }),
  'end-combat': command({
    doc: 'The fight is over because somebody says so: a goal has been reached, or the two sides have lost each other. `leaves`: those who get away.',
    schema: z.strictObject({ type: z.literal('end-combat'), winner: z.string().default('nobody'), outcome: z.enum(OUTCOMES).default('parted'), leaves: z.array(z.string()).default([]) }),
    turn: false,
    problem: (w) => (w.state.encounter && w.state.encounter.winner === null ? null : 'there is no fight going on'),
    run(w, c) {
      const encounter = w.state.encounter!
      encounter.gone.push(...c.leaves.filter((id) => encounter.positions[id] && !encounter.gone.includes(id)))
      combat.closeCombat(w, c.winner, c.outcome)
    },
  }),
  'change-map': command({
    doc: 'The squares are others now: a door has opened, a bridge is gone. Whoever stood on it falls. `fixtures`: the things to use and to break, as they are now.',
    schema: z.strictObject({ type: z.literal('change-map'), map: BattleMapSchema, fixtures: z.record(z.string(), FixtureSchema).optional() }),
    turn: false,
    problem: (w) => (w.state.encounter ? null : 'there is no fight going on'),
    run(w, c) {
      if (c.fixtures) w.state.encounter!.fixtures = c.fixtures
      combat.changeMap(w, c.map)
    },
  }),
  'set-trap': command({
    doc: 'A trap is armed, disarmed or set off by something around the fight: a lever, the story. `by`: whoever has done it.',
    schema: z.strictObject({ type: z.literal('set-trap'), trap: z.string(), to: z.enum(TRAP_STATES), by: z.string().optional() }),
    turn: false,
    problem: (w, c) => (trapAt(w, c.trap) ? null : 'there is no such trap'),
    run(w, c) {
      const by = c.by ?? w.present()[0]
      if (c.to === 'sprung' && by !== undefined && trapAt(w, c.trap)!.here.is === 'armed') springTrap(w, by, c.trap)
      else setTrap(w, c.trap, c.to)
    },
  }),
  alter: command({
    doc: 'Somebody is not the same any more: a boss begins its second phase. `gains` and `loses` are features, `heals` hit points. What they gain lasts until the fight is over.',
    schema: z.strictObject({ type: z.literal('alter'), who: z.string(), gains: z.array(z.string()).default([]), loses: z.array(z.string()).default([]), heals: z.number().int().min(0).default(0) }),
    turn: false,
    problem: (w, c) => firstProblem(
      w.state.creatures[c.who] && !w.creature(c.who).dead ? null : 'there is nobody to change',
      () => { const missing = [...c.gains, ...c.loses].find((id) => !w.content.has(id)); return missing === undefined ? null : `there is no "${missing}"` },
    ),
    run(w, c) {
      for (const id of c.loses) w.removeFeature(c.who, id, 'over')
      for (const id of c.gains) if (!w.has(c.who, id)) w.applyFeature(c.who, id, { source: c.who, duration: 'combat' })
      if (c.heals > 0) w.heal(c.who, c.heals, c.who)
    },
  }),
  'leave-combat': command({
    doc: 'Close a finished fight.',
    schema: z.strictObject({ type: z.literal('leave-combat') }),
    turn: false,
    problem: (w) => (w.state.encounter?.winner ? null : 'the fight is not over'),
    run(w) {
      w.state.encounter = null
      w.touch()
    },
  }),
  check: command({
    doc: 'A check with a skill or a bare ability ("strength") against a DC, in a fight or outside. For dialogues, quests and everything else that asks for one.',
    schema: z.strictObject({ type: z.literal('check'), actor, skill: z.string(), dc: z.number().int(), target: z.string().optional(), tags: z.array(z.string()).default([]), /** A natural 1 fails, a natural 20 succeeds, whatever the sum says. */ one: z.boolean().optional(), twenty: z.boolean().optional() }),
    turn: false,
    problem: (w, c) => firstProblem(
      w.state.creatures[c.actor] && (c.target === undefined || w.state.creatures[c.target]) ? null : 'someone in the check does not exist',
      () => w.skillProblem(c.actor, c.skill, c.dc),
    ),
    run: (w, c) => void w.skillCheck(c.actor, c.skill, c.dc, { tags: c.tags, one: c.one, twenty: c.twenty, ...(c.target === undefined ? {} : { target: c.target }) }),
  }),
  fall: command({
    doc: 'Falls or jumps down: 1d6 for each full 10 feet, at most 20d6, and whoever gets hurt lies on the ground. Whoever jumps on purpose may lessen it by 10 feet with a skill, DC 15.',
    schema: z.strictObject({ type: z.literal('fall'), actor, feet: z.number().min(0), skill: z.string().optional() }),
    turn: false,
    problem: (w, c) => (w.state.creatures[c.actor] ? null : 'someone in the list does not exist'),
    run: (w, c) => combat.fall(w, c.actor, c.feet, c.skill),
  }),
  'level-up': command({
    doc: 'Takes the next level in a class, with everything to be chosen for it. Without "into" it only makes up for choices that were left open. Whatever is not chosen can be chosen later.',
    schema: z.strictObject({ type: z.literal('level-up'), actor, ...LevelUpShape }),
    turn: false,
    problem: (w, c) => firstProblem(w.state.creatures[c.actor] ? null : 'someone in the list does not exist', w.state.encounter ? 'not during a fight' : null, () => levelProblem(w, c.actor, c)),
    run: (w, c) => levelUp(w, c.actor, c),
  }),
  retrain: command({
    doc: 'Learns everything anew: back to level 1 with other scores, class, feats, skills and spells. Name, people, background, alignment, things and experience stay, so the levels can be taken again at once.',
    schema: z.strictObject({ type: z.literal('retrain'), actor, ...RetrainShape }),
    turn: false,
    problem: (w, c) => firstProblem(w.state.creatures[c.actor] ? null : 'someone in the list does not exist', w.state.encounter ? 'not during a fight' : null, () => retrainProblem(w, c.actor, c)),
    run: (w, c) => retrain(w, c.actor, c),
  }),
  name: command({
    doc: 'Gives a companion a name of its own.',
    schema: z.strictObject({ type: z.literal('name'), actor, name: z.string().trim().min(1).max(LONGEST_NAME) }),
    turn: false,
    problem: (w, c) => firstProblem(w.state.creatures[c.actor] ? null : 'someone in the list does not exist', w.state.encounter ? 'not during a fight' : null, () => (w.creature(c.actor).link?.by === undefined ? 'only a companion can be named' : null)),
    run: (w, c) => { w.creature(c.actor).name = c.name; w.touch() },
  }),
  rest: command({
    doc: 'Sleep for eight hours. That heals everything, or by the rulebook 1 hit point per level.',
    schema: z.strictObject({ type: z.literal('rest'), creatures: z.array(z.string()).min(1), heals: z.enum(['all', 'rulebook']).default('all') }),
    turn: false,
    problem: (w, c) => firstProblem(w.state.encounter ? 'not during a fight' : null, c.creatures.every((id) => w.state.creatures[id]) ? null : 'someone in the list does not exist'),
    run: (w, c) => rest(w, c.creatures, { heals: c.heals }),
  }),
} as const satisfies Record<string, CommandType<any>>

export type CommandName = keyof typeof COMMANDS
export type CommandOf<N extends CommandName> = z.input<(typeof COMMANDS)[N]['schema']>
export type AnyCommand = { [N in CommandName]: CommandOf<N> }[CommandName]

/** Lying creatures crawl. */
export const moveSpeed = (w: World, id: string): number => (w.rule(id, 'prone') ? 5 : w.stat(id, 'speed').total)

export function dropItem(w: World, item: string, from: string): void {
  // It keeps its place in the sets: whoever picks it up again has it back where it was.
  rememberSets(w, from)
  const sets = structuredClone(w.creature(from).sets)
  unequip(w, item)
  if (sets) w.creature(from).sets = sets
  const at = w.state.encounter?.positions[from]
  w.itemState(item).where = { at: 'ground', point: at ? { ...at } : null }
  w.touch()
  w.log({ type: 'item', item, creature: from, change: 'dropped' })
}
/** An item from the ground comes back to somebody, wherever it lies. */
export function takeUp(w: World, id: string, item: string): void {
  w.itemState(item).where = placeFor(w, id)
  w.touch()
  w.log({ type: 'item', item, creature: id, change: 'picked-up' })
  // Whoever has just lost it out of the hand has it in the hand again.
  const back = missingPieces(w, id).find(([slot, it]) => it === item && !inSlot(w, id, slot))
  if (back) equip(w, id, item, back[0])
}
/** Whoever is stopped inside someone else's square is pushed to the nearest free one. */
function settle(w: World, id: string): void {
  const at = combat.fight(w).positions[id]
  if (!at || w.creature(id).dead || space.fits(w, id, at)) return
  const place = space.nearestFree(w, id, at)
  if (!place) return
  w.log({ type: 'moved', who: id, from: { ...at }, to: { ...place }, kind: 'pushed' })
  combat.fight(w).positions[id] = place
  w.touch()
}

function problemWith(w: World, name: CommandName, parsed: { actor?: string }): string | null {
  const type = COMMANDS[name] as CommandType<any>
  if (type.turn) {
    const { encounter } = w.state
    if (!encounter) return type.turn === 'fight' ? type.problem(w, parsed) : 'there is no fight going on'
    if (encounter.winner !== null) return 'the fight is over'
    if (combat.currentActor(encounter) !== parsed.actor) return `it is ${w.name(combat.currentActor(encounter) ?? '')}'s turn`
  }
  return type.problem(w, parsed)
}
function parse(raw: Command | AnyCommand): { name: CommandName; command: any } | string {
  if (!Object.hasOwn(COMMANDS, raw.type)) return `there is no command "${raw.type}"`
  const name = raw.type as CommandName
  const result = (COMMANDS[name] as CommandType<any>).schema.safeParse(raw)
  if (!result.success) return result.error.issues.map((issue: z.core.$ZodIssue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
  return { name, command: result.data }
}
/** Why a command is not possible right now, or null if it is. Never changes anything. */
export function whyNot(state: GameState, raw: Command | AnyCommand, content: Content): string | null {
  const parsed = parse(raw)
  if (typeof parsed === 'string') return parsed
  try {
    return problemWith(new World(state, content, { readOnly: true }), parsed.name, parsed.command)
  } catch (error) {
    if (error instanceof RuleError) return error.message
    throw error
  }
}

/** Executes a command. The given state stays as it is; the result holds a new one. */
export function execute(state: GameState, raw: Command | AnyCommand, content: Content): Result {
  if (state.pending) return { status: 'rejected', reason: 'a question is waiting for its answer' }
  return runCommand(state, raw as Command, [], content)
}
/** Answers the open question and continues the command it belongs to. */
export function answer(state: GameState, choice: string, content: Content): Result {
  if (!state.pending) return { status: 'rejected', reason: 'there is no open question' }
  const { command: raw, answers, settings } = state.pending
  const before = { ...state, pending: null }
  const open = runCommand(before, raw as Command, answers, content, settings)
  if (open.status !== 'question') return { status: 'rejected', reason: 'the question no longer comes up' }
  if (!open.question.options.some((o) => o.id === choice)) return { status: 'rejected', reason: `"${choice}" is not one of the options` }
  return runCommand(before, raw as Command, [...answers, { question: open.question.id, choice, ...(settings ? { settings: settingsOf(state) } : {}) }], content, settings)
}
/** The open question of a state, for example after loading a game. */
export function openQuestion(state: GameState, content: Content): Extract<Result, { status: 'question' }> | null {
  if (!state.pending) return null
  const result = runCommand({ ...state, pending: null }, state.pending.command as Command, state.pending.answers, content, state.pending.settings)
  return result.status === 'question' ? result : null
}

/** `begun`: the settings of the reactions it began with, if they are others by now. */
function runCommand(state: GameState, raw: Command, answers: Answer[], content: Content, begun?: Settings): Result {
  const parsed = parse(raw)
  if (typeof parsed === 'string') return { status: 'rejected', reason: parsed }
  const reason = whyNot(state, raw, content)
  if (reason) return { status: 'rejected', reason }
  const w = new World(copyState(state), content, { answers })
  if (begun) useSettings(w.state, begun)
  // Once anything else happens, what has been changed in the hands is settled.
  if (parsed.name !== 'arrange') for (const turn of Object.values(w.state.encounter?.turns ?? {})) delete turn.arranged
  // A walk goes on only right after its first step.
  if (!['move', 'switch'].includes(parsed.name)) delete w.state.encounter?.turns[parsed.command.actor]?.onward
  try {
    ;(COMMANDS[parsed.name] as CommandType<any>).run(w, parsed.command)
    strain(w)
    if (w.run.question) throw new QuestionSignal(w.run.question)
    if (w.state.encounter && w.state.encounter.winner === null) {
      combat.limitTurns(w)
      afterwards(w)
    }
  } catch (error) {
    if (error instanceof Refusal) return { status: 'rejected', reason: error.message }
    // Even if a handler has swallowed the signal, the open question counts.
    if (!w.run.question) throw error
    return {
      status: 'question', question: w.run.question, preview: w.state, events: w.run.events,
      state: { ...state, pending: { command: raw as Record<string, Json>, answers, ...(begun ? { settings: begun } : {}) } },
    }
  }
  return { status: 'done', state: w.state, events: w.run.events }
}
/** After each command: is the fight decided, and can the one whose turn it is still act? */
function afterwards(w: World): void {
  if (combat.checkVictory(w)) return
  const actor = combat.currentActor(combat.fight(w))
  if (actor && (!w.isUp(actor) || !w.rule(actor, 'can-act'))) combat.endTurn(w, false)
}

/** Who would get an attack of opportunity if this were done, one command after the other. */
export const whoMayStrike = (state: GameState, commands: readonly (Command | AnyCommand)[], content: Content): string[] => [...new Set(foreseenStrikes(state, commands, content).map((it) => it.who))]
/** The same with the place of each on the way, and how likely it hits. Found out on a copy: nobody strikes, and nothing happens. */
export function foreseenStrikes(state: GameState, commands: readonly (Command | AnyCommand)[], content: Content): combat.Foreseen[] {
  if (!state.encounter || state.encounter.winner !== null) return []
  const w = new World(copyState(state), content)
  w.run.foreseen = []
  w.run.unseen = true
  for (const raw of commands) {
    const parsed = parse(raw)
    if (typeof parsed === 'string') break
    try {
      if (problemWith(w, parsed.name, parsed.command)) break
      ;(COMMANDS[parsed.name] as CommandType<any>).run(w, parsed.command)
    } catch (error) {
      // A question comes later than the chance to strike, and so does everything that goes wrong.
      if (!(error instanceof RuleError || error instanceof QuestionSignal)) throw error
      break
    }
  }
  return w.run.foreseen
}
/** Changes the game outside of the rules, as an editor or a story does: add creatures, hand out items. */
export function change<T>(state: GameState, content: Content, edit: (w: World) => T): { state: GameState; events: GameEvent[]; result: T } {
  const w = new World(copyState(state), content)
  w.state.contentFingerprint = content.fingerprint
  const result = edit(w)
  return { state: w.state, events: w.run.events, result }
}
/** Looks something up without being able to change it. */
export function look<T>(state: GameState, content: Content, read: (w: World) => T): T {
  return read(new World(state, content, { readOnly: true }))
}
