// People who walk their rounds. Where somebody is follows from the time alone, so nobody has to walk while nobody looks.
import type { Ground, Location } from './grid.ts'
import { along, findWay, WALKER, type Now, type Walker, type Way } from './ways.ts'

export interface RoundStop { at: Location; /** In beats. */ wait: number; /** What is done there. */ does?: string }
export interface RoundPlan { route: 'there-and-back' | 'circle'; /** Squares per beat. */ pace: number; points: readonly RoundStop[] }
interface Leg { way: Way; begins: number; /** On foot. */ walks: number; /** At its end. */ stop: RoundStop }
export interface Round { beats: number; pace: number; legs: Leg[]; /** Doors on the way, with the beat at which one stands in front of them. */ doors: { object: string; beat: number }[] }
export interface OnRound { at: Location; facing: number; walks: boolean; does: string | null; /** Climbs a ladder right now: from, to, and how far. */ climbs: { from: Location; to: Location; share: number } | null }

/** Null if some stop cannot be reached. Doors do not matter: a locked one is met on the way. */
export function layRound(ground: Ground, plan: RoundPlan, now: Now, walker: Walker = WALKER): Round | null {
  const { points, pace, route } = plan
  if (points.length < 2) return null
  const every = { ...walker, opens: true, keys: ground.gates.map((g) => g.object) }
  const order = route === 'circle' ? [...points.slice(1), points[0]!] : [...points.slice(1), ...points.slice(0, -1).reverse()]
  const round: Round = { beats: 0, pace, legs: [], doors: [] }
  let here = points[0]!.at
  for (const stop of order) {
    const way = findWay(ground, here, stop.at, { objects: now.objects }, every)
    if (!way) return null
    const walks = way.cost / pace
    round.doors.push(...doorsOn(ground, way).map(({ object, spent }) => ({ object, beat: round.beats + spent / pace })))
    round.legs.push({ way, begins: round.beats, walks, stop })
    round.beats += walks + stop.wait
    here = stop.at
  }
  return round
}
/** Each door once for every time one goes through it. */
function doorsOn(ground: Ground, way: Way): { object: string; spent: number }[] {
  const found: { object: string; spent: number }[] = []
  let inside = 0
  for (let spent = 0; spent <= way.cost; spent += 0.1) {
    const surface = ground.surfaceAt(along(way, spent).at)
    const gate = surface < 0 ? 0 : ground.wallGate[surface]!
    if (gate > 0 && gate !== inside) found.push({ object: ground.gates[gate - 1]!.object, spent: Math.max(0, spent - 0.6) })
    inside = gate
  }
  return found
}
const facingOf = (from: Location, to: Location): number => Math.round((Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI)
export function roundAt(round: Round, beat: number): OnRound {
  const time = ((beat % round.beats) + round.beats) % round.beats
  const leg = round.legs.findLast((l) => l.begins <= time) ?? round.legs[0]!
  const spent = (time - leg.begins) * round.pace
  const on = along(leg.way, Math.min(spent, leg.way.cost))
  const { points } = leg.way
  const next = Math.min(on.next, points.length - 1)
  const facing = facingOf(points[Math.max(0, next - 1)]!, points[next]!)
  const walks = time - leg.begins < leg.walks
  return {
    at: on.at, facing, walks, does: walks ? null : (leg.stop.does ?? null),
    climbs: walks && on.by && on.by !== 'drop' ? { from: points[on.next - 1]!, to: points[on.next]!, share: on.share } : null,
  }
}
