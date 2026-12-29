// Hidden things: noticed in passing, found by searching, or shown by a story.
import * as space from './space.ts'
import type { BattleMap, Point, Secret } from './state.ts'
import type { CheckResult, World } from './world.ts'

/** How far a search reaches, in feet. */
export const SEARCH_REACH = 10

/** Hides something. It stays in the state, so a saved game remembers it. */
export function hide(w: World, secret: Omit<Secret, 'found' | 'tried'>): void {
  w.mustWrite('hide')
  w.state.secrets[secret.id] = { ...structuredClone(secret), found: null, tried: {} }
}
/** Shows something hidden to everyone, with or without a roll. A story uses it when somebody talks. */
export function reveal(w: World, id: string, who: string, check: CheckResult | null = null): void {
  w.mustWrite('reveal')
  const secret = w.state.secrets[id]
  if (!secret || secret.found !== null) return
  secret.found = who
  w.log({
    type: 'found', who, secret: id, name: secret.name, at: { ...secret.at },
    check: check?.natural == null ? null : { skill: w.content.skill(secret.skill)?.id ?? secret.skill, natural: check.natural, bonus: check.bonus, total: check.total, dc: check.dc, parts: check.parts },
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
/** Every 10 feet make it harder by 1. */
const look = (w: World, who: string, secret: Secret, distance: number, how: 'noticing' | 'searching'): boolean => {
  const check = w.skillCheck(who, secret.skill, secret.dc + Math.floor(distance / 10), { tags: [how, ...(secret.tags ?? [])], unseen: true })
  const skill = w.content.skill(secret.skill)
  const shown = how === 'searching' || (secret.passive ?? skill?.passive) === 'shown'
  if (check.success) reveal(w, secret.id, who, shown ? check : null)
  else if (how === 'noticing' && shown && skill && check.natural !== null) w.log({ type: 'noticed-nothing', who, skill: skill.id, natural: check.natural, bonus: check.bonus, total: check.total, parts: check.parts })
  return check.success
}

/**
 * Looks around in passing. It rolls when something hidden comes into view, and again each time the creature
 * gets 10 feet nearer than ever before. A failure is shown without a word about what was missed, unless the
 * skill or the secret keeps it hidden.
 */
export function notice(w: World, who: string, from = space.squaresOf(w, who), map = w.state.encounter?.map): void {
  if (!map) return
  for (const { secret, distance } of inSight(w, who, from, map)) {
    const band = Math.floor(distance / 10)
    if (distance > secret.range || band >= (secret.tried[who] ?? Infinity) || w.skillProblem(who, secret.skill, secret.dc + band)) continue
    secret.tried[who] = band
    look(w, who, secret, distance, 'noticing')
  }
}
/** Searches the surroundings on purpose. It can be repeated as often as time allows. */
export function search(w: World, who: string, from = space.squaresOf(w, who), map = w.state.encounter?.map): string[] {
  const found = !map ? [] : inSight(w, who, from, map).filter(({ secret, distance }) => distance <= SEARCH_REACH && look(w, who, secret, distance, 'searching')).map(({ secret }) => secret.id)
  w.log({ type: 'searched', who, found })
  return found
}
