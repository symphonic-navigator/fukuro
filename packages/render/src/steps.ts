// When a foot comes down, and on what. Only the arithmetic: the stage tells whoever wants to make a sound of it.
import type { Point2 } from './view.ts'

/** When feet come down in a pose that goes on and on: moments in its own seconds, again after every `every`. */
export interface Tread { at: readonly number[]; every: number }
/** For figures that say nothing about it. */
export const USUAL: Tread = { at: [0, 0.22], every: 0.44 }

/** Whether a foot has come down after `from` and until `to`. Longer than a step ago, and nobody heard it. */
export function landed({ at, every }: Tread, from: number, to: number): boolean {
  if (to <= from || to - from > every) return false
  return at.some((moment) => Math.floor((to - moment) / every) > Math.floor((from - moment) / every))
}
/** Finds the moments in the heights of each foot, measured evenly over `seconds`. A clip may hold several strides. */
export function treadOf(feet: readonly (readonly number[])[], seconds: number): Tread | null {
  const at = feet.flatMap((heights) => {
    const [low, high] = [Math.min(...heights), Math.max(...heights)]
    if (high - low < 1e-4) return []
    const share = heights.map((it) => (it - low) / (high - low))
    // It has to have swung: what lifts only a little is the foot rolling off.
    const down: number[] = []
    let swings = false
    for (let i = 0; i < share.length * 2; i++) {
      const now = share[i % share.length]!
      if (now > 0.55) swings = true
      else if (swings && now < 0.22) { swings = false; if (i >= share.length) down.push(((i - share.length) / share.length) * seconds) }
    }
    return down
  })
  return at.length === 0 ? null : { at: at.sort((a, b) => a - b), every: seconds }
}

/** A floor above the ground, or stairs. In units. */
export interface Platform { at: Point2; along: Point2; half: readonly [number, number]; low: number; high: number; surface?: string | undefined }
/** What a foot stands on that is `lift` above the ground, or null if no floor is there. */
export function platformAt(floors: readonly Platform[], { x, y }: Point2, lift: number): Platform | null {
  let [found, nearest]: [Platform | null, number] = [null, 0.35]
  for (const floor of floors) {
    const [dx, dy] = [x - floor.at.x, y - floor.at.y]
    const [far, aside] = [dx * floor.along.x + dy * floor.along.y, dy * floor.along.x - dx * floor.along.y]
    if (Math.abs(far) > floor.half[0] + 0.1 || Math.abs(aside) > floor.half[1] + 0.1) continue
    const share = Math.min(1, Math.max(0, far / (floor.half[0] * 2) + 0.5))
    const off = Math.abs(floor.low + (floor.high - floor.low) * share - lift)
    if (off < nearest) [found, nearest] = [floor, off]
  }
  return found
}

/** How a place sounds from where the player looks: -1 is the left edge of the picture and 1 the right one, and 1 is as loud as it gets. */
export interface Heard { pan: number; near: number }
/** `across`: where it is in the picture, from -1 to 1. `far`: squares from the middle of what is looked at. `zoom`: squares from there to the camera. */
export function heardFrom(across: number, far: number, zoom: number): Heard {
  const near = 1 / (1 + (far / 9) ** 2)
  return { pan: Math.max(-1, Math.min(1, across)), near: near * Math.min(1, Math.max(0.3, 24 / Math.max(1, zoom))) }
}
