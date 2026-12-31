// Hidden things: noticed in passing, found by searching, or shown by a story.
import * as space from './space.ts'
import type { EventOf } from './events.ts'
import type { BattleMap, GameState, Point, Secret } from './state.ts'
import type { CheckResult, World } from './world.ts'

/** How far a search reaches, in feet. */
export const SEARCH_REACH = 10

/** Hides something. It stays in the state, so a saved game remembers it. */
export function hide(w: World, secret: Omit<Secret, 'found' | 'tried'>): void {
  w.mustWrite('hide')
  w.state.secrets[secret.id] = { ...structuredClone(secret), found: null, tried: {} }
}
/** How things are noticed in passing. It counts at once, also in a running fight. */
export function setNoticing(w: World, how: NonNullable<GameState['noticing']> | null): void {
  w.mustWrite('say how things are noticed')
  if (how === (w.state.noticing ?? null)) return
  if (how === null) delete w.state.noticing
  else w.state.noticing = how
  w.touch()
}
/** Shows something hidden to everyone, with or without a roll. A story uses it when somebody talks. `others`: who has rolled for it at the same time. */
export function reveal(w: World, id: string, who: string, check: CheckResult | null = null, others: NonNullable<EventOf<'found'>['others']> = []): void {
  w.mustWrite('reveal')
  const secret = w.state.secrets[id]
  if (!secret || secret.found !== null) return
  secret.found = who
  w.log({
    type: 'found', who, secret: id, name: secret.name, at: { ...secret.at },
    check: check?.natural == null ? null : { skill: w.content.skill(secret.skill)?.id ?? secret.skill, natural: check.natural, bonus: check.bonus, total: check.total, dc: check.dc, parts: check.parts },
    ...(others.length > 0 ? { others } : {}),
  })
  w.emit('secret.found', { who, secret: id })
}

/** What this creature could find from here, and how far away it is. */
function inSight(w: World, who: string, from: Point[], map: BattleMap): { secret: Secret; distance: number }[] {
  if (w.rule(who, 'blind')) return []
  const { side } = w.creature(who)
  return Object.values(w.state.secrets).filter((s) => s.found === null && s.side === side).flatMap((secret) => {
    const at = [secret.at, ...(secret.around ?? [])]
    const distance = space.distanceOf(map, from, at)
    return space.hasLine(map, from, at) ? [{ secret, distance }] : []
  })
}
/** Players see the rolls for it. */
const isShown = (w: World, secret: Secret): boolean => (secret.passive ?? w.content.skill(secret.skill)?.passive) === 'shown'
const inVain = (w: World, who: string, secret: Secret, { natural, bonus, total, parts }: CheckResult): void => {
  const skill = w.content.skill(secret.skill)
  if (isShown(w, secret) && skill && natural !== null) w.log({ type: 'noticed-nothing', who, skill: skill.id, natural, bonus, total, parts })
}
/** Every 10 feet make it harder by 1. */
const look = (w: World, who: string, secret: Secret, distance: number, how: 'noticing' | 'searching'): boolean => {
  const check = w.skillCheck(who, secret.skill, secret.dc + Math.floor(distance / 10), { tags: [how, ...(secret.tags ?? [])], unseen: true })
  if (check.success) reveal(w, secret.id, who, how === 'searching' || isShown(w, secret) ? check : null)
  else if (how === 'noticing') inVain(w, who, secret, check)
  return check.success
}

export interface Looking {
  from?: Point[]
  map?: BattleMap | undefined
  /** Who looks around with them, where everybody has one try at each level. */
  company?: readonly string[]
  /** Where somebody of the company is. */
  at?: (who: string) => Point | null | undefined
  /** Squares are coarse: a wall that stands askew leaves gaps between them. Whoever knows better says here what is really in view. */
  view?: (secret: Secret) => boolean
}
const band = (distance: number): number => Math.floor(distance / 10)
/** Whether somebody who sees the place of a secret from so far away rolls for it, or has done so already. */
export function mayNotice(w: World, who: string, secret: Secret, distance: number): boolean {
  // Range 0 is for things that are searched for, or that a story shows: not even whoever stands on them notices anything.
  if (secret.range <= 0 || distance > secret.range) return false
  if (w.state.noticing === 'once-a-level') return w.stat(who, 'level').total > (secret.rolled?.[who] ?? -Infinity) && !w.skillProblem(who, secret.skill, secret.dc)
  return band(distance) < (secret.tried[who] ?? Infinity) && !w.skillProblem(who, secret.skill, secret.dc + band(distance))
}
/**
 * Looks around in passing. It rolls when something hidden comes into view, and again each time the creature
 * gets 10 feet nearer than ever before. A failure is shown without a word about what was missed, unless the
 * skill or the secret keeps it hidden.
 *
 * With `noticing: 'once-a-level'` everybody of the `company` rolls as soon as one of them sees the place: once for each
 * thing, again after a new level, and the distance counts for nothing.
 *
 * Where the map knows its houses, nobody notices what lies in another one, or outside while they are inside. Traps are
 * left out of this: nobody shall step on one behind a door because they were not allowed to look.
 */
export function notice(w: World, who: string, { from = space.squaresOf(w, who), map = w.state.encounter?.map, company = comrades(w, who), at = (id) => w.state.encounter?.positions[id], view = () => true }: Looking = {}): void {
  if (!map) return
  const near = (place: Point | null | undefined, secret: Secret) => !map.houses || !place || w.state.zones[secret.id]?.trap !== undefined || space.houseOf(map, place) === space.houseOf(map, secret.at)
  for (const { secret, distance } of inSight(w, who, from, map)) {
    if (!near(from[0], secret) || !view(secret)) continue
    if (w.state.noticing === 'once-a-level') { together(w, [...new Set([who, ...company])].filter((id) => !w.rule(id, 'blind') && (id === who || near(at(id), secret)) && mayNotice(w, id, secret, distance)), secret); continue }
    if (!mayNotice(w, who, secret, distance)) continue
    secret.tried[who] = band(distance)
    look(w, who, secret, distance, 'noticing')
  }
}
/** Everybody on the same side of a fight who can still look around. */
function comrades(w: World, who: string): string[] {
  const { side } = w.creature(who)
  return Object.keys(w.state.encounter?.positions ?? {}).filter((id) => w.creature(id).side === side && w.isUp(id))
}
/** Nobody waits for the others: all of them roll, and the best one has found it. */
function together(w: World, all: readonly string[], secret: Secret): void {
  const rolls = all.map((who) => {
    secret.rolled = { ...secret.rolled, [who]: w.stat(who, 'level').total }
    return { who, check: w.skillCheck(who, secret.skill, secret.dc, { tags: ['noticing', ...(secret.tags ?? [])], unseen: true }) }
  })
  const best = rolls.filter((r) => r.check.success).sort((a, b) => b.check.total - a.check.total)[0]
  if (!best) { for (const { who, check } of rolls) inVain(w, who, secret, check); return }
  const others = rolls.flatMap(({ who, check: { natural, bonus, total, success, parts } }) => (who === best.who || natural === null ? [] : [{ who, natural, bonus, total, success, parts }]))
  reveal(w, secret.id, best.who, isShown(w, secret) ? best.check : null, isShown(w, secret) ? others : [])
}
/** Searches the surroundings on purpose. It can be repeated as often as time allows. */
export function search(w: World, who: string, from = space.squaresOf(w, who), map = w.state.encounter?.map): string[] {
  const found = !map ? [] : inSight(w, who, from, map).filter(({ secret, distance }) => distance <= SEARCH_REACH && look(w, who, secret, distance, 'searching')).map(({ secret }) => secret.id)
  w.log({ type: 'searched', who, found })
  return found
}
