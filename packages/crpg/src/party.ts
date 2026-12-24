// Who travels together. No limit on the size; the reserve waits, temporary members leave again.
import type { GameState, World } from '@fukuro/rules'

export type PartyRole = GameState['party'][number]['as']

export function joinParty(w: World, creature: string, as: PartyRole = 'active'): void {
  w.creature(creature)
  const member = w.state.party.find((m) => m.creature === creature)
  if (member) member.as = as
  else w.state.party.push({ creature, as })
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
