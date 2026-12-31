// Who aims at what, read from the steps of a film before it is played.
import type { Cue, Point2 } from './view.ts'

/** Creatures that do something now, and where it arrives: other creatures, or places in squares. */
export interface Aim { who: string[]; at: (string | Point2)[] }

const OVER: ReadonlySet<Cue['type']> = new Set(['strike', 'cast', 'move', 'focus', 'turn', 'gleam'])

/** What begins with this step. A spell is followed to where it lands, so that the camera is there before it. Null: nobody aims at anybody. */
export function aimOf(steps: readonly (readonly Cue[])[], from: number): Aim | null {
  const [who, at] = [new Set<string>(), new Map<string, string | Point2>()]
  const aims = (it: string | Point2) => at.set(typeof it === 'string' ? it : `${it.x},${it.y}`, it)
  let casts = false
  for (const cue of steps[from] ?? []) {
    if (cue.type === 'strike') (who.add(cue.who), aims(cue.target))
    if (cue.type === 'projectile') (who.add(cue.from), aims(cue.to))
    if (cue.type === 'cast') (who.add(cue.who), casts = true, cue.at && aims(cue.at))
  }
  if (who.size === 0) return null
  for (let i = from + 1; casts && i < steps.length && !steps[i]!.some((cue) => OVER.has(cue.type)); i++) {
    for (const cue of steps[i]!) {
      if (cue.type === 'projectile') aims(cue.to)
      if (cue.type === 'flash' || cue.type === 'hurt') aims(cue.who)
      if (cue.type !== 'burst' || cue.squares.length === 0) continue
      // Of a large one its corners are enough.
      const [xs, ys] = [0, 1].map((n) => cue.squares.map((key) => Number(key.split(',')[n]) + 0.5)) as [number[], number[]]
      const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      for (const [x, y] of [[left, top], [right, top], [left, bottom], [right, bottom]] as const) aims({ x, y, ...(cue.height === undefined ? {} : { height: cue.height }) })
    }
  }
  for (const id of who) at.delete(id)
  return at.size > 0 || casts ? { who: [...who], at: [...at.values()] } : null
}
