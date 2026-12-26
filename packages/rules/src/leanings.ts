// Where somebody leans to, as a number between two ends, such as from hell to heaven. Content says what the ends are and what lies between them.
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
export const within = ({ min, max }: Leaning, value: number): number => Math.min(max, Math.max(min, value))
export const freshLean = (leaning: Leaning, value = leaning.start): Lean => ({ value: within(leaning, value), steps: stepsAt(leaning, within(leaning, value), []) })
/** How a creature leans now. Whoever has never been moved stands at the start. */
export const leanOf = (creature: Pick<CreatureState, 'leanings'>, leaning: Leaning): Lean => creature.leanings[leaning.id] ?? freshLean(leaning)

/** The steps somebody stands on, in full. */
export function standingOn(creature: Pick<CreatureState, 'leanings'>, leaning: Leaning): LeaningStep[] {
  const { steps } = leanOf(creature, leaning)
  return leaning.steps.filter((s) => steps.includes(s.id))
}
/** How far somebody has gone from the start, from -1 (all the way down) to 1. */
export const shareOf = ({ min, max, start }: Leaning, value: number): number => (value === start ? 0 : value > start ? (value - start) / (max - start) : (value - start) / (start - min))
/** The looks a portrait should take on, from the steps somebody stands on. The last step in the list counts most. */
export const looksOf = (creature: Pick<CreatureState, 'leanings'>, leanings: readonly Leaning[]): string[] =>
  leanings.flatMap((l) => standingOn(creature, l).flatMap((s) => s.look ?? []).reverse())

export function movedTo(leaning: Leaning, before: Lean, value: number): Lean & { entered: string[]; left: string[] } {
  const next = within(leaning, value)
  const steps = stepsAt(leaning, next, before.steps)
  return { value: next, steps, entered: steps.filter((s) => !before.steps.includes(s)), left: before.steps.filter((s) => !steps.includes(s)) }
}

const AXES = ['LC', 'GE'] as const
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
