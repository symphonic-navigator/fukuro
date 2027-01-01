// A few steps before the first blow: somebody comes near enough for a charge while nobody looks. It is the same walk as any
// other, only tried out before. Whether it goes well is known beforehand and rests on no die: otherwise it is not offered.
import { chargePath, look, space, type Point } from '@fukuro/rules'
import type { Location } from '@fukuro/world'
import { unawareOf, watchers } from './meet.ts'
import { act, placeOfSquare, sideOf, type RunDeps } from './run.ts'
import type { StoryWorld } from './story.ts'
import { momentOf } from './strike.ts'

export interface Approach {
  to: Location
  /** So far they go, in feet. */
  feet: number
  /** On their feet. Otherwise on tiptoe. */
  runs: boolean
  /** How everybody will stand then. */
  world: StoryWorld
}
/** So far they go at most, in squares, and so many places are tried out. */
const FAR = 12
const TRIES = 3
/** How much faster than usual: four times the speed of 30 feet in a round, a run. */
export const RUN = 2
/** Nobody waits longer for it, in beats. */
const LONGEST = 80

/** Somebody sets off alone: the others stay where they are. On their feet, not on tiptoe, if `runs`. */
export function setOff(world: StoryWorld, deps: RunDeps, who: string, to: Location, runs: boolean): StoryWorld | null {
  const alone = act(runs ? { ...world, sneaking: world.sneaking.filter((id) => id !== who) } : world, { do: 'split' }, deps)
  const gone = alone.ok ? act(alone.world, { do: 'go', who, to }, deps) : alone
  return gone.ok && gone.events.length === 0 && gone.world.walks[who] ? gone.world : null
}
/** They go together again as before. */
export const regroup = (world: StoryWorld, before: StoryWorld): StoryWorld => ({ ...world, march: { ...world.march, alone: before.march.alone, leader: before.march.leader }, sneaking: before.sneaking })

/**
 * The shortest way to a place from which `who` can charge at `target` with one action, without anybody noticing anything or
 * anything else happening on it. Null: there is none. `suits`: a last look at how they stand then.
 */
export function approach(world: StoryWorld, deps: RunDeps, who: string, target: string, suits: (after: StoryWorld) => boolean = () => true): Approach | null {
  const state = momentOf(world, deps, who, { short: true })
  const from = state?.encounter!.positions[who]
  const goal = state?.encounter!.positions[target]
  if (!state || !from || !goal) return null
  const { map, positions } = state.encounter!
  const far = (p: Point) => space.gridDistance(p.x - goal.x, p.y - goal.y)
  // Whoever stands beside them does not step back for it.
  if (space.isAdjacent(map, [from], look(state, deps.content, (w) => space.squaresOf(w, target)))) return null
  const most = look(state, deps.content, (w) => w.stat(who, 'speed').total) / 5 + 4
  const steps = ({ x, y }: Point) => space.gridDistance(x - from.x, y - from.y)
  const near = [...space.floorsNear(map, [from], FAR * 5)].filter((p) => steps(p) > 0 && steps(p) <= FAR * 5 && far(p) <= far(from) && Math.max(Math.abs(p.x - goal.x), Math.abs(p.y - goal.y)) <= most).sort((a, b) => steps(a) - steps(b) || far(a) - far(b))
  const fits = (p: Point) => look(state, deps.content, (w) => space.fits(w, who, p)) && Array.isArray(look({ ...state, encounter: { ...state.encounter!, positions: { ...positions, [who]: p } } }, deps.content, (w) => chargePath(w, who, target)))
  let tries = 0
  for (const p of near) {
    if (!fits(p)) continue
    const to = placeOfSquare(deps.ground, map, p, sideOf(world.game, deps.content, who))
    for (const runs of world.sneaking.includes(who) ? [false, true] : [true]) {
      const after = tryOut(world, deps, who, to, runs)
      if (after && suits(after)) return { to, feet: steps(p), runs, world: after }
    }
    if (++tries >= TRIES) return null
  }
  return null
}
/** Goes there in a world of its own. Null: somebody notices something, a die is thrown, or something else gets in the way. */
function tryOut(world: StoryWorld, deps: RunDeps, who: string, to: Location, runs: boolean): StoryWorld | null {
  const blind = unawareOf(world, watchers(world, deps))
  const dice = Object.keys(world.rolls).length
  let now = setOff(world, deps, who, to, runs)
  for (let i = 0; now && i < LONGEST; i++) {
    const done = act(now, { do: 'pass', beats: 1, haste: RUN }, deps)
    if (!done.ok || done.events.some((e) => e.type !== 'arrived') || Object.keys(done.world.rolls).length !== dice || unawareOf(done.world, blind).length < blind.length) return null
    now = done.world
    if (!now.walks[who]) return regroup(now, world)
  }
  return null
}
