// Three tiling textures, worked out once: rock, ground and moving water.
// Red and green hold the slope of the relief, blue its height, alpha a variation (for water: the bright net on the bottom).
import type { DataTexture } from 'three/webgpu'
import { bakeTile, cloudy, down, pebbles, ridges, sharpenTile, smooth, swirl, type Relief } from '@fukuro/render/land'

const rock: Relief = (x, y) => {
  const w = [x + cloudy(x, y, 5, 3) * 0.07, y + cloudy(x + 0.37, y, 5, 3) * 0.07] as const
  const [c, d] = [pebbles(...w, 7), pebbles(...w, 19, 1)]
  const h = 0.45 * ridges(...w, 4) + 0.5 * cloudy(x, y, 8) + 0.16 * (1 - c[0]) * (0.5 + c[2]) + 0.05 * (1 - d[0]) - 0.16 * (1 - smooth(0, 0.07, c[1] - c[0])) - (d[2] > 0.4 ? 0.05 * (1 - smooth(0, 0.09, d[1] - d[0])) : 0)
  return [h, 0.5 + cloudy(x + 0.2, y, 3, 4) * 1.1]
}
const gravel: Relief = (x, y) => {
  const w = [x + cloudy(x, y, 5, 3) * 0.07, y + cloudy(x + 0.37, y, 5, 3) * 0.07] as const
  const [a, b, c] = [pebbles(...w, 11), pebbles(...w, 26, 1), pebbles(x, y, 60, 2)]
  const big = a[2] > 0.55 ? down(0.5, 0.1, a[0]) : 0
  const small = b[2] > 0.35 ? down(0.5, 0.08, b[0]) : 0
  const grain = down(0.55, 0.1, c[0])
  return [0.3 + 0.55 * cloudy(x, y, 4) + 0.35 * Math.max(big * 0.8, small * 0.5, grain * 0.22), 0.5 + cloudy(x + 0.6, y, 4, 4) * 0.9 + (a[2] - 0.6) * big * 0.8 + (b[2] - 0.6) * small * 0.5]
}
const water: Relief = (x, y) => {
  const w = [x + cloudy(x, y, 5, 3) * 0.07, y + cloudy(x + 0.37, y, 5, 3) * 0.07] as const
  const c = pebbles(x + swirl(x, y, 9, 5) * 0.035, y + swirl(x, y, 9, 6) * 0.035, 9)
  return [0.5 + 0.9 * (swirl(...w, 6) * 0.5 + swirl(...w, 13) * 0.28 + swirl(...w, 27) * 0.13 + swirl(x, y, 51) * 0.05), Math.pow(1 - smooth(0, 0.55, c[1] - c[0]), 2.4)]
}
let baked: { rock: DataTexture; gravel: DataTexture; water: DataTexture } | null = null
/** Sharper at flat angles, for a price: on a weak machine this alone is a third of the cave. */
export function sharpen(samples: number): void {
  for (const map of Object.values(caveTextures())) sharpenTile(map, samples)
}
export const caveTextures = () => (baked ??= { rock: bakeTile(rock, 6.5), gravel: bakeTile(gravel, 5.5), water: bakeTile(water, 13) })
