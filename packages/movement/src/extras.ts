// Wings and tails. They are bones like all others, but only some bodies have them, and whoever is told nothing about them moves them alone.
import { back, times, type Turn, type Turns } from '@fukuro/body'
import { euler } from './solve.ts'

/** A tail is a chain. Each link does what the one before did a moment ago, so a wave runs to the tip. As the body stands in the file, it points straight back. */
export const TAIL: readonly string[] = Array.from({ length: 8 }, (_, i) => `Tail${i}`)
export const WINGS = ['WingLeft', 'WingRight'] as const
/** How much later each link moves, in seconds. */
const LAG = 0.06
export interface TailPose { swing: number; lift: number; curl: number }
/** `ago`: what the tail was told so many seconds ago. */
export function tailTurns(ago: (seconds: number) => TailPose): Turns {
  const turns: Turns = new Map()
  let above: Turn | null = null
  TAIL.forEach((name, i) => {
    const { swing, lift, curl } = ago(i * LAG)
    const share = i / TAIL.length
    // It leaves the body downward and comes up toward the tip.
    const turn = euler(-60 + lift * 86 + share * share * curl * 178, -swing * (0.35 + share * 1.15), 0)
    turns.set(name, above ? times(back(above), turn) : turn)
    above = turn
  })
  return turns
}
/** `beat`: how many beats of the wings have gone by, `reach`: how far they go. They point back and to the side when they rest. */
export function wingTurns(beat: number, reach: number): Turns {
  const wave = Math.sin(beat * 2 * Math.PI)
  return new Map(WINGS.map((name, i) => { const sign = i === 0 ? 1 : -1; return [name, euler(0, sign * (29 - reach * 77 * wave), sign * (3 + reach * 7 * wave))] }))
}
/** What they do while nobody tells them anything. */
export const tailAlone = (seconds: number): Turns => tailTurns((ago) => ({ swing: Math.sin((seconds - ago) * 1.7) * 13, lift: 0.12 + Math.sin((seconds - ago) * 0.6) * 0.05, curl: 0.35 }))
export const wingsAlone = (seconds: number, reach = 0.16): Turns => wingTurns(seconds * 0.55, reach)
