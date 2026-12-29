// Where somebody leans to, as a number between two ends, such as from evil to good. Content says what the ends are and what lies between them.
import type { Leaning, LeaningStep } from './schema.ts'
import type { CreatureState } from './state.ts'
import type { World } from './world.ts'

export interface Lean { value: number; /** Ids of the steps it stands on. */ steps: string[] }

/** On a step one stays until the value is clearly back, so nobody flickers at its edge. */
const stands = ({ from, until }: Pick<LeaningStep, 'from' | 'until'>, value: number, already: boolean): boolean => {
  const line = already ? until : from
  return from > until ? value >= line : value <= line
}
const stepsAt = (leaning: Leaning, value: number, before: readonly string[]): string[] =>
  leaning.steps.filter((step) => stands(step, value, before.includes(step.id))).map((step) => step.id)
/** Whether players see it at a place, or anywhere at all. */
export const leaningShown = ({ shown }: Pick<Leaning, 'shown'>, at?: 'after-answer' | 'sheet'): boolean => (typeof shown === 'boolean' ? shown : at === undefined ? shown.length > 0 : shown.includes(at))
export const within = ({ min, max }: Leaning, value: number): number => Math.min(max, Math.max(min, value))
export const freshLean = (leaning: Leaning, value = leaning.start): Lean => ({ value: within(leaning, value), steps: stepsAt(leaning, within(leaning, value), []) })
/** Where somebody with this alignment begins: at the place of their letter, if the leaning gives it one. */
export const beginsAt = (leaning: Leaning, alignment: string): number => leaning.alignment.find((a) => a.at !== undefined && alignment.includes(a.letter))?.at ?? leaning.start
type Leaner = Pick<CreatureState, 'leanings' | 'alignment'>
/** How a creature leans now. Whoever has never been moved stands where their alignment puts them. */
export const leanOf = (creature: Leaner, leaning: Leaning): Lean => creature.leanings[leaning.id] ?? freshLean(leaning, beginsAt(leaning, creature.alignment))

/** The steps somebody stands on, in full. */
export function standingOn(creature: Leaner, leaning: Leaning): LeaningStep[] {
  const { steps } = leanOf(creature, leaning)
  return leaning.steps.filter((s) => steps.includes(s.id))
}
/** How far somebody has gone from the start, from -1 (all the way down) to 1. */
export const shareOf = ({ min, max, start }: Leaning, value: number): number => (value === start ? 0 : value > start ? (value - start) / (max - start) : (value - start) / (start - min))
/** The looks a portrait should take on, from the steps somebody stands on. The last step in the list counts most. */
export const looksOf = (creature: Leaner, leanings: readonly Leaning[]): string[] =>
  leanings.flatMap((l) => standingOn(creature, l).flatMap((s) => s.look ?? []).reverse())
/** What grows on a face, such as horns. In the same order. */
export const growsOn = (creature: Leaner, leanings: readonly Leaning[]): LeaningStep['grows'] =>
  leanings.flatMap((l) => standingOn(creature, l).flatMap((s) => s.grows ?? []).reverse())[0]

export function movedTo(leaning: Leaning, before: Lean, value: number): Lean & { entered: string[]; left: string[] } {
  const next = within(leaning, value)
  const steps = stepsAt(leaning, next, before.steps)
  return { value: next, steps, entered: steps.filter((s) => !before.steps.includes(s)), left: before.steps.filter((s) => !steps.includes(s)) }
}

const AXES = ['LC', 'GE'] as const
const WORDS: Record<string, string> = { L: 'Lawful', C: 'Chaotic', G: 'Good', E: 'Evil' }
/** The part of the alignment that a leaning decides, in words. Null if it decides none. */
export function alignmentWord(leaning: Leaning, alignment: string): string | null {
  const axes = AXES.filter((axis) => leaning.alignment.some((a) => axis.includes(a.letter)))
  if (axes.length === 0) return null
  return axes.map((axis) => WORDS[[...alignment].find((letter) => axis.includes(letter)) ?? ''] ?? 'Neutral').join(', ')
}
/** The alignment after the value has moved. Each leaning only touches the letters it names. */
export function alignmentAt(leaning: Leaning, value: number, alignment: CreatureState['alignment']): CreatureState['alignment'] {
  const letters = AXES.map((axis) => {
    const now = [...alignment].find((letter) => axis.includes(letter)) ?? ''
    const mine = leaning.alignment.filter((a) => axis.includes(a.letter))
    if (mine.length === 0) return now
    const reached = mine.find((a) => stands(a, value, false))
    if (reached) return reached.letter
    const old = mine.find((a) => a.letter === now)
    return old && !stands(old, value, true) ? '' : now
  })
  const [order, good] = letters as [string, string]
  return (order || good ? `${order || 'N'}${good || 'N'}` : 'N') as CreatureState['alignment']
}

/** The average of the whole party, for whoever needs one number for everybody. */
export function leanOfParty(w: World, id: string): number {
  const leaning = w.content.leaning(id)
  const members = w.state.party.filter((m) => m.as !== 'reserve').map((m) => w.state.creatures[m.creature]).filter((c) => c !== undefined && !c.dead) as CreatureState[]
  return members.length === 0 ? leaning.start : members.reduce((sum, c) => sum + leanOf(c, leaning).value, 0) / members.length
}
