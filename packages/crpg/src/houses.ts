// Which house somebody is in. Nobody writes that down: it follows from the roofs, which the rain knows already.
import type { BattleMap } from '@fukuro/rules'
import type { Ground } from '@fukuro/world'
import type { LandOf } from './ground.ts'
import type { Scene } from './scene.ts'
import { sheltered } from './weather.ts'

/** Squares as "x,y" and the number of their house. Squares side by side under a roof are one house, on all floors. */
export type Houses = Readonly<Record<string, number>>

export function housesIn(scene: Pick<Scene, 'size' | 'land' | 'roofs'>, landOf: LandOf = () => undefined): Houses {
  const land = scene.land === undefined ? undefined : landOf(scene.land)
  const houses: Record<string, number> = {}
  if (scene.roofs.length === 0 && !land?.shelter) return houses
  const [width, height] = scene.size
  const roofed = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && sheltered(scene.roofs, land, x + 0.5, y + 0.5)
  let count = 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (houses[`${x},${y}`] !== undefined || !roofed(x, y)) continue
    const house = ++count
    houses[`${x},${y}`] = house
    const open: [number, number][] = [[x, y]]
    for (const [a, b] of open) for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]] as const) {
      if (houses[`${c},${d}`] !== undefined || !roofed(c, d)) continue
      houses[`${c},${d}`] = house
      open.push([c, d])
    }
  }
  return houses
}
const known = new WeakMap<Ground, Houses>()
export const setHouses = (ground: Ground, houses: Houses): void => { known.set(ground, houses) }
/** The number of the house at a place, or null outside. */
export const houseAt = (ground: Ground, { x, y }: { x: number; y: number }): number | null => known.get(ground)?.[`${Math.floor(x)},${Math.floor(y)}`] ?? null

const told = new WeakMap<BattleMap, BattleMap>()
/** The same map, with the houses on it. The same one each time: whatever is worked out about a map is kept with it. */
export function withHouses(ground: Ground, map: BattleMap): BattleMap {
  const houses = known.get(ground)
  if (!houses || Object.keys(houses).length === 0) return map
  let own = told.get(map)
  if (!own) {
    const floors = [...new Set([...map.walls, ...map.obstacles, ...Object.keys(map.heights ?? {})])].filter((key) => key.split(',').length === 3)
    const higher = floors.flatMap((key): [string, number][] => { const house = houses[key.split(',').slice(0, 2).join(',')]; return house === undefined ? [] : [[key, house]] })
    told.set(map, (own = { ...map, houses: { ...houses, ...Object.fromEntries(higher) } }))
  }
  return own
}
