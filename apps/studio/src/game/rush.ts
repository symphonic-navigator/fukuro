// The film of a charge: who runs, when time holds its breath, and when the die for the blow falls. Nothing here decides anything.
import type { GameEvent } from '@fukuro/rules'
import type { Cue } from '@fukuro/render'

/** Somebody is in the middle of a charge. `slow`: the stage is in slow motion because of it. `times`: how often it has been. */
export interface Rush { who: string; slow: boolean; times: number }

/** The end of the run: the blow, or the push in its place. */
const ends = (event: GameEvent | undefined, who: string): boolean =>
  (event?.type === 'attack' && event.charge === true && event.attacker === who) || (event?.type === 'check' && event.check === 'bull-rush' && event.actor === who)
/** Somebody strikes at whoever rushes past. */
const meets = (event: GameEvent | undefined, who: string): boolean => event?.type === 'attack' && event.opportunity && event.target === who
const isRun = (cue: Cue | undefined, who: string): cue is Extract<Cue, { type: 'move' }> => cue?.type === 'move' && cue.rush === true && cue.who === who

/** Who charges after these events, if somebody did before, or begins with it. */
export function rushAfter(events: readonly GameEvent[], before: Rush | null): Rush | null {
  let now = before
  for (const event of events) {
    if (event.type === 'applied' && event.feature === 'feature.charging' && event.source === event.target) now = { who: event.target, slow: false, times: 0 }
    else if (now && ends(event, now.who)) now = null
  }
  return now
}

export interface RushFilm {
  steps: Cue[][]
  rush: Rush | null
  /** The last step is the run to the enemy, and the next die is the one for the blow: it may fall meanwhile. */
  arrives: boolean
}
/**
 * Stages one piece of the film. `next`: what the next piece begins with. `asks`: this is the last piece, and the player has to answer something before it goes on.
 * Slow motion begins before the die of whoever strikes at the runner, so that it is there while the die falls, and ends when they run on.
 */
export function stageRush(steps: Cue[][], events: readonly GameEvent[], before: Rush | null, next: GameEvent | undefined, asks: boolean): RushFilm {
  const all = [...steps]
  const after = rushAfter(events, before)
  const now = after ?? before
  if (!now) return { steps: all, rush: null, arrives: false }
  const { who } = now
  let { slow, times } = now
  if (slow) {
    // Running on ends it by itself.
    if (all.some((step) => step.some((cue) => isRun(cue, who)))) slow = false
    else if (ends(events[0], who)) {
      all.unshift([{ type: 'rush', who, slow: false }])
      slow = false
    }
  }
  const goesOn = after !== null
  const meeting = goesOn && (next ? meets(next, who) : asks)
  if (meeting && !slow) {
    all.push([{ type: 'rush', who, slow: true, ...(times > 0 ? { again: true } : {}) }])
    slow = true
    times++
  }
  if (slow && next === undefined && !asks) {
    all.push([{ type: 'rush', who, slow: false }])
    slow = false
  }
  return { steps: all, rush: goesOn ? { who, slow, times } : null, arrives: goesOn && ends(next, who) && all.at(-1)?.length === 1 && isRun(all.at(-1)![0], who) }
}
/** The run takes at least this long, so that the die lies when they are there. */
export const arriving = (steps: Cue[][], seconds: number): Cue[][] =>
  steps.map((step, i) => (i === steps.length - 1 ? step.map((cue) => (cue.type === 'move' ? { ...cue, arrives: seconds } : cue)) : step))
