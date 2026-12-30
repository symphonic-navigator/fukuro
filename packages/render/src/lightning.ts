// The light of a lightning: how bright it is from picture to picture, and from where it comes.
export interface Strike {
  /** 0 to 1. How much of it arrives here. */
  light: number
  /** Where it stands in the sky, in degrees around the scene. */
  direction: number
  /** One slow glow in place of the flicker, and much weaker. */
  soft?: boolean
  /** Whoever the player looks after stands under a roof: hardly any of it falls on people and things. */
  inside?: boolean
}
/** What a landscape is told. `from` is a direction of length 1, y points up. */
export interface SkyLight { level: number; from: readonly [number, number, number] }
export const NO_LIGHTNING: SkyLight = { level: 0, from: [0, 1, 0] }
/** Its color. */
export const BOLT = '#c4d6ff'
/** How much of it the haze behind everything takes on at its brightest. A land that ends in this haze has to do the same. */
export const HAZE_LIGHT = 0.5
/** Seconds after which it is dark again. */
export const LASTS = { full: 1.4, soft: 2.6 } as const
/** Between the first stroke and the one after it. At most three flashes a second are thought to be safe; this makes two in all. */
const AGAIN = 0.42

const stroke = (t: number, rise: number, fade: number) => (t <= 0 ? 0 : t < rise ? t / rise : Math.exp(-(t - rise) / fade))
/** How bright it is after so many seconds, 0 to 1. */
export function brightness(seconds: number, { light, soft = false }: Pick<Strike, 'light' | 'soft'>): number {
  const lasts = soft ? LASTS.soft : LASTS.full
  if (seconds <= 0 || seconds >= lasts) return 0
  // The end of a fade must not be a step.
  const end = Math.min(1, (lasts - seconds) / 0.3)
  if (soft) return light * 0.22 * stroke(seconds, 0.5, 0.6) * end
  return light * Math.max(stroke(seconds, 0.04, 0.11), 0.65 * stroke(seconds - AGAIN, 0.05, 0.26)) * end
}
export function skyLight(seconds: number, strike: Strike): SkyLight {
  const level = brightness(seconds, strike)
  if (level === 0) return NO_LIGHTNING
  const [turn, up] = [(strike.direction * Math.PI) / 180, 0.72]
  const flat = Math.sqrt(1 - up * up)
  return { level, from: [Math.sin(turn) * flat, up, Math.cos(turn) * flat] }
}
