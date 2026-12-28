// A movement as data: keys over time, and what a copy takes from its original.
import { CHANNELS, type Extra, type PartId } from './channels.ts'

/** A moment in seconds, and the number there. */
export type Key = readonly [at: number, value: number]
/** A moment that means something: a blow lands, a foot touches the ground. */
export interface Mark { at: number; name: string }
/** What somebody has to say about a moment of a part. */
export interface Note { at: number; part: PartId; by: string; text: string; done?: boolean }
export interface Movement {
  name: string
  /** Another movement. What this one says nothing about comes from there: its length and rhythm always, and each number without keys of its own. */
  follows?: string
  /** A clip that the body brings along. The keys are corrections on top of it then. */
  recording?: string
  /** Of a copy that follows, the length of the original counts. */
  seconds: number
  loop: boolean
  /** What it moves besides the body. Whoever has none does the rest. */
  needs: readonly Extra[]
  marks: readonly Mark[]
  /** By channel, sorted by time. */
  keys: Readonly<Record<string, readonly Key[]>>
  notes: readonly Note[]
}
/** Movements by the name of their file. */
export type Library = Readonly<Record<string, Movement>>
/** All numbers at one moment, by channel. */
export type Pose = Readonly<Record<string, number>>

/** The one it follows, and the one that follows, up to the first that stands on its own. */
export function line(all: Library, id: string): Movement[] {
  const [found, seen] = [[] as Movement[], new Set<string>()]
  for (let at: string | undefined = id; at !== undefined && all[at] && !seen.has(at); at = all[at]!.follows) { seen.add(at); found.push(all[at]!) }
  return found
}
/** Length, rhythm and recording: they come from the original. */
export function basis(all: Library, id: string): Pick<Movement, 'seconds' | 'loop' | 'marks' | 'recording'> {
  const { seconds, loop, marks, recording } = line(all, id).at(-1)!
  return { seconds, loop, marks, ...(recording === undefined ? {} : { recording }) }
}
/** The keys of a channel: its own, or those of the movement it follows. */
export const keysOf = (all: Library, id: string, channel: string): readonly Key[] | null => line(all, id).find((it) => it.keys[channel])?.keys[channel] ?? null
/** Everything it moves besides the body, with what comes from its original. */
export const needsOf = (all: Library, id: string): Extra[] => [...new Set(line(all, id).flatMap((it) => it.needs))]

/** Where a number is that nobody has said anything about. On a recording that is: as recorded. */
export function usualOf(recorded: boolean, channel: string): number {
  const it = CHANNELS.get(channel)!
  return recorded && !it.extra ? 0 : it.usual
}
/** A smooth curve through all keys that never swings past one: a foot on the ground stays on the ground. In a loop its end runs into its beginning. */
export function curve(keys: readonly Key[], t: number, seconds: number, loop: boolean): number {
  const n = keys.length
  const [first, last] = [keys[0]!, keys[n - 1]!]
  if (n === 1 || t <= first[0]) return first[1]
  if (t >= last[0]) return last[1]
  let i = 0
  while (keys[i + 1]![0] < t) i++
  const round = loop && first[0] < 0.001 && last[0] > seconds - 0.001
  const slope = (j: number): number => {
    const here = keys[j]!
    const before = keys[j - 1] ?? (round ? [keys[n - 2]![0] - seconds, keys[n - 2]![1]] as const : null)
    const after = keys[j + 1] ?? (round ? [keys[1]![0] + seconds, keys[1]![1]] as const : null)
    if (!before || !after) return 0
    const [up, on] = [(here[1] - before[1]) / (here[0] - before[0]), (after[1] - here[1]) / (after[0] - here[0])]
    return up * on <= 0 ? 0 : (2 * up * on) / (up + on)
  }
  const [a, b] = [keys[i]!, keys[i + 1]!]
  const h = b[0] - a[0]
  const u = (t - a[0]) / h
  const [u2, u3] = [u * u, u * u * u]
  return a[1] * (2 * u3 - 3 * u2 + 1) + slope(i) * h * (u3 - 2 * u2 + u) + b[1] * (3 * u2 - 2 * u3) + slope(i + 1) * h * (u3 - u2)
}
export function valueAt(all: Library, id: string, channel: string, t: number): number {
  const { seconds, loop, recording } = basis(all, id)
  const keys = keysOf(all, id, channel)
  return keys ? curve(keys, t, seconds, loop) : usualOf(recording !== undefined, channel)
}
export const poseAt = (all: Library, id: string, t: number): Pose => Object.fromEntries([...CHANNELS.keys()].map((channel) => [channel, valueAt(all, id, channel, t)]))
/** The moment `t` seconds from the start, for a movement that repeats or stops. */
export const momentOf = ({ seconds, loop }: Pick<Movement, 'seconds' | 'loop'>, t: number): number => (loop && seconds > 0 ? ((t % seconds) + seconds) % seconds : Math.min(seconds, Math.max(0, t)))
/** When something happens that a mark names. */
export const markAt = (all: Library, id: string, name: string): number | undefined => basis(all, id).marks.find((it) => it.name === name)?.at
