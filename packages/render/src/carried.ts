// Light that somebody carries: who of them really shines, and how bright they are at this moment. No graphics in here.
import { nearestLamps } from './nearby.ts'

/** As far as `feet` it is bright, and it fades until twice as far. */
export interface CarriedLight { feet: number; color?: string }
/** A light on its way with somebody. `level`: 0 to 1, while it comes and goes. */
export interface Shining { who: string; feet: number; color: string; level: number }
/** What a landscape hears of it, in the light of the graphics chip. */
export interface Glow { feet: number; color: readonly [number, number, number]; level: number }

/** How many shine at the same time, by quality. */
export const CARRIED_LIGHTS = { low: 1, medium: 2, high: 2 } as const
/** The color of light nobody has said anything about: that of a small flame. */
const FLAME = '#ffd9a0'
/** How fast a light comes and goes, per second. */
const FADE = 2.5

export class Bearers {
  /** One entry for each light. It grows and never shrinks: another number of lights means new materials for everything in the picture. */
  readonly places: (Shining | null)[] = []
  /** `at`: what the camera looks at. Those near it shine, if there are more of them than `most`. */
  step(bearers: readonly { id: string; x: number; y: number; light: CarriedLight }[], at: { x: number; y: number }, most: number, dt: number): void {
    while (this.places.length < Math.min(most, bearers.length)) this.places.push(null)
    const now = this.places.map((it) => { const i = bearers.findIndex((b) => b.id === it?.who); return i < 0 ? null : i })
    const wanted = nearestLamps(bearers, now, at, this.places.length)
    // With enough lights for all of them, whoever has one keeps it.
    const free = wanted.filter((i) => i !== null && !now.includes(i))
    this.places.forEach((it, place) => {
      const own = now[place] ?? null
      if (it && (own === null || !wanted.includes(own))) {
        const level = it.level - dt * FADE
        this.places[place] = level > 0 ? { ...it, level } : null
        return
      }
      const next = own ?? free.shift() ?? null
      if (next === null) return
      const { id, light } = bearers[next]!
      this.places[place] = { who: id, feet: light.feet, color: light.color ?? FLAME, level: Math.min(1, (it?.level ?? 0) + dt * FADE) }
    })
  }
  levelOf(who: string): Shining | null { return this.places.find((it) => it?.who === who) ?? null }
}
