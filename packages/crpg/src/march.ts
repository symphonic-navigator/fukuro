// Who walks with whom: the party together, or some of them on their own.
import type { Content } from '@fukuro/rules'
import { findWay, type Location } from '@fukuro/world'
import { keysOf, marching, nowOf, walkerOf, type Draft } from './run.ts'
import type { StoryWorld } from './story.ts'

/** Those who walk together. The head goes first, and comes first in `members`. */
export interface Group { head: string; members: string[] }
/** Whom somebody belongs to: an animal to its master, everybody else to themselves. */
const masterOf = ({ game: { party, creatures } }: StoryWorld, id: string): string => (party.some((m) => m.creature === id) ? id : creatures[id]?.link?.to ?? id)
/** Is this one on their own, or the animal of somebody who is? */
export const isApart = (world: StoryWorld, id: string): boolean => world.march.alone.includes(masterOf(world, id))
/** `main`: all who go together. `lone`: heroes on their own, each with their animals. */
export function groupsOf(world: StoryWorld, content: Content): { main: Group | null; lone: Group[] } {
  const { march: { leader, ahead } } = world
  const ids = marching(world, content)
  const together = ids.filter((id) => !isApart(world, id))
  const head = [leader, ahead].find((id) => id != null && together.includes(id)) ?? together[0]
  const masters = [...new Set(ids.filter((id) => isApart(world, id)).map((id) => masterOf(world, id)))]
  return {
    main: head == null ? null : { head, members: [head, ...together.filter((id) => id !== head)] },
    lone: masters.map((master) => {
      const own = ids.filter((id) => masterOf(world, id) === master)
      const first = own.includes(master) ? master : own[0]!
      return { head: first, members: [first, ...own.filter((id) => id !== first)] }
    }),
  }
}
/** Everybody who goes where this one goes. Alone it is only themselves. */
export function groupOf(world: StoryWorld, content: Content, id: string): string[] {
  const { main, lone } = groupsOf(world, content)
  return [main, ...lone].find((group) => group?.members.includes(id))?.members ?? [id]
}
/** Somebody new never stands about alone: they go with those who go together. If everybody is on their own, they go with whoever is selected. */
export function welcome(world: StoryWorld, content: Content, creature: string): StoryWorld {
  const { march } = world
  if (march.alone.length === 0) return world
  const others = march.alone.filter((id) => id !== creature)
  const own = { ...world, march: { ...march, alone: others } }
  const { main, lone } = groupsOf(own, content)
  if (main?.members.some((id) => id !== creature && masterOf(own, id) !== creature)) return own
  const guide = lone.find(({ members }) => march.leader !== null && members.includes(march.leader)) ?? lone[0]
  if (!guide) return own
  const host = masterOf(own, guide.head)
  const { [host]: _, ...trails } = march.trails ?? {}
  return { ...own, march: { ...march, alone: others.filter((id) => id !== host), ahead: guide.head, trail: march.trails?.[host] ?? [], trails } }
}
/** From now on the player leads this one. Whoever belongs to them follows; the others go on with what they do. */
export function lead(draft: Draft, who: string): void {
  const { world, deps: { content } } = draft
  const { march } = world
  if (march.leader === who) return
  const before = groupsOf(world, content).main?.head
  march.leader = who
  const now = groupsOf(world, content).main?.head
  if (now === undefined) return
  march.ahead = now
  if (now !== before) march.trail = []
}
/** With less of a trail than this behind them nobody knows where to walk, in squares. */
const ENOUGH = 4
const lengthOf = (trail: readonly Location[]): number => trail.slice(1).reduce((sum, at, i) => sum + Math.hypot(at.x - trail[i]!.x, at.y - trail[i]!.y), 0)
/** Whoever only walked after somebody else stops. Those with a goal of their own go on. */
function unfollow({ world }: Draft, ids: readonly string[]): void { for (const id of ids) if (world.walks[id]?.follows) delete world.walks[id] }
/** The others come to whoever goes first, although nobody has taken a step yet: along the way of the one who is farthest away. */
function callIn(draft: Draft): void {
  const { world, deps } = draft
  const { main } = groupsOf(world, deps.content)
  if (!main) return
  const to = world.places[main.head]!
  const far = (id: string) => Math.hypot(world.places[id]!.x - to.x, world.places[id]!.y - to.y)
  const last = main.members.slice(1).sort((a, b) => far(b) - far(a))[0]
  const way = last === undefined ? null : findWay(deps.ground, world.places[last]!, to, nowOf(world, deps, main.members), walkerOf(world.game, deps.content, last, { keys: keysOf(world, deps.scene) }))
  world.march.ahead = main.head
  world.march.trail = way && !way.through ? way.points.map(({ x, y, layer }): Location => ({ x, y, layer })) : []
}
/** Everybody on their own. Nobody follows anybody until they are called together. */
export function split(draft: Draft): void {
  const { world, deps: { content } } = draft
  unfollow(draft, marching(world, content))
  delete world.march.ahead
  Object.assign(world.march, { alone: world.game.party.filter((m) => m.as !== 'reserve').map((m) => m.creature), trail: [], trails: {} })
}
/** All of them together again, around this one. */
export function join(draft: Draft, who: string): void {
  Object.assign(draft.world.march, { alone: [], leader: who, trails: {} })
  callIn(draft)
}
/** One of them on their own, or back to the others. */
export function setAlone(draft: Draft, who: string, on: boolean): void {
  const { world, deps: { content } } = draft
  const { march } = world
  const { main } = groupsOf(world, content)
  delete world.walks[who]
  if (on) {
    march.alone = [...new Set([...march.alone, who])]
    if (main?.head !== who) return
    unfollow(draft, main.members)
    march.trail = []
    const next = groupsOf(world, content).main?.head
    if (next === undefined) delete march.ahead
    else march.ahead = next
    return
  }
  march.alone = march.alone.filter((id) => id !== who)
  if (march.trails?.[who]) { march.trails = { ...march.trails }; delete march.trails[who] }
  // They go back to the others, and not the others to them.
  if (main && march.leader === who) march.leader = main.head
  if (lengthOf(march.trail) < ENOUGH) callIn(draft)
}
