// Traps: who knows of them, whom they hit, and how somebody makes them harmless. docs/cookbook/add-a-trap.md
// A trap is a zone in the state, with one instance that says what kind it is and keeps its memory, as with ground. What is
// hidden about it is a secret with the same id, so it is noticed and searched for like everything else that is hidden.
import { goodFaces, facesOf } from './faces.ts'
import { NOBODY } from './ground.ts'
import type { DamagePart } from './moments.ts'
import type { Json, Trap } from './schema.ts'
import { hide } from './secrets.ts'
import { distanceOf, fromKey, isFloor, keyOf, squaresOf } from './space.ts'
import type { GameState, Instance, Zone, ZoneTrap } from './state.ts'
import { failedAt, triedProblem } from './tries.ts'
import type { World } from './world.ts'

export type TrapState = ZoneTrap['is']
export interface TrapHere { zone: Zone; instance: Instance; trap: Trap; here: ZoneTrap }
export interface TrapLaying {
  /** Its name in the state. Its secret has the same. */
  id: string
  trap: string
  /** Whoever comes onto one of these sets it off. */
  squares: readonly string[]
  /** Which squares it reaches. Without them it is those that set it off. */
  area?: readonly string[] | undefined
  /** The side that does not know of it. Null: everybody sees it. */
  side?: string | null | undefined
  /** How hard it is to find and to disarm, if not as the trap itself says. */
  notice?: number | undefined
  disarm?: number | undefined
  /** The thing it guards: whoever opens it sets it off. `beside`: the squares it is looked for from. */
  guards?: string | undefined
  beside?: readonly string[] | undefined
  is?: TrapState | undefined
  state?: Record<string, Json> | undefined
}
/** For scripts: `ctx.traps`. */
export interface Traps {
  at(id: string): TrapHere | null
  lay(what: TrapLaying): string | null
  /** Arms it, disarms it, or shows it as gone off, without anything happening to anybody. */
  set(id: string, is: TrapState): void
  /** It goes off, because of this one. */
  spring(id: string, who: string): boolean
}
export const trapsOf = (w: World): Traps => ({ at: (id) => trapAt(w, id), lay: (what) => layTrap(w, what), set: (id, is) => setTrap(w, id, is), spring: (id, who) => springTrap(w, who, id) })

export const isTrap = (instance: Pick<Instance, 'feature'>): boolean => instance.feature.startsWith('trap.')
export function trapAt(w: World, id: string): TrapHere | null {
  const [zone, instance] = [w.state.zones[id], w.state.instances[`${id}/effect`]]
  return zone?.trap && instance && isTrap(instance) ? { zone, instance, trap: w.content.trap(instance.feature), here: zone.trap } : null
}

/** Does this side know of it? Whoever has laid it does, and so does everybody else it was not hidden from. */
export function knowsTrap({ secrets }: Pick<GameState, 'secrets'>, zone: Zone, side: string): boolean {
  if (!zone.trap || zone.trap.is === 'sprung') return true
  const secret = secrets[zone.id]
  return !secret || secret.side !== side || secret.found !== null
}

// ---- laying ----

export function layTrap(w: World, { id, trap: what, squares, area = [], side = null, notice, disarm, guards, beside = [], is = 'armed', state = {} }: TrapLaying): string | null {
  w.mustWrite('lay a trap')
  const { encounter } = w.state
  const trap = w.content.trap(what)
  const some = (keys: readonly string[]) => [...new Set(keys)].filter((k) => !encounter || isFloor(encounter.map, fromKey(k)))
  const own = some(squares)
  if (own.length === 0 && guards === undefined) return null
  w.state.zones[id] = { id, name: trap.name, source: NOBODY, squares: own, difficult: false, trap: { is, area: some(area), disarm: disarm ?? null, guards: guards ?? null, by: null, back: null } }
  const instance = `${id}/effect`
  w.state.instances[instance] = { id: instance, feature: trap.id, bearer: { kind: 'zone', id }, source: NOBODY, ends: [], state: { ...structuredClone(trap.state), ...state } }
  // Where it is looked for: in the middle.
  const seen = own.length > 0 ? own : some(beside)
  const middle = seen.map(fromKey).sort((a, b) => a.y - b.y || a.x - b.x)[Math.floor((seen.length - 1) / 2)]
  const known = w.state.secrets[id]
  if (side === null || !middle) delete w.state.secrets[id]
  else {
    const { skill, dc, range, passive } = trap.notice
    hide(w, { id, name: trap.name, text: trap.text ?? '', at: middle, ...(seen.length > 1 ? { around: seen.map(fromKey) } : {}), side, skill, dc: notice ?? dc, range, tags: ['trap'], ...(passive === undefined ? {} : { passive }) })
    // Whoever has found it once knows of it, however often the place is set up.
    if (known) Object.assign(w.state.secrets[id]!, { found: known.found, tried: known.tried, ...(known.rolled ? { rolled: known.rolled } : {}) })
  }
  w.touch()
  return id
}
export function setTrap(w: World, id: string, is: TrapState, by: string | null = null): void {
  w.mustWrite('set a trap')
  const it = trapAt(w, id)
  if (!it || it.here.is === is) return
  Object.assign(it.here, { is, by, back: null })
  w.touch()
  w.log({ type: 'trap', zone: id, name: it.trap.name, change: is, who: by, squares: it.zone.squares })
}

// ---- going off ----

/** Who stands where it reaches. */
export function inTrap(w: World, { zone, here }: TrapHere): string[] {
  if (!w.state.encounter) return []
  const area = new Set(here.area.length > 0 ? here.area : zone.squares)
  return w.present().filter((id) => !w.creature(id).dead && squaresOf(w, id).some((p) => area.has(keyOf(p))))
}
/** It goes off, because of this one. False: it was not armed, or something has stopped it. */
export function springTrap(w: World, who: string, id: string): boolean {
  w.mustWrite('spring a trap')
  const it = trapAt(w, id)
  if (!it || it.here.is !== 'armed') return false
  if (w.emit('trap.triggered', { who, zone: id, trap: it.trap.id, prevented: false }).prevented) return false
  Object.assign(it.here, { is: 'sprung', by: null, back: it.trap.resets ?? null })
  const secret = w.state.secrets[id]
  if (secret) secret.found ??= who
  w.touch()
  w.log({ type: 'trap', zone: id, name: it.trap.name, change: 'sprung', who, squares: it.here.area.length > 0 ? it.here.area : it.zone.squares })
  const hit = it.trap.hits === 'whoever' ? [who] : inTrap(w, it)
  for (const one of hit) if (w.state.creatures[one]?.dead === false && w.state.zones[id]) w.emit('trap.sprung', { who: one, by: who, zone: id, trap: it.trap.id })
  return true
}
/** Somebody has come to another square. Says whether a trap has gone off there. */
export function stepOnTraps(w: World, who: string): boolean {
  let off = false
  for (const zone of Object.values(w.state.zones)) {
    if (zone.trap?.is !== 'armed' || w.state.creatures[who]?.dead !== false || !w.state.encounter?.positions[who]) continue
    if (!squaresOf(w, who).some((p) => zone.squares.includes(keyOf(p))) || !treads(w, who, zone)) continue
    off = springTrap(w, who, zone.id) || off
  }
  return off
}
/** Whoever flies does not touch what lies on the floor. */
export const treads = (w: World, who: string, { id }: Zone): boolean => trapAt(w, id)?.trap.in === 'air' || !w.rule(who, 'flies')

/** An attack by a trap: nobody makes it, so nobody's features help it. Says whether it has hit. */
export function trapStrikes(w: World, target: string, { zone, name, attack, ranged, damage, critical }: { zone: string; name: string; attack: number; ranged: boolean; damage: readonly { dice: string; type: string }[]; critical: { from: number; times: number } }): boolean {
  const tags = ['attack', ranged ? 'ranged' : 'melee', 'trap']
  const ac = w.stat(target, 'ac', { tags })
  const roll = () => {
    // Where the dice are fixed, what is good for the target is bad for the trap.
    const { dice } = w.state
    const natural = dice.kind === 'hoped' ? 21 - (w.creature(target).side === dice.side ? dice.us : dice.them) : w.die(20)
    return { natural, bonus: attack, total: natural + attack, parts: attack === 0 ? [] : [{ value: attack, type: 'untyped' as const, label: 'the trap', source: 'trap', counts: true }] }
  }
  const { natural, total } = roll()
  const hit = natural === 20 || (natural !== 1 && total >= ac.total)
  const confirm = hit && natural >= critical.from && !w.rule(target, 'crit-immune', { tags }) ? roll() : null
  const crit = confirm !== null && (confirm.natural === 20 || (confirm.natural !== 1 && confirm.total >= ac.total))
  w.log({ type: 'trap-attack', zone, name, target, natural, bonus: attack, total, ac: ac.total, acParts: ac.parts, outcome: crit ? 'critical' : hit ? 'hit' : 'miss', confirm })
  if (!hit) return false
  const parts: DamagePart[] = damage.map(({ dice, type }) => ({ amount: w.roll(dice, target, name, crit ? critical.times : 1, { use: 'damage' }), type, label: name }))
  w.damage({ target, source: target, parts, tags: ['trap'], critical: crit })
  return true
}

// ---- disarming ----

/** Why somebody cannot disarm it, or null. `near`: they would still walk there, so how far away they are does not count. */
export function disarmProblem(w: World, who: string, id: string, { near = false } = {}): string | null {
  const it = trapAt(w, id)
  if (!it || it.here.is !== 'armed' || !knowsTrap(w.state, it.zone, w.creature(who).side)) return 'there is no trap to disarm'
  const { disarm, magic } = it.trap
  if (!disarm) return 'cannot be disarmed'
  if (magic && !w.rule(who, 'disarms-magic-traps')) return 'only somebody with trapfinding can disarm a magic trap'
  const problem = w.skillProblem(who, disarm.skill, dcOf(it)) ?? triedProblem(w, who, it.here.tried)
  if (problem) return problem
  const { encounter } = w.state
  const at = it.zone.squares.length > 0 ? it.zone.squares : encounter?.fixtures[it.here.guards ?? '']?.squares ?? []
  return near || !encounter?.positions[who] || at.length === 0 || distanceOf(encounter.map, squaresOf(w, who), at.map(fromKey)) <= 5 ? null : 'too far away'
}
const dcOf = ({ trap, here }: TrapHere): number => here.disarm ?? trap.disarm!.dc
/** How likely somebody is to disarm it, and to set it off instead. In percent. */
export function disarmOdds(w: World, who: string, id: string): { chance: number; risk: number; dc: number; bonus: number } | null {
  if (disarmProblem(w, who, id, { near: true })) return null
  const it = trapAt(w, id)!
  const skill = w.content.skill(it.trap.disarm!.skill)
  if (!skill) return null
  const bonus = w.stat(who, skill.id, { tags: DISARMING }).total
  const dc = dcOf(it)
  const percent = (goal: number) => goodFaces(facesOf({ goal, bonus, one: false, twenty: false })) * 5
  return { chance: percent(dc), risk: 100 - percent(dc - 4), dc, bonus }
}
const DISARMING = ['trap', 'disarming']
/** Tries it. 5 or more below, and it goes off. */
export function disarmTrap(w: World, who: string, id: string): TrapState {
  const it = trapAt(w, id)
  if (!it?.trap.disarm || it.here.is !== 'armed') return it?.here.is ?? 'disarmed'
  const dc = dcOf(it)
  const { success, total } = w.skillCheck(who, it.trap.disarm.skill, dc, { tags: DISARMING })
  if (success) {
    setTrap(w, id, 'disarmed', who)
    w.emit('trap.disarmed', { who, zone: id, trap: it.trap.id })
  } else {
    const tried = failedAt(w, who, it.here.tried)
    if (tried) it.here.tried = tried
    if (total <= dc - 5) springTrap(w, who, id)
  }
  return w.state.zones[id]?.trap?.is ?? 'disarmed'
}
/** Everything somebody knows of that is still armed. */
export const knownTraps = (state: GameState, side: string): Zone[] => Object.values(state.zones).filter((zone) => zone.trap?.is === 'armed' && knowsTrap(state, zone, side))
/** The state without the traps a side does not know of, for whoever only sees what that side sees. */
export function withoutHidden<S extends Pick<GameState, 'zones' | 'secrets' | 'instances'>>(state: S, side: string): S {
  const gone = Object.values(state.zones).filter((zone) => !knowsTrap(state, zone, side)).map((zone) => zone.id)
  if (gone.length === 0) return state
  const without = <T>(all: Record<string, T>, keys: string[]) => Object.fromEntries(Object.entries(all).filter(([id]) => !keys.includes(id)))
  return { ...state, zones: without(state.zones, gone), instances: without(state.instances, gone.map((id) => `${id}/effect`)) }
}
/** Somebody opens or breaks a thing with a trap on it. Those it was not hidden from know how to go about it. */
export function touchThing(w: World, who: string, thing: string): void {
  for (const zone of Object.values(w.state.zones)) if (zone.trap?.guards === thing && w.state.secrets[zone.id]?.side === w.creature(who).side) springTrap(w, who, zone.id)
}
