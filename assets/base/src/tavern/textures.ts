// Tiles for wood, stone, plaster and cloth, in one texture with layers, so that the whole room is one material.
// Red and green hold the slope of the relief, blue its height, alpha a variation.
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three/webgpu'
import { cloudy, pebbles, swirl, tile, type Relief } from '../cave/textures.ts'

const SIDE = 256
/** Fibers run along x: noise that is pulled long in this direction still tiles. */
const wood: Relief = (x, y) => {
  const bend = swirl(x, y, 2) * 0.03
  const at = y + bend
  const streaks = swirl(x, at * 6, 3, 1) * 0.55 + swirl(x, at * 12, 5, 2) * 0.4 + swirl(x, at * 20, 6, 3) * 0.3
  const rings = Math.sin(at * Math.PI * 2 * 5 + swirl(x, y * 3, 2, 4) * 4)
  const pores = Math.max(0, swirl(x, at * 10, 9, 6) - 0.2)
  return [0.56 + streaks * 0.42 + rings * 0.07 - pores * 0.5, 0.5 + cloudy(x, y * 2, 2, 4) * 1.3]
}
const stone: Relief = (x, y) => {
  const a = pebbles(x, y, 9)
  return [0.5 + cloudy(x, y, 6, 5) * 0.9 - (a[2] > 0.7 ? 0.18 * (1 - Math.min(1, a[0] * 3)) : 0), 0.5 + cloudy(x + 0.4, y, 3, 4) * 1.2]
}
const plaster: Relief = (x, y) => [0.62 + cloudy(x, y, 4, 5) * 0.6 - Math.max(0, swirl(x, y, 3, 7) - 0.28) * 1.2, 0.5 + cloudy(x + 0.2, y, 2, 5) * 1.3]
const cloth: Relief = (x, y) => [0.5 + 0.22 * Math.sin(x * Math.PI * 2 * 40) * Math.sin(y * Math.PI * 2 * 40) + cloudy(x, y, 8, 3) * 0.5, 0.5 + cloudy(x + 0.7, y, 4, 4)]
const plain: Relief = () => [0.62, 0.5]

let made: DataArrayTexture | null = null
export function tavernTextures(): DataArrayTexture {
  if (made) return made
  const layers = [wood, stone, plaster, cloth, plain]
  const data = new Uint8Array(SIDE * SIDE * 4 * layers.length)
  layers.forEach((relief, i) => data.set(tile(relief, relief === cloth ? 3 : 5, SIDE), i * SIDE * SIDE * 4))
  const map = new DataArrayTexture(data, SIDE, SIDE, layers.length)
  Object.assign(map, { format: RGBAFormat, type: UnsignedByteType, wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, needsUpdate: true })
  return (made = map)
}
/** Sharper at flat angles, for a price. */
export function sharpenTavern(samples: number): void {
  const map = tavernTextures()
  if (map.anisotropy === samples) return
  map.anisotropy = samples
  map.needsUpdate = true
}
