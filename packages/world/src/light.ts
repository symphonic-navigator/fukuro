// How bright it is somewhere. Whatever draws the scene and whatever rules it ask about the same sources.
import type { Ground, Location } from './grid.ts'
import { HEADROOM } from './grid.ts'
import { sees } from './sight.ts'
import type { Now } from './ways.ts'

export const LIGHTS = ['dark', 'dim', 'normal', 'bright'] as const
export type Light = (typeof LIGHTS)[number]
/** Within `feet` it is normal light, and as far again it is one step brighter than it would be. */
export interface LightSource { at: Location; feet: number }
export interface Lighting {
  /** Under the sky, and with something overhead. */
  open: Light
  roofed: Light
  sources: readonly LightSource[]
}
export const brighter = (light: Light, steps = 1): Light => LIGHTS[Math.max(0, Math.min(LIGHTS.length - 1, LIGHTS.indexOf(light) + steps))]!
const over = (a: Light, b: Light): Light => (LIGHTS.indexOf(a) >= LIGHTS.indexOf(b) ? a : b)
/** Higher than this, a roof keeps nothing off. */
const ROOF = 40

export function lightAt(ground: Ground, at: Location, light: Lighting, now: Pick<Now, 'objects'>): Light {
  const surface = ground.surfaceAt(at)
  const base = surface >= 0 && ground.room[surface]! >= HEADROOM && ground.room[surface]! < ROOF ? light.roofed : light.open
  let best = base
  for (const source of light.sources) {
    if (LIGHTS.indexOf(best) >= LIGHTS.indexOf('normal')) break
    const far = Math.hypot(at.x - source.at.x, at.y - source.at.y, (ground.heightAt(at) - ground.heightAt(source.at)) / 5) * 5
    if (far > 2 * source.feet + 1e-6 || sees(ground, source.at, at, now) === 'blocked') continue
    best = over(best, far <= source.feet + 1e-6 ? 'normal' : over(base, brighter(base) === 'bright' ? 'normal' : brighter(base)))
  }
  return best
}
