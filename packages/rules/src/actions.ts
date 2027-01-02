// Runs actions and spells from their building blocks.
import { aidFor, aidNeed, giveAid } from './aid.ts'
import { bookState, cantripsOf, spellbooks, spellLevelIn, withoutCantrips } from './build.ts'
import { canReach, engaged, fight, holdsTwo, losesDex, mainWeapon, profile, provoke, resolveAttack, sees, triggerReady, spared, veilOver, weaponSquares } from './combat.ts'
import { damageFate } from './damage.ts'
import { actionBy, asDoneBy, energyOf } from './energy.ts'
import type { Book, DamagePart } from './moments.ts'
import type { Confirmation, EventOf, RollUse, Veil } from './events.ts'
import { parseDice } from './expr.ts'
import { facesOf, goodFaces, type Roll } from './faces.ts'
import { pour, touchGround } from './ground.ts'
import { hurtThings, operate, operateProblem, pendingWork } from './fixtures.ts'
import { fitOf, spellTags } from './prepare.ts'
import { type Action, type Cost, type Ends, type Json } from './schema.ts'
import { breakPeace } from './sides.ts'
import * as space from './space.ts'
import type { Point } from './state.ts'
import { stack, type CountedPart, type Part, type Total } from './bonus.ts'
import type { ActionContext, Query, World } from './world.ts'

export interface Aim {
  targets?: string[] | undefined
  at?: Point | undefined
  lasts?: Lasts | undefined
}
/** How long something that is switched on stays on: until the next turn, or until it is switched off. */
export type Lasts = 'round' | 'locked'
export interface Performance {
  actor: string
  action: Action
  aim: Aim
  casterLevel: number
  dc: number
  tags: string[]
  /** Spell level, for values and dispelling. */
  level: number
  /** A thing does it, from these squares, and not the actor. */
  from?: Point[] | undefined
}

/** It is on: using it now would switch it off, which is always free and costs no use. */
export const switchesOff = (w: World, id: string, { toggle }: Action): boolean => toggle !== undefined && w.has(id, toggle)
/** What is left of an action that is only switched off: nobody is aimed at, and nothing else happens. */
const justOff = ({ save: _save, attack: _attack, handler: _handler, shots: _shots, heal: _heal, zone: _zone, pours: _pours, ...action }: Action): Action => ({ ...action, target: { ...action.target, kind: 'self', who: 'anyone', only: [], except: [] }, damage: [], apply: [] })
export function costOf(w: World, id: string, action: Action): Cost {
  if (switchesOff(w, id, action)) return 'free'
  return w.emit('action.paying', { who: id, action: action.id, tags: action.tags, cost: action.cost }).cost
}
/** The special actions a creature has: from its features, as long as the condition of each holds, and the engine's own. */
export function actionsOf(w: World, id: string): string[] {
  const own = w.actives(id).flatMap((active) => (active.feature.actions.length > 0 && w.holds(active.feature.when, active, {}) ? active.feature.actions : []))
  const aid = aidFor(w, id)
  return [...new Set(w.emit('actions.listing', { who: id, actions: ['action.fight-defensively', ...(holdsTwo(w, id) ? ['action.two-weapons'] : []), ...own, ...(aid ? [aid] : [])] }).actions)]
}

export const actionValue = (w: World, p: Pick<Performance, 'actor' | 'casterLevel'>, expr: number | string | undefined, fallback = 0): number =>
  expr === undefined ? fallback : w.value(expr, undefined, { casterLevel: p.casterLevel }, p.actor)

export function rangeOf(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>): number {
  const { range } = p.action.target
  if (range === 'weapon') {
    const weapon = profile(w, p.actor, mainWeapon(w, p.actor))
    return weapon.ranged ? weapon.range * 10 : (weapon.reach?.max ?? w.stat(p.actor, 'reach').total)
  }
  return range === 'touch' ? w.stat(p.actor, 'reach').total : actionValue(w, p, range)
}
export function maxTargets(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>): number {
  if (p.action.shots !== undefined) return Math.max(1, actionValue(w, p, p.action.shots, 1))
  return p.action.target.kind === 'creatures' ? Math.max(1, actionValue(w, p, p.action.target.count, 1)) : 1
}
/** Aimed at the ground, or into a direction. */
const aimedAtGround = ({ target }: Action): boolean => ['cone', 'line', 'square'].includes(target.kind) || (target.kind === 'burst' && target.range !== 0)
/** Made to harm whoever it reaches. A spell that only magic itself can resist, thrown at somebody, is no gift either. */
export function isHarmful(action: Action): boolean {
  const { target, damage, attack, shots, save, spell, heal } = action
  return target.who === 'enemies' || damage.length > 0 || attack !== undefined || shots !== undefined || (save !== undefined && !save.harmless)
    || (spell?.resistance === true && save === undefined && heal === undefined && aimedAtGround(action))
}
/** Works only where everybody has a square: it harms, or it is aimed at the ground. Between fights it can still be cast, as the beginning of one or into the empty air. */
export const needsSquares = (action: Action): boolean => action.target.kind !== 'self' && action.target.range !== 'weapon' && (aimedAtGround(action) || action.zone !== undefined || action.pours !== undefined || isHarmful(action))
/** A stance that is paid for round by round, such as a song or a rage. Without rounds nobody would pay, so it waits for a fight and ends with it. */
export const paidByRound = (action: Action): boolean => action.toggle !== undefined && action.uses !== undefined
/** Why an action waits for a fight, or null. Between fights everything helps that is meant for oneself or for friends; what harms, what lasts for a fight and what is aimed at the ground does not. */
export function onlyInFight(action: Action): string | null {
  return aimedAtGround(action) || action.zone || action.pours || isHarmful(action) || action.apply.some((a) => a.duration === 'combat') || paidByRound(action) ? 'only in a fight' : null
}
/** Why it cannot be done now, whatever it is aimed at, or null. */
export function needProblem(w: World, actor: string, { id, needs }: Action): string | null {
  if (!needs) return null
  const own = w.actives(actor).find((it) => it.feature.actions.includes(id))
  return !own || w.holds(needs.when, own, {}) ? null : needs.else
}
/** Why this creature can't be chosen, or null if it can. */
export function targetProblem(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>, id: string): string | null {
  const { target } = p.action
  if (!w.state.creatures[id]) return 'does not exist'
  if (w.creature(id).dead && !p.action.tags.includes('targets-dead')) return 'already dead'
  if (!target.self && id === p.actor) return 'not for oneself'
  if (target.who === 'allies' && !w.isAlly(p.actor, id)) return 'only for allies'
  if (target.who === 'enemies' && w.isOwn(p.actor, id)) return 'only against enemies'
  if (target.only.length > 0 && !w.is(id, target.only)) return `only affects ${target.only.join(', ')}`
  if (w.is(id, target.except)) return `does not affect ${target.except.join(', ')}`
  if (target.maxHitDice !== undefined) {
    const most = actionValue(w, p, target.maxHitDice)
    if (w.stat(id, 'level').total > most) return `only affects creatures with up to ${most} hit dice`
  }
  const cured = p.action.aid ? aidNeed(w, p.action.aid, id) : null
  if (cured) return cured
  if (p.action.tags.includes('only-dying') && !w.has(id, 'feature.dying')) return 'is not dying'
  return reachProblem(w, p, id) ?? askHandler(w, p, 'refuses', id)
}
/** What an action would fall short of against somebody it can be used on. Null: nothing, they are what it is made for. */
export const shortfall = (w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>, id: string): string | null => askHandler(w, p, 'lacks', id)
function askHandler(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>, what: 'refuses' | 'lacks', id: string): string | null {
  const handler = p.action.handler ? w.content.handlers.get(p.action.handler) : undefined
  if (handler?.type !== 'action' || !handler[what]) return null
  return handler[what](contextFor(w, { ...p, dc: actionDc(w, p.actor, p.action) }, handler.params.parse(p.action.params), { targets: [id] }), id)
}
const contextFor = (w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel' | 'dc'>, params: unknown, of: { targets: string[]; squares?: string[]; at?: Point | null; failed?: string[]; dealt?: number }): ActionContext =>
  w.extend<ActionContext>({
    self: p.actor, params, action: p.action, squares: [], at: null, failed: [], dealt: 0, ...of, casterLevel: p.casterLevel, dc: p.dc,
    value: w.valueFor((expr) => actionValue(w, p, expr)),
    note: (text: string, data: Record<string, Json> = {}) => w.log({ type: 'note', who: p.actor, feature: p.action.id, text, data }),
  })
/** Why somebody is out of reach of it: too far, behind a wall, unseen. Null: within. */
export function reachProblem(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>, id: string): string | null {
  const { target } = p.action
  if (!w.state.encounter || id === p.actor) return null
  if (!sees(w, p.actor, id)) return 'cannot be seen'
  if (target.range === 'weapon') return w.rule(p.actor, 'can-attack') ? canReach(w, p.actor, id, mainWeapon(w, p.actor)) : 'cannot attack now'
  const to = space.squaresOf(w, id)
  const beyond = isBeyond(w, p)
  const near = handsOf(w, p).filter((hand) => !beyond(space.squaresOf(w, hand), to))
  if (near.length === 0) return 'out of range'
  return near.some((hand) => space.hasLine(space.map(w), space.squaresOf(w, hand), to)) ? null : 'no line of effect'
}
/** Who does the touching: whoever casts, or a companion that carries it for them. */
const handsOf = (w: World, { actor, action }: Pick<Performance, 'actor' | 'action'>): string[] =>
  (action.spell === undefined && !action.tags.includes('carried')) || action.target.range !== 'touch' ? [actor]
    : [actor, ...w.present().filter((id) => w.creature(id).link?.to === actor && w.isUp(id) && w.rule(id, 'carries-touch') && w.rule(id, 'can-act'))]
function isBeyond(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>): (from: Point[], to: Point[]) => boolean {
  const [m, range] = [space.map(w), rangeOf(w, p)]
  return p.action.target.range === 'touch' ? (from, to) => !space.withinReach(m, from, to, range) : (from, to) => space.distanceOf(m, from, to) > range
}
const distinct = (parts: Point[][]): Point[] => (parts.length === 1 ? parts[0]! : [...new Map(parts.flat().map((p) => [space.keyOf(p), p])).values()])
/** Every square on which it reaches somebody from here, or where its area can begin. Empty if there is no such limit: it stays with whoever does it, only takes a direction, or reaches the whole map. */
export function rangeSquares(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>): Point[] {
  const { kind, range } = p.action.target
  if (kind === 'self' || kind === 'cone' || kind === 'line' || range === 0) return []
  return range === 'weapon' ? weaponSquares(w, p.actor, mainWeapon(w, p.actor)) : distinct(handsOf(w, p).map((hand) => space.withinLimits(w, hand, isBeyond(w, p))))
}
export function areaOf(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel' | 'from'>, at: Point | undefined): Point[] {
  const { target } = p.action
  const size = actionValue(w, p, target.size)
  const m = space.map(w)
  if (target.kind === 'burst') {
    if (p.from && !at) return space.burstFrom(m, p.from, size)
    if (target.range === 0 && !p.from) return space.burstAround(w, p.actor, size)
    return at ? space.burst(m, at, size) : []
  }
  if (target.kind === 'square') return at ? space.squaresAt(m, at, 1) : []
  if (!at) return []
  return target.kind === 'cone' ? space.cone(w, p.actor, at, size) : target.kind === 'line' ? space.line(w, p.actor, at, size) : []
}
export function aimProblem(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>, aim: Aim): string | null {
  const { target } = p.action
  const calm = w.state.encounter ? null : onlyInFight(p.action)
  if (calm) return calm
  if (target.kind === 'self') return askHandler(w, p, 'refuses', p.actor)
  if (target.kind === 'creature' || target.kind === 'creatures' || p.action.shots !== undefined) {
    const targets = aim.targets ?? []
    if (targets.length === 0) return 'needs a target'
    if (targets.length > maxTargets(w, p)) return `at most ${maxTargets(w, p)} targets`
    for (const id of targets) {
      const problem = targetProblem(w, p, id)
      if (problem) return `${w.name(id)}: ${problem}`
    }
    return null
  }
  if (target.kind === 'burst' && target.range === 0) return null
  if (!aim.at) return 'needs a place'
  if (target.kind === 'cone' || target.kind === 'line') return null
  const m = space.map(w)
  if (!space.contains(m, aim.at)) return 'outside of the map'
  const from = space.squaresOf(w, p.actor)
  const near = target.kind === 'burst'
    ? space.around(aim.at).filter((s) => space.isOpen(m, s))
    : [aim.at]
  if (near.length === 0) return 'inside a wall'
  if (isBeyond(w, p)(from, near)) return 'out of range'
  return near.some((s) => space.hasLine(m, from, [s])) ? null : 'no line of effect'
}

/** What an action is, in words that modifiers can ask for. */
export const tagsOf = (action: Action): string[] => [...action.tags, ...(action.spell ? ['spell', action.spell.school, ...action.spell.descriptors] : [])]

export function perform(w: World, given: Performance): void {
  // A thing does it the way it was built, whoever pulls the lever.
  const p = given.from ? given : { ...given, action: asDoneBy(w, given.actor, given.action) }
  const { actor, action, aim } = p
  const turned = action !== given.action ? { energy: energyOf(w, actor) } : {}
  const inFight = w.state.encounter !== null
  // Meant for enemies, or it hurts and is aimed: whoever gets it from a friend is one no longer.
  if (inFight && action.target.kind.startsWith('creature') && (action.target.who === 'enemies' || action.damage.length > 0)) for (const id of new Set(aim.targets ?? [])) breakPeace(w, actor, id)
  const area = areaFor(w, p, aim)
  const squares = area.map(space.keyOf)
  const caught = caughtBy(w, p, aim, area)
  if (action.spell) w.log({ type: 'cast', caster: actor, spell: action.id, ...turned, at: aim.at ?? null, targets: [...new Set(caught)], squares })
  else w.log({ type: 'used', actor, action: action.id, targets: [...new Set(caught)], squares })

  const targets = action.shots !== undefined ? spread(caught, maxTargets(w, p)) : caught
  const tags = [...new Set([...p.tags, ...tagsOf(action)])]
  const shared = action.target.kind !== 'creature' && action.shots === undefined ? rollDamage(w, p) : null
  // One roll for everyone in an area.
  const healed = action.heal && action.target.kind !== 'creature' && targets.length > 0 ? rollHealing(w, p) : null
  const saved = new Map<string, boolean>()
  const resisted = new Map<string, boolean>()
  const failed: string[] = []
  const reached: string[] = []

  let bonusGiven = false
  let dealt = 0

  for (const target of targets) {
    if (w.creature(target).dead && !action.tags.includes('targets-dead')) continue
    if (action.spell?.resistance && !resisted.has(target)) resisted.set(target, resists(w, p, target, tags))
    if (resisted.get(target)) continue
    const immuneTo = tags.find((tag) => !w.content.has(`damage-type.${tag}`) && w.rule(target, `immune.${tag}`))
    if (immuneTo) {
      w.log({ type: 'immune', target, to: immuneTo })
      continue
    }
    let critical = false
    if (rollsTouch(w, p, target)) {
      const outcome = touchAttack(w, p, target, tags)
      if (outcome === 'miss') continue
      critical = outcome === 'critical'
    }
    const willing = action.save?.harmless === true && w.isAlly(actor, target)
    if (action.save && !willing && !saved.has(target)) saved.set(target, w.save(target, action.save.type, goalOfSave(w, p, target), { source: actor, against: action.name, tags }))
    const success = saved.get(target) ?? false
    if (action.save && !success) failed.push(target)
    reached.push(target)
    if (success && action.save?.effect === 'negates') {
      applyAll(w, p, target, 'succeeded')
      continue
    }
    const parts = shared ? shared.filter((d) => hurts(w, d, target)).map(({ only: _only, except: _except, ...d }) => d) : rollDamageAgainst(w, p, target)
    if (parts.length > 0) {
      const { total: extra, parts: plus } = w.stat(actor, 'damage.spell', { tags, target })
      // An area takes the bonus with its one roll; of several missiles or rays only the first that strikes gets it.
      if (extra > 0 && action.spell && (shared || !bonusGiven)) parts[0] = { ...parts[0]!, amount: parts[0]!.amount + extra, plus: [...(parts[0]!.plus ?? []), ...plus] }
      bonusGiven = true
      // A ray counts as a weapon: what adds to the damage of weapons adds to it, on every hit.
      const ray = action.attack === 'ranged-touch' ? w.stat(actor, 'damage.weapon', { tags: [...new Set(touchTags(w, actor, target, true, tags))], target }) : null
      if (ray && ray.total !== 0) parts[0] = { ...parts[0]!, amount: Math.max(1, parts[0]!.amount + ray.total * (critical ? 2 : 1)), plus: [...(parts[0]!.plus ?? []), ...ray.parts] }
      if (critical) parts.push(...rollDamageAgainst(w, p, target).map((d) => ({ ...d, label: `${d.label} (critical)`, extra: 1 })))
      const reflex = action.save?.type === 'ref' && action.save.effect === 'half'
      const none = reflex && success && Boolean(w.rule(target, 'evasion', { tags }))
      const half = action.save?.effect === 'half' && (success || (reflex && Boolean(w.rule(target, 'improved-evasion', { tags }))))
      if (none) w.log({ type: 'note', who: target, feature: action.id, text: 'evades', data: {} })
      else {
        const most = Math.max(0, w.hp(target) + w.stat(target, 'score.con').total)
        dealt += Math.min(most, w.damage({ target, source: actor, parts, tags, half, critical, touches: squares.length === 0 }))
      }
    }
    if (action.heal) {
      const amount = healed ?? rollHealing(w, p)
      if (w.rule(target, 'heals-from-negative') && action.tags.includes('positive')) {
        w.damage({ target, source: actor, parts: [{ amount, type: 'positive', label: action.name }], tags, half: success })
      } else w.heal(target, amount, actor)
    }
    if (action.aid) giveAid(w, actor, action, target)
    applyAll(w, p, target, success ? 'succeeded' : 'failed')
  }

  if (shared && squares.length > 0) {
    hurtThings(w, actor, squares, shared)
    for (const type of new Set(shared.map((d) => d.type))) touchGround(w, { type, squares, by: actor, amount: shared.reduce((sum, d) => sum + (d.type === type ? d.amount : 0), 0), spared: caught })
  }
  if (action.zone && squares.length > 0) createZone(w, p, squares)
  if (action.pours) {
    const { ground, duration } = typeof action.pours === 'string' ? { ground: action.pours, duration: undefined } : action.pours
    // Thrown at somebody, it lands under their feet.
    const wet = squares.length > 0 || !w.state.encounter ? squares : [...new Set(reached.flatMap((id) => space.squaresOf(w, id).map(space.keyOf)))]
    pour(w, ground, wet, { source: actor, state: { casterLevel: p.casterLevel, dc: p.dc, spellLevel: p.level }, ...(duration === undefined ? {} : { ends: w.endsFor(duration, actor, { casterLevel: p.casterLevel }) }) })
  }
  // What takes more than a free action is not switched on anew each round.
  if (action.toggle) toggle(w, actor, action.toggle, action.cost === 'free' ? aim.lasts : 'locked', paidByRound(action))
  if (action.handler) {
    const handler = w.content.handlers.get(action.handler)
    if (handler?.type !== 'action') throw new Error(`there is no action handler "${action.handler}"`)
    handler.run(contextFor(w, p, handler.params.parse(action.params), { targets: [...new Set(reached)], squares, at: aim.at ?? null, failed, dealt }))
  }
}
type Reach = Pick<Performance, 'actor' | 'action' | 'casterLevel' | 'from'>
export const areaFor = (w: World, p: Reach, aim: Aim): Point[] => (w.state.encounter && ['burst', 'cone', 'line', 'square'].includes(p.action.target.kind) ? areaOf(w, p, aim.at) : [])
/** Everybody an action reaches, before any roll. */
export function caughtBy(w: World, p: Reach, aim: Aim, area = areaFor(w, p, aim)): string[] {
  if (p.action.target.kind === 'self') return [p.actor]
  // Nobody has a square between fights: whoever gives the order says who is near enough.
  if (area.length === 0) return (aim.targets ?? []).filter((id) => p.action.target.kind !== 'burst' || affected(w, p, id))
  const squares = new Set(area.map(space.keyOf))
  return w.present().filter((id) => affected(w, p, id) && reaches(w, p, aim, squares, space.squaresOf(w, id)))
}
function reaches(w: World, p: Reach, aim: Aim, squares: ReadonlySet<string>, own: Point[]): boolean {
  const within = own.some((s) => squares.has(space.keyOf(s)))
  const doer = w.state.encounter!.positions[p.actor]
  if (!own[0]?.down && !doer?.down) return within
  const { target } = p.action
  if (target.kind !== 'burst') return within && space.levelWith(p.from ? undefined : doer, own[0])
  if (!own[0]?.down) return within
  const [m, size] = [space.map(w), actionValue(w, p, target.size)]
  if (target.range !== 0 && aim.at) return within && space.burstReachesDown(m, aim.at, size, own)
  const from = p.from ?? space.squaresOf(w, p.actor)
  return space.distanceOf(m, from, own) <= size && space.hasLine(m, from, own)
}
function affected(w: World, p: Pick<Performance, 'actor' | 'action'>, id: string): boolean {
  const { target } = p.action
  if (w.creature(id).dead || (!target.self && id === p.actor)) return false
  if (target.who !== 'anyone' && w.isAlly(p.actor, id) !== (target.who === 'allies')) return false
  return (target.only.length === 0 || w.is(id, target.only)) && !w.is(id, target.except)
}
/** Distributes missiles evenly over the chosen targets. */
const spread = (targets: string[], shots: number): string[] => (targets.length === 0 ? [] : Array.from({ length: shots }, (_, i) => targets[i % targets.length]!))

type Aimed = DamagePart & { only: string[]; except: string[] }
const hurts = (w: World, d: { only: string[]; except: string[] }, target: string): boolean => (d.only.length === 0 || w.is(target, d.only)) && !w.is(target, d.except)
function rollDamageAgainst(w: World, p: Performance, target: string): DamagePart[] {
  const damage = p.action.damage.filter((d) => hurts(w, d, target))
  return rollDamage(w, { ...p, action: { ...p.action, damage } }).map(({ only: _only, except: _except, ...d }) => d)
}
/** The dice of an action with what is added to them. */
function rollOf(w: World, p: Performance, { dice, times, bonus }: { dice?: string | undefined; times?: number | string | undefined; bonus?: number | string | undefined }, use: RollUse): number {
  const [count, added] = [actionValue(w, p, times, 1), actionValue(w, p, bonus)]
  // Without dice there is still the bonus.
  return w.roll(dice!, p.actor, p.action.name, count, { use, bonus: added, label: /caster\.level/.test(String(bonus)) ? 'caster level' : /class\./.test(String(bonus)) ? 'class level' : 'bonus' })
}
const rollHealing = (w: World, p: Performance): number => rollOf(w, p, p.action.heal!, 'healing')
function rollDamage(w: World, p: Performance): Aimed[] {
  return p.action.damage.map((d) => {
    const more = d.dice ? moreByDice(w, p.actor, p.action, parseDice(d.dice).count * actionValue(w, p, d.times, 1), p.tags) : { total: 0, parts: [] }
    return {
      only: d.only, except: d.except,
      amount: (d.dice ? rollOf(w, p, d, 'damage') : actionValue(w, p, d.bonus)) + more.total,
      type: d.type, label: p.action.name, ...(more.total === 0 ? {} : { plus: more.parts }),
    }
  })
}
/** What somebody adds to a spell for each of so many dice, such as those with the blood of a dragon. */
export function moreByDice(w: World, who: string, action: Action, dice: number, tags: readonly string[] = []): { total: number; parts: CountedPart[] } {
  if (!action.spell || dice <= 0) return { total: 0, parts: [] }
  const { total, parts } = w.stat(who, 'damage.die', { tags: [...new Set([...tags, ...tagsOf(action)])] })
  return { total: total * dice, parts: parts.map((part) => ({ ...part, value: part.value * dice })) }
}
function applyAll(w: World, p: Performance, target: string, result: 'failed' | 'succeeded'): void {
  // What comes later, such as the acid that goes on burning, is of the same energy.
  const own = p.action.spell && !p.from ? energyOf(w, p.actor) : ''
  const energy = [...p.action.damage.map((d) => d.type), ...(p.action.spell?.descriptors ?? [])].includes(own) ? own : ''
  for (const entry of p.action.apply) {
    if (p.action.save && entry.save !== 'always' && entry.save !== result) continue
    const to = entry.to === 'self' ? p.actor : target
    if (entry.fresh && w.has(to, entry.feature)) continue
    const state: Record<string, Json> = { casterLevel: p.casterLevel, spellLevel: p.level, dc: p.dc, ...(p.action.spell ? { spell: p.action.id, ...(energy ? { energy } : {}) } : {}) }
    for (const [key, value] of Object.entries(entry.state)) state[key] = actionValue(w, p, value)
    w.applyFeature(to, entry.feature, { source: p.actor, duration: entry.duration, state, query: { casterLevel: p.casterLevel } })
  }
}
/** Whether it takes a roll to touch them. A friend holds still for a hand, but nobody holds still for a ray. */
export const rollsTouch = (w: World, { actor, action }: Pick<Performance, 'actor' | 'action'>, target: string): boolean => action.attack !== undefined && !(action.attack === 'melee-touch' && w.isAlly(actor, target))
/** What a touch attack is, for whatever helps or hinders it. */
const touchTags = (w: World, actor: string, target: string, ranged: boolean, tags: string[]): string[] =>
  [...tags, ranged ? 'ranged' : 'melee', 'touch', ...(losesDex(w, target, actor) ? ['denied-dex'] : []), ...(w.distance(actor, target) <= 30 ? ['within-30'] : [])]
/** A touch attack before the roll. */
export function previewTouch(w: World, p: Pick<Performance, 'actor' | 'action'>, target: string, tags: string[]): { attack: ReturnType<typeof stack>; ac: Total; veil: Veil | null; tags: string[]; ranged: boolean; roll: Roll } {
  const ranged = p.action.attack === 'ranged-touch'
  const attackTags = touchTags(w, p.actor, target, ranged, tags)
  const query: Query = { tags: attackTags, target, ability: ranged ? 'dex' : 'str' }
  const extra: Part[] = []
  if (ranged && w.state.encounter) {
    const penalty = Number(w.rule(p.actor, 'into-melee-penalty', query))
    if (engaged(w, target, p.actor) && penalty !== 0) extra.push({ value: penalty, type: 'untyped', label: 'into melee', source: 'situation/into melee' })
  }
  const attack = stack([...w.stat(p.actor, 'attack', query).parts, ...extra])
  const ac = w.stat(target, 'ac', { tags: [...attackTags, ...(attackTags.includes('denied-dex') ? ['flat-footed'] : [])], target: p.actor })
  const cover = ranged && w.state.encounter && space.coverFor(w, p.actor, target, true) === 1 && !w.rule(p.actor, 'ignores-cover', query) ? 4 : 0
  const immune = p.action.damage.length === 0 || spared(w, target, p.actor, attackTags)
  return { attack, ac, veil: veilOver(w, p.actor, target, query), tags: attackTags, ranged, roll: { goal: ac.total + cover, bonus: attack.total, threat: immune ? 21 : 20 } }
}
/** What the target has to reach. Somebody who is on their guard has it easier with some spells. */
export const goalOfSave = (w: World, p: Pick<Performance, 'actor' | 'action' | 'dc'>, target: string): number =>
  p.dc - (p.action.save?.wary !== undefined && w.state.encounter && !w.isAlly(target, p.actor) ? p.action.save.wary : 0)
/**
 * How likely something gets through before any roll: whether spell resistance lets it pass, and on which sides of the die the target fails its save.
 * It is the target who throws that die, so the faces are painted for whoever acts: a face that fails is a good one. Null: there is no save to fail.
 */
export function previewSave(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel' | 'dc'>, target: string, tags: string[]): { roll: Roll; parts: Total['parts']; resistance: number; passes: number } | null {
  const { save } = p.action
  if (!save || (save.harmless && w.isAlly(p.actor, target))) return null
  const stat = w.stat(target, `save.${save.type}`, { tags: [save.type, ...tags], target: p.actor })
  const roll = { goal: goalOfSave(w, p, target), bonus: stat.total, one: Boolean(w.rule(target, 'natural-one-misses')), twenty: Boolean(w.rule(target, 'natural-twenty-hits')) }
  return { roll, parts: stat.parts, ...previewResistance(w, p, target, tags) }
}
/** Spell resistance before the roll: how much there is, and the share of rolls that get past it. */
export function previewResistance(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>, target: string, tags: string[]): { resistance: number; passes: number } {
  if (!p.action.spell?.resistance || (w.isAlly(p.actor, target) && p.action.save?.harmless)) return { resistance: 0, passes: 1 }
  const resistance = Math.max(0, ...w.modifiers(target, 'spell-resistance', { tags, target: p.actor }).map((m) => m.value))
  const bonus = resistance === 0 ? 0 : w.stat(p.actor, 'spell-penetration', { tags, target, casterLevel: p.casterLevel }).total
  return { resistance, passes: resistance === 0 ? 1 : Math.max(0, Math.min(20, 21 + bonus - resistance)) / 20 }
}
/**
 * Whether it works on them without any roll, once it gets there: no touch attack, no save, and something that is sure to reach them. Spell resistance, armor and concentration come before that.
 * What the code behind an action does nobody can see from here, so it has to say `certain` itself.
 */
export function worksWithoutRoll(w: World, p: Pick<Performance, 'actor' | 'action'>, target: string): boolean {
  const { action } = p
  if (rollsTouch(w, p, target) || action.aid || (action.save && !(action.save.harmless && w.isAlly(p.actor, target))) || outcomeFor(w, p.actor, action, target).does === 'nothing') return false
  if (action.handler) {
    const handler = w.content.handlers.get(action.handler)
    return handler?.type === 'action' && handler.certain === true
  }
  return action.damage.length > 0 || action.heal !== undefined
    || action.apply.some((a) => a.to === 'target' && !w.content.feature(a.feature).tags.some((tag) => w.rule(target, `immune.${tag}`)))
}
/** What keeps an action from doing anything to this one, such as "fire", or null. */
export const immunityTo = (w: World, action: Action, target: string): string | null => tagsOf(action).find((tag) => !w.content.has(`damage-type.${tag}`) && w.rule(target, `immune.${tag}`)) ?? null
/** What an action does to somebody in the end, and the damage type or tag that decides it, if it is their nature that turns it around. */
export interface Outcome { does: 'harms' | 'helps' | 'nothing'; why: string | null }
/** Healing harms the undead, and fire helps whoever it heals: who is a sensible target follows from what a creature is, never from a list. */
export function outcomeFor(w: World, actor: string, given: Action, target: string): Outcome {
  const action = asDoneBy(w, actor, given)
  const { only, except } = action.target
  if ((only.length > 0 && !w.is(target, only)) || w.is(target, except)) return { does: 'nothing', why: null }
  const immune = immunityTo(w, action, target)
  if (immune) return { does: 'nothing', why: immune }
  if (action.heal) return action.tags.includes('positive') && w.rule(target, 'heals-from-negative') ? { does: 'harms', why: 'positive' } : { does: 'helps', why: null }
  const kind = isHarmful(action) ? 'harms' : 'helps'
  if (action.damage.length === 0) {
    const given = action.apply.filter((a) => a.to === 'target')
    // Whoever is immune to all it would put on them does not care.
    const shrug = (feature: string) => w.content.feature(feature).tags.find((tag) => w.rule(target, `immune.${tag}`))
    if (!action.handler && !action.toggle && given.length > 0 && given.length === action.apply.length && given.every((a) => shrug(a.feature))) return { does: 'nothing', why: shrug(given[0]!.feature)! }
    return { does: kind, why: null }
  }
  const query = { tags: tagsOf(action), target: actor }
  const fates = action.damage.filter((d) => hurts(w, d, target)).map((d) => ({ type: d.type, ...damageFate(w, target, [d.type], query, Boolean(w.rule(actor, 'ignores-immunity', { ...query, target }))) }))
  if (fates.some((f) => f.fate === 'hurts')) return { does: 'harms', why: null }
  const heals = fates.find((f) => f.fate === 'heals')
  if (heals) return { does: 'helps', why: heals.type }
  return action.apply.some((a) => a.to === 'target') ? { does: 'harms', why: null } : { does: 'nothing', why: fates[0]?.type ?? null }
}
/** Why it leaves somebody cold wherever they stand, in a few small words, or null: what they are, how strong they are, what they are immune to, or that they have no wounds. */
export function unmoved(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel'>, id: string): string | null {
  const { target, heal, apply, handler } = p.action
  if (target.only.length > 0 && !w.is(id, target.only)) return `not ${target.only.join(' or ')}`
  const spared = target.except.find((kind) => w.is(id, [kind]))
  if (spared) return spared
  if (target.maxHitDice !== undefined && w.stat(id, 'level').total > actionValue(w, p, target.maxHitDice)) return `over ${actionValue(w, p, target.maxHitDice)} hit dice`
  const outcome = outcomeFor(w, p.actor, p.action, id)
  if (outcome.does === 'nothing') return outcome.why ? `immune to ${outcome.why}` : 'unaffected'
  return heal && apply.length === 0 && !handler && outcome.does === 'helps' && w.creature(id).damage === 0 ? 'unhurt' : null
}
function touchAttack(w: World, p: Performance, target: string, tags: string[]): 'hit' | 'critical' | 'miss' {
  const { attack, ac, veil: hidden, tags: attackTags, ranged, roll: { goal: against, threat } } = previewTouch(w, p, target, tags)
  const roll = w.d20(p.actor, 'attack', attackTags)
  const total = roll.natural + attack.total + roll.bonus
  let hit = roll.natural !== 1 && (roll.natural === 20 || total >= against)
  const veil = hit && hidden ? { ...hidden, rolled: w.die(100) } : null
  const concealed = veil !== null && veil.rolled <= veil.chance
  if (concealed) hit = false
  let critical = false
  let confirm: Confirmation | null = null
  if (hit && roll.natural >= threat!) {
    const second = w.d20(p.actor, 'confirm', attackTags)
    confirm = { natural: second.natural, bonus: attack.total + second.bonus, total: second.natural + attack.total + second.bonus, parts: attack.parts }
    critical = second.natural === 20 || (second.natural !== 1 && confirm.total >= against)
  }
  let negated = false
  if (hit) negated = w.emit('attack.hit', { attacker: p.actor, target, weapon: p.action.id, tags: attackTags, natural: roll.natural, bonus: attack.total + roll.bonus, total, ac: against, critical, negated: false }).negated
  w.log({
    type: 'attack', attacker: p.actor, target, weapon: p.action.id, label: p.action.name, ranged, touch: true, opportunity: false, natural: roll.natural, bonus: attack.total + roll.bonus, total, ac: against,
    outcome: negated ? 'negated' : critical ? 'critical' : hit ? 'hit' : concealed ? 'concealed' : 'miss', confirm, parts: attack.parts, acParts: ac.parts, ...(veil ? { veil } : {}),
    faces: facesOf({ goal: against, bonus: attack.total + roll.bonus, threat: threat! }),
  })
  if (!hit) w.emit('attack.missed', { attacker: p.actor, target, weapon: p.action.id, tags: attackTags, natural: roll.natural, bonus: attack.total + roll.bonus, total, ac: against })
  return !hit || negated ? 'miss' : critical ? 'critical' : 'hit'
}
function resists(w: World, p: Performance, target: string, tags: string[]): boolean {
  if (w.isAlly(p.actor, target) && p.action.save?.harmless) return false
  const resistance = Math.max(0, ...w.modifiers(target, 'spell-resistance', { tags, target: p.actor }).map((m) => m.value))
  if (resistance === 0) return false
  const { total: bonus, parts } = w.stat(p.actor, 'spell-penetration', { tags, target, casterLevel: p.casterLevel })
  const roll = w.d20(p.actor, 'spell resistance', tags)
  const total = roll.natural + bonus + roll.bonus
  w.log({ type: 'check', actor: p.actor, target, check: 'spell-resistance', natural: roll.natural, bonus: bonus + roll.bonus, total, dc: resistance, success: total >= resistance, parts, faces: facesOf({ goal: resistance, bonus: bonus + roll.bonus, one: false, twenty: false }) })
  if (total >= resistance) return false
  w.log({ type: 'resisted', target, caster: p.actor, spell: p.action.id, total, resistance })
  w.emit('spell.resisted', { target, caster: p.actor, spell: p.action.id })
  return true
}
export function createZone(w: World, p: Pick<Performance, 'actor' | 'action' | 'casterLevel' | 'dc' | 'level'>, squares: string[]): string {
  const { zone } = p.action
  if (!zone) throw new Error('this action has no zone')
  const id = w.newId('zone')
  w.state.zones[id] = { id, name: p.action.name, source: p.actor, squares, difficult: zone.difficult }
  w.addInstance({
    id: `${id}/effect`, feature: zone.feature, bearer: { kind: 'zone', id }, source: p.actor, ends: w.endsFor(zone.duration, p.actor, { casterLevel: p.casterLevel }),
    state: { ...structuredClone(w.content.feature(zone.feature).state), casterLevel: p.casterLevel, dc: p.dc, spellLevel: p.level },
  })
  w.log({ type: 'zone', zone: id, name: p.action.name, squares })
  return id
}
const stancesOf = (w: World, id: string, feature: string) => Object.values(w.state.instances).filter((i) => i.feature === feature && i.bearer.kind === 'creature' && i.bearer.id === id)
/** A stance is on and stays on until somebody switches it off, not only for this round. */
export const isLocked = (w: World, id: string, feature: string): boolean => stancesOf(w, id, feature).some((i) => i.ends.every((e) => e.on === 'combat-end'))
/** On or off. Locking what is on only for this round keeps it on. Without `lasts`, and between fights, where there are no rounds, it stays on until it is switched off. */
export function toggle(w: World, id: string, feature: string, lasts?: Lasts, forFight = false): void {
  if (lasts === 'locked' && !forFight && w.has(id, feature) && !isLocked(w, id, feature)) {
    for (const instance of stancesOf(w, id, feature)) instance.ends = []
    return w.touch()
  }
  const ends: Ends[] = lasts === 'round' && w.state.encounter ? [...w.endsFor({ rounds: 1 }, id), { on: 'combat-end' }] : forFight ? [{ on: 'combat-end' }] : []
  if (!w.removeFeature(id, feature, 'switched off')) w.applyFeature(id, feature, { source: id, ends })
}

// ---- casting ----

export interface CastOption {
  book: string
  spell: string
  /** Level of the slot. */
  level: number
  /** How often it can still be cast. */
  left: number
  /** So many of them take no slot, but a use of something else. */
  lent?: number
  casterLevel: number
  dc: number
}
export function castable(w: World, id: string): CastOption[] {
  const options: CastOption[] = []
  const creature = w.creature(id)
  for (const book of spellbooks(w, id)) {
    const state = creature.spellbooks[book.id] ?? { known: [], prepared: [], spent: [], copied: [], fresh: false }
    const add = (spell: string, level: number, left: number) => options.push({ book: book.id, spell, level, left, casterLevel: casterLevel(w, id, book, spell), dc: spellDc(w, id, book, spell, level) })
    for (const spell of cantripsOf(w, book)) add(spell, 0, Infinity)
    if (book.casting.kind === 'prepared') {
      const counted = new Map<string, CastOption>()
      const { takes } = fitOf(w, id, book)
      // Without the ring that gave a slot, the last spell prepared for this level has to wait.
      const open = book.slots.map((count, level) => Math.max(0, count - (state.spent[level] ?? 0) - state.prepared.reduce((sum, p) => sum + (p.level === level && p.used ? takes(p.spell) : 0), 0)))
      const ready = book.slots.map((_, level) => Math.min(open[level]!, state.prepared.filter((p) => p.level === level && !p.used).length))
      for (const { spell, level, used } of withoutCantrips(state.prepared)) {
        if (spellLevelIn(w, book, spell) === null) continue
        const key = `${spell}/${level}`
        const known = counted.get(key)
        const left = used || (open[level] ?? 0) < takes(spell) ? 0 : 1
        if (left === 1) open[level]! -= takes(spell)
        if (known) known.left += left
        else {
          add(spell, level, left)
          counted.set(key, options.at(-1)!)
        }
      }
      for (const { spell, level: needs } of book.conversions) {
        if (book.forbidden.includes(spell)) continue
        for (let level = needs; level < book.slots.length; level++) {
          const left = ready[level]!
          // Its own level stays in the list with nothing left, as with everybody else who casts.
          if ((left > 0 || (level === needs && (book.slots[level] ?? 0) > 0)) && !counted.has(`${spell}/${level}`)) add(spell, level, left)
        }
      }
    } else {
      for (const spell of new Set([...state.known, ...state.copied, ...book.extra.map((e) => e.spell)])) {
        const needs = spellLevelIn(w, book, spell)
        if (!needs) continue
        for (let level = needs; level < book.slots.length; level++) {
          const left = (book.slots[level] ?? 0) - (state.spent[level] ?? 0)
          if (level === needs || left > 0) add(spell, level, Math.max(0, left))
        }
      }
    }
    for (const { spell, level, uses } of book.lent ?? []) {
      const lent = book.forbidden.includes(spell) ? 0 : w.usesLeft(id, uses)
      if (lent < 1) continue
      const there = options.find((it) => it.book === book.id && it.spell === spell && it.level === level)
      if (there) Object.assign(there, { left: there.left + lent, lent: (there.lent ?? 0) + lent })
      else { add(spell, level, lent); options.at(-1)!.lent = lent }
    }
  }
  return options
}
export function casterLevel(w: World, id: string, book: Book, spell: string): number {
  return w.stat(id, 'caster-level', { casterLevel: book.casterLevel, tags: spellTags(w, id, spell, book) }).total
}
export function spellDc(w: World, id: string, book: Book, spell: string, _slot: number): number {
  return 10 + (spellLevelIn(w, book, spell) ?? 0) + w.mod(id, book.casting.ability) + w.stat(id, 'spell-dc', { tags: spellTags(w, id, spell, book) }).total
}
export function concentrate(w: World, id: string, book: Book | null, dc: number, reason: string, tags: string[] = []): boolean {
  if (!w.rule(id, 'spells-provoke-concentration')) return true
  const before = w.emit('concentration.before', { caster: id, dc, reason, automatic: null })
  const stat = concentration(w, id, book, reason, tags)
  let natural = 0
  let total = stat.total
  if (before.automatic === null) {
    const roll = w.d20(id, 'concentration', tags)
    natural = roll.natural
    total += roll.natural + roll.bonus
  }
  const event = w.emit('concentration.after', { caster: id, dc: before.dc, reason, success: before.automatic ?? total >= before.dc })
  w.log({ type: 'check', actor: id, check: 'concentration', natural, bonus: stat.total, total, dc: before.dc, success: event.success, parts: stat.parts,
    faces: natural === 0 ? '' : facesOf({ goal: before.dc, bonus: total - natural, one: false, twenty: false }) })
  return event.success
}
/** A spell cast defensively, before the roll: what it takes to keep it, and the share of rolls that do. Null: nobody has to roll. */
export function previewDefensive(w: World, id: string, book: Book, spell: string, level: number): { bonus: number; dc: number; passes: number } | null {
  if (!w.rule(id, 'spells-provoke-concentration')) return null
  const { bonus, dc } = { bonus: concentration(w, id, book, 'defensive', ['defensive']).total, dc: defensiveDc(w, book, spell, level) }
  return { bonus, dc, passes: goodFaces(facesOf({ goal: dc, bonus, one: false, twenty: false })) / 20 }
}
const defensiveDc = (w: World, book: Book, spell: string, level: number): number => 15 + 2 * (spellLevelIn(w, book, spell) ?? level)
const concentration = (w: World, id: string, book: Book | null, reason: string, tags: string[]): Total =>
  w.stat(id, 'concentration', { casterLevel: book?.casterLevel ?? w.stat(id, 'level').total, ability: book?.casting.ability ?? 'cha', tags: [...tags, reason] })
/** Chance in percent to lose an arcane spell to armor. */
export function spellFailure(w: World, id: string, book: Book, action: Action): number {
  if (!book.casting.arcane || !action.spell?.components.includes('S') || !w.rule(id, 'spell-failure', { tags: [book.id, book.list] })) return 0
  return w.worn(id).reduce((sum, item) => sum + (w.content.item(item.base).armor?.spellFailure ?? 0), 0)
}

type CastCommand = { actor: string; book: string; spell: string; level: number; defensive: boolean } & Aim
export function cast(w: World, command: CastCommand): void {
  const { actor } = command
  const book = spellbooks(w, actor).find((b) => b.id === command.book)!
  const action = actionBy(w, actor, command.spell)
  const base = spellLevelIn(w, book, command.spell) ?? command.level
  const declared = w.emit('spell.declared', { caster: actor, book: book.id, spell: command.spell, level: command.level, prevented: false, keepsSlot: false })
  if (!declared.keepsSlot) useSlot(w, actor, book, command.spell, command.level)
  if (declared.prevented) return
  let lost = false
  if (w.state.encounter) {
    triggerReady(w, 'enemy-casts', actor)
    if (command.defensive) lost = !concentrate(w, actor, book, defensiveDc(w, book, command.spell, command.level), 'defensive', ['defensive'])
    else if (w.rule(actor, 'provokes-by-casting')) {
      const before = w.run.damageTaken[actor] ?? 0
      provoke(w, actor, 'casting')
      const hurt = (w.run.damageTaken[actor] ?? 0) - before
      if (hurt > 0 && w.isUp(actor)) lost = !concentrate(w, actor, book, 10 + hurt + base, 'injured')
    }
  }
  if (!w.isUp(actor) || !w.rule(actor, 'can-act')) return
  if (!lost) {
    const chance = spellFailure(w, actor, book, action)
    if (chance > 0) {
      const rolled = w.die(100)
      w.log({ type: 'roll', roller: actor, purpose: 'arcane spell failure', die: 'd100', results: [rolled], bonus: 0, total: rolled, note: `${chance}%`, use: 'chance' })
      lost = rolled <= chance
    }
  }
  if (lost) return w.log({ type: 'note', who: actor, feature: command.spell, text: 'is lost', data: { lost: true } })
  if (w.state.encounter) {
    const power = { casterLevel: casterLevel(w, actor, book, command.spell), dc: spellDc(w, actor, book, command.spell, command.level) }
    if (w.emit('spell.countering', { caster: actor, book: book.id, spell: command.spell, level: base, ...power, targets: caughtBy(w, { actor, action, ...power }, command), seen: [], countered: false }).countered) return
  }
  if (w.state.encounter && action.cost === '1-round') return begin(w, command, action.rounds)
  complete(w, command)
}
/** Damage during a spell that takes a round can break it. */
export function disturbCast(w: World, id: string, damage: number): void {
  const casting = w.state.encounter?.casting
  const command = casting?.[id] as unknown as Stored | undefined
  if (!casting || !command) return
  if (command.type !== 'cast') {
    const name = command.type === 'use' ? command.action : fight(w).fixtures[command.thing]?.use?.action
    const action = name ? w.content.action(name) : null
    // Whoever loads a catapult only has to stay on their feet.
    if (w.isUp(id) && ((command.type === 'operate' && !action) || action?.tags.includes('steady') || concentrate(w, id, null, 10 + damage, 'injured'))) return
    return lose(w, id)
  }
  const book = spellbooks(w, id).find((b) => b.id === command.book)
  const level = book ? (spellLevelIn(w, book, command.spell) ?? command.level) : command.level
  if (w.isUp(id) && concentrate(w, id, book ?? null, 10 + damage + level, 'injured')) return
  lose(w, id)
}
type Power = Pick<Performance, 'casterLevel' | 'dc' | 'level'>
/** What is kept while it is not done: the command itself, and how many rounds are left. Older saves have no numbers. */
type Stored = ((CastCommand & { type: 'cast' }) | ({ type: 'use'; actor: string; action: string; /** It comes from an item, and is as strong as that. */ power?: Power } & Aim) | ({ type: 'operate'; actor: string; thing: string } & Aim)) & { left?: number; of?: number }
/** Begins something that takes whole turns. */
export function begin(w: World, command: object, rounds: number): void {
  const { actor } = command as { actor: string }
  fight(w).casting[actor] = { ...structuredClone(command), left: rounds, of: rounds } as unknown as Record<string, Json>
  report(w, actor, 'begun')
}
function report(w: World, id: string, change: EventOf<'work'>['change']): void {
  const work = pendingWork(w).find(({ who }) => who === id)
  if (work) w.log({ type: 'work', ...work, change })
}
/** Broken off, by a blow or by choice. */
export function lose(w: World, id: string): void {
  report(w, id, 'lost')
  delete fight(w).casting[id]
}
/** Just before the caster's turn, a spell that takes a round is done. */
export function finishCast(w: World, id: string): void {
  const casting = w.state.encounter?.casting
  const command = casting?.[id] as unknown as Stored | undefined
  if (!casting || !command) return
  const can = w.isUp(id) && w.rule(id, 'can-act') && (command.type === 'cast' ? spellbooks(w, id).some((b) => b.id === command.book) : command.type === 'use' || operateProblem(w, command) === null)
  if (!can) return lose(w, id)
  if ((command.left ?? 1) > 1) {
    casting[id]!['left'] = command.left! - 1
    return report(w, id, 'goes-on')
  }
  report(w, id, 'done')
  delete casting[id]
  const { round, finished } = fight(w)
  const what = command.type === 'cast' ? command.spell : command.type === 'use' ? command.action : command.thing
  // A thing that is used says so itself, however long it took.
  if (command.type !== 'operate') finished.push({ who: id, what, round })
  if (command.type === 'cast') complete(w, command)
  else if (command.type === 'use') command.power ? perform(w, { actor: id, action: w.content.action(command.action), aim: command, ...command.power, tags: ['item'] }) : useAction(w, id, w.content.action(command.action), command)
  else operate(w, command)
}
/** What a save against a special action has to reach. */
/** What a feature offers can ask for its state: `state.dc` is the one of the spell that has put it there. */
export const actionDc = (w: World, actor: string, action: Action): number => (action.save?.dc === undefined ? 10 : w.value(action.save.dc, w.actives(actor).find((it) => it.feature.actions.includes(action.id)), { casterLevel: w.stat(actor, 'level').total }, actor))
/** A special action does what it does, with everything paid. */
export function useAction(w: World, actor: string, given: Action, aim: Aim): void {
  const action = switchesOff(w, actor, given) ? justOff(given) : given
  const casterLevel = w.stat(actor, 'level').total
  perform(w, { actor, action, aim, casterLevel, dc: actionDc(w, actor, action), tags: [], level: 0 })
}
/** What a stance makes of a single attack on somebody, such as a cleave. Null: it stays a plain attack, with this weapon or against them. */
export function insteadOfAttack(w: World, actor: string, target: string, weapon = mainWeapon(w, actor), thrown = false): Action | null {
  if (thrown || weapon !== mainWeapon(w, actor)) return null
  const casterLevel = w.stat(actor, 'level').total
  for (const { feature } of w.actives(actor)) {
    if (!feature.attacksAs) continue
    const p = { actor, action: w.content.action(feature.attacksAs), casterLevel }
    if (targetProblem(w, p, target) === null && shortfall(w, p, target) === null) return p.action
  }
  return null
}
function complete(w: World, command: CastCommand): void {
  const { actor } = command
  const book = spellbooks(w, actor).find((b) => b.id === command.book)!
  const action = w.content.action(command.spell)
  const base = spellLevelIn(w, book, command.spell) ?? command.level
  perform(w, { actor, action, aim: command, casterLevel: casterLevel(w, actor, book, command.spell), dc: spellDc(w, actor, book, command.spell, command.level), tags: spellTags(w, actor, command.spell, book), level: base })
  w.emit('spell.cast', { caster: actor, book: book.id, spell: command.spell, level: command.level, targets: command.targets ?? [], tags: spellTags(w, actor, command.spell, book) })
}
/** Takes the slot, or the prepared spell. */
export function useSlot(w: World, id: string, book: Book, spell: string, level: number): void {
  if (level === 0) return
  const state = bookState(w.creature(id), book.id)
  state.fresh = false
  // What a slot can give comes first.
  const lent = book.lent?.find((it) => it.spell === spell && it.level === level && w.usesLeft(id, it.uses) > 0)
  const option = lent && castable(w, id).find((it) => it.book === book.id && it.spell === spell && it.level === level)
  if (lent && option && option.left <= (option.lent ?? 0)) return void w.spend(id, lent.uses)
  if (book.casting.kind === 'prepared') {
    const slot = state.prepared.find((p) => p.spell === spell && p.level === level && !p.used)
    const other = state.prepared.findLast((p) => p.level === level && !p.used)
    if (slot ?? other) (slot ?? other)!.used = true
  } else {
    while (state.spent.length <= level) state.spent.push(0)
    state.spent[level]!++
  }
}
export { fight, resolveAttack }
