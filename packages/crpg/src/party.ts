// Who travels together. No limit on the size; the reserve waits, temporary members leave again.
import { BAG, container, favorClass, look, moveItem, type Content, type GameState, type World } from '@fukuro/rules'
import type { RunSettings } from './run.ts'

/** The money of somebody who is not in the party. */
export const purseOf = (creature: string): string => `purse:${creature}`
export type PartyRole = GameState['party'][number]['as']

export function joinParty(w: World, creature: string, as: PartyRole = 'active'): void {
  const { lost } = w.creature(creature)
  if (lost) {
    // Somebody has brought them back: they are themselves again.
    delete w.creature(creature).lost
    const grip = w.controlOf(creature)
    if (grip?.kind === 'berserk') w.removeFeature(creature, grip.feature, 'they have found themselves again')
    for (const c of Object.values(w.state.creatures)) if (c.link?.to === creature) c.side = 'heroes'
  }
  const member = w.state.party.find((m) => m.creature === creature)
  if (member) member.as = as
  else w.state.party.push({ creature, as })
  favorClass(w, creature)
  // From now on they share: only what they wear stays theirs.
  for (const item of Object.values(w.state.items)) if (item.where.at === 'carried' && item.where.creature === creature) item.where = { at: 'in', container: BAG }
  const purse = w.state.containers[purseOf(creature)]
  if (purse) { container(w, BAG).money += purse.money; delete w.state.containers[purseOf(creature)] }
}
/** Quest items they wear stay with the party. */
export function leaveParty(w: World, creature: string): void {
  if (w.state.party.some((m) => m.creature === creature)) for (const item of Object.values(w.state.items)) if ((item.where.at === 'worn' || item.where.at === 'carried') && item.where.creature === creature && w.content.item(item.base).quest === true) moveItem(w, item.id, { at: 'in', container: BAG })
  w.state.party = w.state.party.filter((m) => m.creature !== creature)
}
/** Has turned against the party for good, or belongs to somebody who has. */
export const isLost = ({ creatures }: Pick<GameState, 'creatures'>, id: string): boolean => Boolean(creatures[id]?.lost || creatures[creatures[id]?.link?.to ?? '']?.lost)
/** With those who go wherever they go: wolves, dogs, horses. Each stands right behind the one it belongs to. */
export const withPets = (state: GameState, ids: readonly string[]): string[] => besideMasters(state, [...ids, ...Object.values(state.creatures).filter((c) => c.link?.as === 'pet' && ids.includes(c.link.to) && !ids.includes(c.id)).map((c) => c.id)])
/** The same people, with everybody who belongs to one of them right behind that one. */
export function besideMasters({ creatures }: Pick<GameState, 'creatures'>, ids: readonly string[]): string[] {
  const master = (id: string): string | undefined => { const to = creatures[id]?.link?.to; return to !== undefined && to !== id && ids.includes(to) ? to : undefined }
  return ids.filter((id) => master(id) === undefined).flatMap((id) => [id, ...ids.filter((other) => master(other) === id)])
}
/** After a fight: whoever still lies on the ground gets up, and is injured until the next rest. The dead stay where they are.
 * `falling`: "unhurt" is without the injury, and with "second-time" whoever was injured already and lies there again is dead.
 * Whoever got first aid that spares them neither dies of that nor is injured. */
export function helpUp(w: World, ids: readonly string[], falling: RunSettings['falling'] = 'injured'): void {
  for (const id of ids) {
    if (!w.state.creatures[id] || w.creature(id).dead) continue
    const { tended } = w.creature(id)
    // Whoever has only had enough is not hurt.
    const whole = tended || w.gaveUp(id)
    delete w.creature(id).tended
    if (falling === 'second-time' && !whole && (!w.isUp(id) || w.hp(id) < 1 || w.has(id, 'feature.collapsed')) && w.has(id, INJURED)) {
      if (w.state.encounter) w.state.encounter.partyCanDie = true
      w.kill(id, id)
    } else if (w.getUp(id) && falling !== 'unhurt' && !whole && w.content.has(INJURED)) w.applyFeature(id, INJURED, { source: id, ends: [{ on: 'rest' }] })
  }
}
/** Rules that say somebody is not free to act. Being weaker, blind or poisoned is something else. */
const HOLDS: Readonly<Record<string, boolean>> = { 'can-act': false, 'can-attack': false, 'can-move': false, 'can-cast': false, 'move-only': true, 'single-action': true }
/** Conditions that take hold of somebody in more than one step say so with one of these tags. */
const HOLDING = ['fear', 'confusion']
/** Whether a condition takes over somebody: sleep, paralysis, a web, a foreign will. It is read from its rules. What is tagged "lasting" is a curse and stays. */
export function isHold(w: World, feature: string): boolean {
  const { kind, tags, rules } = w.content.feature(feature)
  return kind === 'condition' && !tags.includes('lasting') && (tags.some((t) => HOLDING.includes(t)) || rules.some((r) => (r.rule === 'control' && r.set !== 'own') || (r.when === undefined && r.set !== undefined && HOLDS[r.rule] === r.set)))
}
/** A foreign will, confusion or fear: somebody else moves them. Nobody can play that on the road. */
const isGrip = (w: World, feature: string): boolean => { const { tags, rules } = w.content.feature(feature); return tags.some((t) => HOLDING.includes(t)) || rules.some((r) => r.rule === 'control' && r.set !== 'own') }
/** Whether a condition is over when the fight is. `held`: "end" is everything that takes hold of somebody, "run-on" only what takes away their will. */
export const endsWithFight = (w: World, feature: string, held: 'end' | 'run-on'): boolean => isHold(w, feature) && (held === 'end' || isGrip(w, feature))
/** After a fight, for those who were in it. Only what would end by itself is ended. */
export function freeAll(w: World, ids: readonly string[], held: 'end' | 'run-on' = 'end'): void {
  w.removeWhere((ends, { bearer, feature }) => ends.on !== 'rest' && bearer.kind === 'creature' && ids.includes(bearer.id) && endsWithFight(w, feature, held), 'the fight is over')
  standUp(w, ids)
}
/** Outside of a fight nobody stays on the ground without need. Whoever cannot act stays down, and so does whoever has just slipped on bad ground: that ends by itself. */
export function standUp(w: World, ids: readonly string[] = Object.keys(w.state.creatures)): void {
  const down = new Set(Object.values(w.state.instances).flatMap((it) => (it.feature === 'feature.prone' && it.bearer.kind === 'creature' && it.state['$held'] !== true && ids.includes(it.bearer.id) ? [it.bearer.id] : [])))
  for (const id of down) if (w.isUp(id) && w.rule(id, 'can-act')) w.removeFeature(id, 'feature.prone', 'stood up')
}
/** What it does stands in the content. */
export const INJURED = 'feature.injured'
/** Is the party as large as it may be? Temporary companions come on top. */
export const isFull = (state: GameState, most: number | null): boolean => most !== null && state.party.filter((m) => m.as === 'active' && !state.creatures[m.creature]?.dead).length >= most
/** Stays at home: a member of the reserve, or whoever belongs to one. */
export function staysHome(state: GameState, id: string): boolean {
  const as = (who: string | undefined) => state.party.find((m) => m.creature === who)?.as
  return (as(id) ?? as(state.creatures[id]?.link?.to)) === 'reserve'
}
/** Those who are in no fight, and in nobody's way there. */
export const keepOut = (state: GameState, content: Content, ids: readonly string[]): Set<string> => look(state, content, (w) => new Set(ids.filter((id) => state.creatures[id] && w.rule(id, 'keeps-out'))))
/** Everybody who sleeps when the party rests: also those at home, and pets. */
export function sleepers(state: GameState): string[] {
  const members = state.party.map((m) => m.creature)
  return [...members, ...Object.values(state.creatures).filter((c) => c.link && members.includes(c.link.to) && !members.includes(c.id)).map((c) => c.id)].filter((id) => state.creatures[id])
}
/** Everyone who comes along: active and temporary members, and what belongs to them. */
export function activeParty(state: GameState): string[] {
  const members = state.party.filter((m) => m.as !== 'reserve').map((m) => m.creature)
  const followers = Object.values(state.creatures).filter((c) => c.link && members.includes(c.link.to) && !members.includes(c.id)).map((c) => c.id)
  return [...members, ...followers].filter((id) => state.creatures[id] && !state.creatures[id].dead)
}
