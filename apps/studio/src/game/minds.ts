// What a worker does for a game: it thinks for those whom nobody leads, looks for long ways, and tries out what is written into the score.
import { muse, type Brain, type Glance } from '@fukuro/mind'
import { aroundOf, Rehearser, sameAround, withAround, type Around, type Sheet, type Task, type Teller } from '@fukuro/crpg'
import { NO_SCRIPTS, type OpenScripts } from '@fukuro/game/scripts'
import type { Content, GameState } from '@fukuro/rules'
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
  let rehearser: Rehearser
  let base: GameState
  return {
    open(rules: GameRules) { content = contentOf(rules, scripts); rehearser = new Rehearser(content); library = new Library(stories, content, scripts.hooks); return null },
    muse: ({ seen, ...sent }: Sent & { seen: Glance }) => muse({ ...seen, state: withAround(seen.state, ...standing(sent)) }, content),
    ground(plan: GroundPlan) { ground = buildGround(plan); return null },
    way: ({ from, to, now, walker }: WayQuery) => findWay(ground, from, to, now, walker),
    // As long as the fight stands still it is told once, and what has been tried is still known.
    fight({ state, ...sent }: Sent & { state: GameState }) { base = withAround(state, ...standing(sent)); return null },
    score(task: Task): Sheet {
      const sheet = rehearser.work(base, task)
      return eachState(sheet, (state) => (state.encounter && state.encounter.map === base.encounter?.map ? { ...state, encounter: { ...state.encounter, map: SAME } } : state))
    },
  }
}
/** Stands for the map of the fight everybody has. It is large, and what has been worked out about it hangs on this very map. */
const SAME = null as never
const eachState = (sheet: Sheet, change: (state: GameState) => GameState): Sheet =>
  ({ ...sheet, found: { ...sheet.found, state: change(sheet.found.state) }, starts: sheet.starts.map(change), ends: Object.fromEntries(Object.entries(sheet.ends).map(([bar, state]) => [bar, change(state)])) })

/** What the worker knows of the log of the story. Everybody who asks it shares this. */
const logs = new WeakMap<Helper, Around['story']['log']>()
function sentWith(helper: Helper, state: GameState): Sent {
  const around = aroundOf(state)
  const told = logs.get(helper) ?? []
  const log = around?.story.log ?? []
  // Another game, or one that was loaded, has another log.
  const known = told.length <= log.length && told.at(-1) === log[told.length - 1] ? told.length : 0
  if (around && helper.state === 'there') logs.set(helper, log)
  return { around: around && { ...around, story: { ...around.story, log: log.slice(known) } }, known }
}
export const brainOf = (helper: Helper, content: Content): Brain => ({
  muse: (seen) => helper.ask('muse', { seen, ...sentWith(helper, seen.state) } satisfies Sent & { seen: Glance }, () => muse(seen, content)),
})
/** Milliseconds a full page may take. Whoever lost patience earlier would do the same work here, where it stops the picture. */
const LONG = 20_000
/** Works out what is written into the score. `here` does the same on this thread. */
export type Composer = (base: GameState, task: Task, here: () => Sheet) => Promise<Sheet>
export function composerOf(helper: Helper): Composer {
  let told: GameState | null = null
  return async (base, task, here) => {
    if (told !== base && helper.state === 'there') {
      told = base
      void helper.ask('fight', { state: base, ...sentWith(helper, base) } satisfies Sent & { state: GameState }, () => null)
    }
    const sheet = await helper.ask('score', task, here, LONG)
    return eachState(sheet, (state) => sameAround(state.encounter && state.encounter.map === SAME ? { ...state, encounter: { ...state.encounter, map: base.encounter!.map } } : state, base))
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
