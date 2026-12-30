// The automatic quality: watches how long pictures take, and says when to spend less. No graphics and no clock in here.

import type { OwnQuality } from './spend.ts'

/** What an asset has to know. `frugal` is for the stage alone: there assets are built as for `low`. */
export type Quality = 'low' | 'medium' | 'high'
export type Level = Quality | 'frugal'
/** auto begins high and steps down whenever the picture stutters. A quality of the player's own stays as it is. */
export type QualityChoice = Level | 'auto' | OwnQuality

/** One step of the automatic quality. `fit` makes the picture smaller on each side before the level itself changes, because that
 *  is seen least. `cost` is how long a picture takes compared to the first step: high, medium and low were measured on a laptop. */
export interface Rung { level: Level; fit: number; cost: number }
export const RUNGS: readonly Rung[] = [
  { level: 'high', fit: 1, cost: 1 }, { level: 'high', fit: 0.82, cost: 0.72 },
  { level: 'medium', fit: 1, cost: 0.43 }, { level: 'medium', fit: 0.82, cost: 0.33 },
  { level: 'low', fit: 1, cost: 0.27 }, { level: 'low', fit: 0.84, cost: 0.21 },
  { level: 'frugal', fit: 1, cost: 0.15 }, { level: 'frugal', fit: 0.8, cost: 0.11 },
]
/** Longer than this for one picture is too long. */
export const SLOW = 1 / 38
const WATCH = 1.5

export class Pace {
  rung: number
  #time = 0
  #frames = 0
  #slow = 0
  #gaps = 0
  constructor(from: Level = 'high') { this.rung = RUNGS.findIndex((it) => it.level === from) }
  get now(): Rung { return RUNGS[this.rung]! }
  /** Takes the seconds since the last picture. True: there is a new step. Two slow stretches in a row are needed for one.
   *  `limit` is how many pictures a second are wanted at most; 0 is as many as possible.
   *  One long gap comes from a hidden tab or from loading and does not count; three in a row are a machine out of breath. */
  seen(seconds: number, limit = 0): boolean {
    const last = RUNGS.length - 1
    if (this.rung === last) return false
    this.#gaps = seconds > 1 ? this.#gaps + 1 : 0
    if (this.#gaps >= 3) return this.#go(last)
    if (seconds > 1) return false
    this.#time += seconds
    this.#frames++
    if (this.#time < WATCH) return false
    const mean = this.#time / this.#frames
    this.#time = this.#frames = 0
    const enough = Math.max(SLOW, limit > 0 ? 1.2 / limit : 0)
    this.#slow = mean > enough ? this.#slow + 1 : 0
    if (this.#slow < 2) return false
    // Straight to the step that should be fast enough. Every stop on the way there would be another three seconds of stutter.
    const wanted = this.now.cost * ((enough * 0.95) / mean)
    const next = RUNGS.findIndex((it, i) => i > this.rung && it.cost <= wanted)
    return this.#go(next < 0 ? last : next)
  }
  #go(rung: number): boolean {
    this.rung = rung
    this.#gaps = this.#slow = this.#time = this.#frames = 0
    return true
  }
}
