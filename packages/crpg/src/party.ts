// Who travels together. No limit on the size; the reserve waits, temporary members leave again.
import { BAG, container, type GameState, type World } from '@fukuro/rules'

/** The money of somebody who is not in the party. */
export const purseOf = (creature: string): string => `purse:${creature}`
export type PartyRole = GameState['party'][number]['as']

export function joinParty(w: World, creature: string, as: PartyRole = 'active'): void {
  w.creature(creature)
  const member = w.state.party.find((m) => m.creature === creature)
  if (member) member.as = as
  else w.state.party.push({ creature, as })
  // From now on they share: only what they wear stays theirs.
  for (const item of Object.values(w.state.items)) if (item.where.at === 'carried' && item.where.creature === creature) item.where = { at: 'in', container: BAG }
  const purse = w.state.containers[purseOf(creature)]
  if (purse) { container(w, BAG).money += purse.money; delete w.state.containers[purseOf(creature)] }
}
export function leaveParty(w: World, creature: string): void {
  w.state.party = w.state.party.filter((m) => m.creature !== creature)
}
/** With those who go wherever they go: wolves, dogs, horses. */
export const withPets = (state: GameState, ids: readonly string[]): string[] => [...ids, ...Object.values(state.creatures).filter((c) => c.link?.as === 'pet' && ids.includes(c.link.to) && !ids.includes(c.id)).map((c) => c.id)]
/** After a fight: whoever still lies on the ground gets up, and is injured until the next rest. The dead stay where they are. */
export function helpUp(w: World, ids: readonly string[]): void {
  for (const id of ids) if (w.state.creatures[id] && w.getUp(id) && w.content.has(INJURED)) w.applyFeature(id, INJURED, { source: id, ends: [{ on: 'rest' }] })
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
