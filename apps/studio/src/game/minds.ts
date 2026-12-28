// What a worker does for a game: it thinks for those whom nobody leads, and looks for long ways.
import { muse, type Brain, type Glance } from '@fukuro/mind'
import { aroundOf, withAround, type Around, type Teller } from '@fukuro/crpg'
import { NO_SCRIPTS, type OpenScripts } from '@fukuro/game/scripts'
import type { Content } from '@fukuro/rules'
import { buildGround, findWay, type Ground, type GroundPlan, type Way, type WayQuery } from '@fukuro/world'
import type { Helper } from './helper.ts'
import { Library, type StoryFolder } from '../story/library.ts'
import { contentOf, type GameRules } from './rules.ts'

/** What stands around a fight, for scripts that ask about the story. Its log only grows, so only what is new goes over. */
interface Sent { around: Around | null; /** How much of the log the worker has already. */ known: number }
/** What the worker can do. It keeps the rules and the ground it was told last. Scripts and stories it has of its own: code cannot be sent. */
export function tasks(scripts: OpenScripts = NO_SCRIPTS, stories: Record<string, StoryFolder> = {}) {
  let content: Content
  let library: Library
  let log: Around['story']['log'] = []
  let teller: { of: string; is: Teller | null } | null = null
  const standing = ({ around, known }: Sent): [Around | null, Teller | null] => {
    if (!around) return [null, null]
    log = [...log.slice(0, known), ...around.story.log]
    const of = around.story.contentFingerprint
    if (teller?.of !== of) teller = { of, is: library.teller(of) }
    if (!teller.is) throw new Error('the worker does not know this story')
    return [{ ...around, story: { ...around.story, log } }, teller.is]
  }
  let ground: Ground
  return {
    open(rules: GameRules) { content = contentOf(rules, scripts); library = new Library(stories, content, scripts.hooks); return null },
    muse: ({ seen, ...sent }: Sent & { seen: Glance }) => muse({ ...seen, state: withAround(seen.state, ...standing(sent)) }, content),
    ground(plan: GroundPlan) { ground = buildGround(plan); return null },
    way: ({ from, to, now, walker }: WayQuery) => findWay(ground, from, to, now, walker),
  }
}
export function brainOf(helper: Helper, content: Content): Brain {
  let told: Around['story']['log'] = []
  return {
    muse(seen) {
      const around = aroundOf(seen.state)
      const log = around?.story.log ?? []
      // Another game, or one that was loaded, has another log.
      const known = told.length <= log.length && told.at(-1) === log[told.length - 1] ? told.length : 0
      if (helper.state === 'there') told = log
      return helper.ask('muse', { seen, around: around && { ...around, story: { ...around.story, log: log.slice(known) } }, known } satisfies Sent & { seen: Glance }, () => muse(seen, content))
    },
  }
}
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
