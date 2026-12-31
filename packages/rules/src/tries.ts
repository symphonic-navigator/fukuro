// How often somebody may try the same thing: a lock, a trap. The rulebook lets them try again; a game can give everybody one try.
import type { GameState, Tries } from './state.ts'
import type { World } from './world.ts'

/** How often everybody may try. Null: as in the rulebook. It counts at once, also in a running fight. */
export function setTries(w: World, how: NonNullable<GameState['tries']> | null): void {
  w.mustWrite('say how often things are tried')
  if (how === (w.state.tries ?? null)) return
  if (how === null) delete w.state.tries
  else w.state.tries = how
  w.touch()
}
/** Why somebody may not try again, or null. `tried`: who has failed at this thing, see failedAt(). */
export function triedProblem(w: World, who: string, tried: Tries | undefined): string | null {
  const last = tried?.[who]
  if (last === undefined || !w.state.tries) return null
  if (w.state.tries === 'once') return 'has tried it already'
  return w.stat(who, 'level').total > last ? null : 'has tried it already. Another try comes with the next level'
}
/** Notes that somebody has failed at a thing. Where everybody tries as often as they like, nothing is noted. */
export function failedAt(w: World, who: string, tried: Tries | undefined): Tries | undefined {
  return w.state.tries ? { ...tried, [who]: w.stat(who, 'level').total } : tried
}
/** The same for a thing the rules know nothing of, such as a lock. `thing`: any name that means only this one. */
export const tryProblem = (w: World, who: string, thing: string): string | null => triedProblem(w, who, w.state.tried?.[thing])
export function noteFailure(w: World, who: string, thing: string): void {
  w.mustWrite('note a try')
  const now = failedAt(w, who, w.state.tried?.[thing])
  if (!now || !w.state.tries) return
  w.state.tried = { ...w.state.tried, [thing]: now }
  w.touch()
}
