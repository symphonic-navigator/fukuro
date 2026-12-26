// What a worker does for a game: it thinks for those whom nobody leads, and looks for long ways.
import { muse, type Brain, type Glance } from '@fukuro/mind'
import type { Content } from '@fukuro/rules'
import { buildGround, findWay, type Ground, type GroundPlan, type Way, type WayQuery } from '@fukuro/world'
import type { Helper } from './helper.ts'
import { contentOf, type GameRules } from './rules.ts'

/** What the worker can do. It keeps the rules and the ground it was told last. */
export function tasks() {
  let content: Content
  let ground: Ground
  return {
    open(rules: GameRules) { content = contentOf(rules); return null },
    muse: (seen: Glance) => muse(seen, content),
    ground(plan: GroundPlan) { ground = buildGround(plan); return null },
    way: ({ from, to, now, walker }: WayQuery) => findWay(ground, from, to, now, walker),
  }
}
export const brainOf = (helper: Helper, content: Content): Brain => ({ muse: (seen) => helper.ask('muse', seen, () => muse(seen, content)) })
export type FindsWays = (ground: Ground, query: WayQuery) => Promise<Way | null>
/** Tells the worker about a ground once, and then only what is asked. */
export function waysOf(helper: Helper): FindsWays {
  let told: Ground | null = null
  return async (ground, query) => {
    if (told !== ground && helper.state === 'there') {
      told = ground
      void helper.ask('ground', ground.plan, () => null)
    }
    return helper.ask('way', query, () => findWay(ground, query.from, query.to, query.now, query.walker))
  }
}
