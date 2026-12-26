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
/** Everyone who comes along: active and temporary members, and what belongs to them. */
export function activeParty(state: GameState): string[] {
  const members = state.party.filter((m) => m.as !== 'reserve').map((m) => m.creature)
  const followers = Object.values(state.creatures).filter((c) => c.link && members.includes(c.link.to) && !members.includes(c.id)).map((c) => c.id)
  return [...members, ...followers].filter((id) => state.creatures[id] && !state.creatures[id].dead)
}
