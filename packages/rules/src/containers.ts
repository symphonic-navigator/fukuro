// Where things are when nobody wears them, what they weigh, and what they are worth.
import type { Content } from './content.ts'
import type { ItemSpec } from './build.ts'
import { BAG, type ContainerState, type GameState, type ItemState } from './state.ts'
import type { World } from './world.ts'

const inParty = (state: GameState, creature: string): boolean => state.party.some((m) => m.creature === creature)

/** Where something goes that this creature puts away: the party shares a bag, everybody else keeps their own things. */
export const placeFor = (w: World, creature: string): ItemState['where'] =>
  inParty(w.state, creature) ? { at: 'in', container: BAG } : { at: 'carried', creature }
export function stow(w: World, creature: string, item: string): void {
  w.mustWrite('stow')
  w.itemState(item).where = placeFor(w, creature)
  w.touch()
}
/** What this creature can reach without bending down: what it wears and carries, and for the party also the bag. */
export const isAtHand = (w: World, creature: string, { where }: ItemState): boolean =>
  where.at === 'in' ? where.container === BAG && inParty(w.state, creature) : where.at !== 'ground' && where.creature === creature
export const atHand = (w: World, creature: string): ItemState[] => Object.values(w.state.items).filter((item) => isAtHand(w, creature, item))

export const itemsIn = (state: GameState, container: string): ItemState[] => Object.values(state.items).filter(({ where }) => where.at === 'in' && where.container === container)
/** The container of this name. It is made if there is none yet. */
export function container(w: World, id: string): ContainerState {
  w.mustWrite('container')
  return (w.state.containers[id] ??= { money: 0 })
}
export function putInto(w: World, id: string, item: string): void {
  container(w, id)
  w.itemState(item).where = { at: 'in', container: id }
  w.touch()
}
/** Takes the container away. What lies in it goes with it. */
export function removeContainer(w: World, id: string): void {
  w.mustWrite('remove container')
  if (id === BAG) throw new Error('the party always has its bag')
  for (const item of itemsIn(w.state, id)) {
    delete w.state.items[item.id]
    for (const instance of Object.values(w.state.instances)) if (instance.bearer.kind === 'item' && instance.bearer.id === item.id) delete w.state.instances[instance.id]
  }
  delete w.state.containers[id]
  w.touch()
}

/** How many pounds fit into the bag: what all members of the party can carry, also those who wait at home, and what bags in the bag add. */
export const bagSize = (w: World): number => w.state.party.reduce((sum, { creature }) => sum + (w.state.creatures[creature] && !w.creature(creature).dead ? w.stat(creature, 'carry').total : 0), 0)
  + itemsIn(w.state, BAG).reduce((sum, item) => sum + w.content.item(item.base).room, 0)
export const weightIn = (state: GameState, content: Content, container: string): number => itemsIn(state, container).reduce((sum, item) => sum + content.item(item.base).weight, 0)

/** How many of the smallest unit a price of 1 is. Coins say their worth in it. */
export const COPPER = 100
const MASTERWORK = { weapon: 300, armor: 150 }
const MAGIC = { weapon: 2000, armor: 1000 }
/** What a thing is worth, in copper pieces, by the rulebook. Null: it has no price. */
export function worthOf(content: Content, spec: Pick<ItemSpec, 'item' | 'enhancement' | 'masterwork' | 'properties' | 'charges'>): number | null {
  const item = content.item(spec.item)
  if (item.price === undefined) return null
  const kind = item.weapon ? 'weapon' : item.armor ? 'armor' : null
  let gold = item.price
  if (kind) {
    const bonus = (spec.enhancement ?? 0) + (spec.properties ?? []).reduce((sum, p) => sum + content.feature(p.split(':')[0]!).worth, 0)
    if (spec.masterwork || bonus > 0) gold += MASTERWORK[kind]
    gold += bonus * bonus * MAGIC[kind]
  }
  // Half used, half the price.
  if (item.charges !== undefined) gold *= Math.min(1, (spec.charges ?? item.charges) / item.charges)
  return Math.round(gold * COPPER)
}
