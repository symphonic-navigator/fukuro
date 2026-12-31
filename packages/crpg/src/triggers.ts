// Marked areas of a scene: when the party comes into one, something is called. What that is, the story decides.
import { coverOf } from '@fukuro/world'
import { z } from 'zod'
import { plain, ShapeSchema } from './music.ts'

const Pair = z.tuple([z.number(), z.number()])
export const TRIGGER_TIMES = ['every', 'first'] as const
/** An area is as large as its shapes, its marked squares and its outline together. */
export const TriggerSchema = z.strictObject({
  key: z.string().min(1),
  /** For whoever builds the scene. Players never read it. */
  name: z.string().optional(),
  /** Rectangles and discs. `at` is the middle. */
  shapes: z.array(ShapeSchema).default([]),
  /** Single squares, as "x,y". */
  squares: z.array(z.string().regex(/^\d+,\d+$/)).default([]),
  /** The corners of a polygon, one after the other. */
  outline: z.array(Pair).default([]),
  /** Only on floors between these heights, in feet. */
  heights: Pair.optional(),
  /** Every time the party comes in, or only the first time. */
  times: z.enum(TRIGGER_TIMES).default('every'),
  /** The short way to a remark: the bark that is said. For everything else a reaction of the story waits for `passed`. */
  says: z.string().optional(),
})
export type Trigger = z.infer<typeof TriggerSchema>

/** Is this point inside a polygon? Where it crosses itself, it has holes. */
export function inOutline(outline: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [[ax, ay], [bx, by]] = [outline[i]!, outline[j]!]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}
/** How far one has to be outside before an area is left, in squares. Otherwise somebody who sways at its edge would come in again and again. */
const EDGE = 0.75
const AROUND = [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * EDGE, Math.sin((i * Math.PI) / 4) * EDGE])] as [number, number][]
export function inTrigger(trigger: Pick<Trigger, 'shapes' | 'squares' | 'outline' | 'heights'>, { x, y, height = 0 }: { x: number; y: number; height?: number }, wasIn = false): boolean {
  if (trigger.heights && (height < trigger.heights[0] || height > trigger.heights[1])) return false
  const covers = (px: number, py: number) => trigger.shapes.some((shape) => coverOf(plain(shape)).at(px, py) !== null) || trigger.squares.includes(`${Math.floor(px)},${Math.floor(py)}`) || (trigger.outline.length > 2 && inOutline(trigger.outline, px, py))
  return wasIn ? AROUND.some(([dx, dy]) => covers(x + dx, y + dy)) : covers(x, y)
}

export interface Passed { trigger: string; who: string }
/**
 * Who has come into which area. `walkers` in marching order: the first of them who is inside counts as the one who came. `inside`: the areas somebody was
 * in until now. `done`: those that were for the first time only, and are used up.
 */
export function passing(triggers: readonly Trigger[], walkers: readonly { id: string; x: number; y: number; height?: number }[], { inside, done }: { inside: readonly string[]; done: readonly string[] }): { events: Passed[]; inside: string[]; done: string[] } {
  const events: Passed[] = []
  const now: string[] = []
  const used = [...done]
  for (const trigger of triggers) {
    const { key } = trigger
    if (used.includes(key)) continue
    const was = inside.includes(key)
    const who = walkers.find((walker) => inTrigger(trigger, walker, was))
    if (!who) continue
    now.push(key)
    if (was) continue
    events.push({ trigger: key, who: who.id })
    if (trigger.times === 'first') used.push(key)
  }
  return { events, inside: now, done: used }
}

/** What is wrong with the areas themselves, as sentences. */
export function triggerFaults(triggers: readonly Trigger[]): string[] {
  const faults: string[] = []
  const seen = new Set<string>()
  for (const { key, shapes, squares, outline } of triggers) {
    if (seen.has(key)) faults.push(`Two triggers have the key "${key}". Nobody would know which one is meant.`)
    seen.add(key)
    if (outline.length > 0 && outline.length < 3) faults.push(`Trigger "${key}": an outline needs at least three corners.`)
    if (shapes.length + squares.length + outline.length === 0) faults.push(`Trigger "${key}" covers nothing. Give it "shapes", "squares" or an "outline".`)
  }
  return faults
}
