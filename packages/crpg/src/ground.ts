// From a scene to the ground its figures walk on, and to the squares of a fight.
import type { BattleMap, Content, Point, World } from '@fukuro/rules'
import { buildGround, CELLS, cutSquares, type Area, type Gate, type Ground, type GroundPlan, type Light, type LightSource, type Link, type Location, type ObjectStates, type Shape, type Squares } from '@fukuro/world'
import { groundHeight } from './hills.ts'
import type { Scene, SceneObject } from './scene.ts'
import { housesIn, setHouses } from './houses.ts'
import { seatsIn, setSeats, type SeatSpec } from './seats.ts'

/** The room an asset takes up: how it blocks, and its half width and depth in squares. Round shapes use `x` as radius. */
export interface Footprint { blocks: 'none' | 'movement' | 'sight'; x: number; y: number; round?: boolean; /** Feet of normal light around it, if it is a lamp. */ light?: number; seats?: readonly SeatSpec[] }
export type FootprintOf = (asset: string) => Footprint
/** What a landscape means for walking and fighting. The shapes can be anything; coordinates count squares. */
export interface Land { blocks(x: number, y: number): 'none' | 'movement' | 'sight'; rough(x: number, y: number): boolean; /** How many feet higher than 0 one stands there. Without it everything lies at 0, whatever is drawn. */ rise?(x: number, y: number): number; /** Where one is under a roof. */ shelter?(x: number, y: number): boolean; /** Things to sit on, by name. */ seats?: Readonly<Record<string, readonly SeatSpec[]>> }
export type LandOf = (id: string) => Land | undefined

/** Feet from the floor to the top of a wall, and of something one can look over. */
const WALL = 10
const LOW = 3
/** A stair needs this much air above it, and the thickness of a floor. */
const AIR = 8

const between = (from: readonly [number, number], to: readonly [number, number], thickness: number, longer = 0): Area => {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  return { at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], size: [Math.hypot(dx, dy) + longer, thickness], turn: (Math.atan2(dy, dx) * 180) / Math.PI }
}
const CLOSED = ['closed', 'locked']
/** How bright it is under the sky, and with something overhead. */
export const ambientOf = (scene: Pick<Scene, 'light' | 'mood'>, content: Pick<Content, 'mood'>): { open: Light; roofed: Light } => (scene.light ? { open: scene.light, roofed: scene.light } : content.mood(scene.mood)?.light ?? { open: 'normal', roofed: 'normal' })

export function planOf(scene: Scene, footprintOf: FootprintOf, landOf: LandOf = () => undefined): GroundPlan {
  const [width, height] = scene.size
  const land = scene.land === undefined ? undefined : landOf(scene.land)
  const hilly = scene.hills?.length > 0
  const hills = groundHeight(scene)
  const heightAt = (x: number, y: number): number => hills(x, y) + (land?.rise?.(x, y) ?? 0)
  const shapes: Shape[] = land || hilly ? [] : [{ kind: 'floor', area: { at: [width / 2, height / 2], size: [width, height] }, height: 0 }]
  for (const floor of scene.floors) shapes.push({ kind: 'floor', area: { at: floor.at, size: floor.size, turn: floor.turn }, height: floor.height, thickness: floor.thickness })
  // First all the holes, then the stairs through them.
  const flights: Shape[] = []
  for (const { from, to, width: wide, bottom, top } of scene.stairs) {
    const area = between(from, to, wide)
    flights.push({ kind: 'slope', area, from: bottom, to: top })
    const share = Math.min(1, AIR / Math.max(0.01, top - bottom))
    const start: [number, number] = [to[0] - (to[0] - from[0]) * share, to[1] - (to[1] - from[1]) * share]
    shapes.push({ kind: 'hole', area: between(start, to, wide), height: top })
  }
  const gates: Gate[] = []
  const posed = new Set(scene.creatures.flatMap((c) => c['poses-as'] ?? []))
  for (const object of scene.objects) {
    const bottom = object.height ?? heightAt(...(object.kind === 'door' ? [(object.from[0] + object.to[0]) / 2, (object.from[1] + object.to[1]) / 2] as const : object.at))
    if (object.kind === 'door') gates.push({ object: object.key, shape: { kind: 'solid', area: between(object.from, object.to, object.thickness), bottom, top: bottom + WALL, blocks: 'sight' }, when: CLOSED, opens: ['closed'] })
    if (object.kind === 'chest') {
      const { x, y } = footprintOf(object.asset)
      const shape: Gate['shape'] = { kind: 'solid', area: { at: object.at, size: [2 * x, 2 * y], turn: object.turn }, bottom, top: bottom + LOW, blocks: 'movement' }
      // One that may turn out to be a creature is only in the way as long as it stands there.
      if (posed.has(object.key)) gates.push({ object: object.key, shape, when: ['open', 'closed', 'locked', 'broken'] })
      else shapes.push(shape)
    }
    if (object.kind === 'barrel' || object.kind === 'device') {
      const { blocks, x, y, round } = footprintOf(object.asset)
      if (blocks !== 'none') gates.push({ object: object.key, shape: { kind: 'solid', area: { at: object.at, size: [2 * x, 2 * y], turn: object.turn, ...(round ? { round } : {}) }, bottom, top: bottom + (blocks === 'sight' ? WALL : LOW), blocks }, when: ['ready'] })
    }
    if (object.kind === 'trapdoor') {
      const area: Area = { at: object.at, size: object.size, turn: object.turn }
      shapes.push({ kind: 'hole', area, height: bottom })
      gates.push({ object: object.key, shape: { kind: 'floor', area, height: bottom }, when: CLOSED })
    }
  }
  shapes.push(...flights)
  for (const wall of scene.walls) {
    const { blocks } = footprintOf(wall.asset)
    if (blocks === 'none') continue
    for (const { from, to, bottom, longer } of piecesOf(wall, heightAt)) shapes.push({ kind: 'solid', area: between(from, to, wall.thickness, longer), bottom, top: bottom + (blocks === 'sight' ? WALL : LOW), blocks })
  }
  for (const prop of scene.props) {
    const { blocks, x, y, round } = footprintOf(prop.asset)
    const bottom = prop.height ?? heightAt(...prop.at)
    if (blocks !== 'none') shapes.push({ kind: 'solid', area: { at: prop.at, size: [2 * x * prop.scale, 2 * y * prop.scale], turn: prop.turn, ...(round ? { round } : {}) }, bottom, top: bottom + (blocks === 'sight' ? WALL : LOW), blocks })
  }
  for (const key of scene.difficult) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    if (!hilly && !land?.rise) shapes.push({ kind: 'rough', area: { at: [x + 0.5, y + 0.5], size: [1, 1] }, height: 0 })
    // On a slope each cell lies at another height.
    else for (let i = 0.5; i < CELLS; i++) for (let j = 0.5; j < CELLS; j++) { const at: [number, number] = [x + i / CELLS, y + j / CELLS]; shapes.push({ kind: 'rough', area: { at, size: [1 / CELLS, 1 / CELLS] }, height: heightAt(...at) }) }
  }
  const links = scene.links.map(({ through, ...link }): Link => ({ kind: link.kind, from: link.from, to: link.to, ...(link.oneWay ? { oneWay: true } : {}), ...(through === undefined ? {} : { needs: { object: through, states: ['open'] } }) }))
  return { size: [width, height], shapes, ...(land || hilly ? { terrain: risen(land && sampled(land, width, height), hilly ? hills : null, width, height) } : {}), ...(gates.length > 0 ? { gates } : {}), ...(links.length > 0 ? { links } : {}) }
}
/** A wall without a height of its own follows the ground: in pieces of about a square, where that is uneven. */
function piecesOf({ from, to, height, thickness }: Scene['walls'][number], heightAt: (x: number, y: number) => number): { from: [number, number]; to: [number, number]; bottom: number; longer: number }[] {
  const count = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1])))
  const on = (share: number): [number, number] => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]
  const bottoms = Array.from({ length: count }, (_, i) => heightAt(...on((i + 0.5) / count)))
  if (height !== undefined || bottoms.every((it) => it === bottoms[0])) return [{ from, to, bottom: height ?? bottoms[0]!, longer: thickness }]
  return bottoms.map((bottom, i) => ({ from: on(i / count), to: on((i + 1) / count), bottom, longer: i === 0 || i === count - 1 ? thickness : 0.02 }))
}
/** What a landscape says is in the way, and what hills say about the height. */
function risen(land: NonNullable<GroundPlan['terrain']> | undefined, heightAt: ((x: number, y: number) => number) | null, width: number, height: number): NonNullable<GroundPlan['terrain']> {
  if (land && !heightAt) return land
  const [w, h] = [width * CELLS, height * CELLS]
  const heights = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) heights[y * w + x] = heightAt!((x + 0.5) / CELLS, (y + 0.5) / CELLS) + (land?.height[y * w + x] ?? 0)
  return { blocks: land?.blocks ?? new Uint8Array(w * h), rough: land?.rough ?? new Uint8Array(w * h), height: heights }
}
const samples = new WeakMap<Land, NonNullable<GroundPlan['terrain']> & { size: string }>()
/** A landscape, cell by cell. The hills it draws by itself are only for the eye: for the rules it lies at 0, unless it says `rise`. */
function sampled(land: Land, width: number, height: number): NonNullable<GroundPlan['terrain']> {
  const size = `${width} ${height}`
  const old = samples.get(land)
  if (old?.size === size) return old
  const [w, h] = [width * CELLS, height * CELLS]
  const terrain = { size, height: new Float32Array(w * h), blocks: new Uint8Array(w * h), rough: new Uint8Array(w * h) }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = [(x + 0.5) / CELLS, (y + 0.5) / CELLS] as const
    const what = land.blocks(...at)
    terrain.blocks[y * w + x] = what === 'sight' ? 2 : what === 'movement' ? 1 : 0
    terrain.rough[y * w + x] = land.rough(...at) ? 1 : 0
    terrain.height[y * w + x] = land.rise?.(...at) ?? 0
  }
  samples.set(land, terrain)
  return terrain
}

const grounds = new WeakMap<Scene, Ground>()
const lamps = new WeakMap<Ground, LightSource[]>()
/** The lamps of a scene, as the rules see them. */
export const lampsOf = (ground: Ground): readonly LightSource[] => lamps.get(ground) ?? []
/** The ground of a scene. It is built once for each scene; doors and people do not change it. */
export function groundOf(scene: Scene, footprintOf: FootprintOf, landOf?: LandOf): Ground {
  let ground = grounds.get(scene)
  if (!ground) {
    grounds.set(scene, (ground = buildGround(planOf(scene, footprintOf, landOf))))
    const built = ground
    setHouses(ground, housesIn(scene, landOf))
    setSeats(ground, seatsIn(scene, footprintOf, landOf))
    lamps.set(ground, scene.props.flatMap((prop) => {
      const { light = 0 } = footprintOf(prop.asset)
      return light > 0 ? [{ at: locationIn(built, prop), feet: light }] : []
    }))
  }
  return ground
}
/** The states of doors, hatches and levers at the beginning. */
export const statesOf = (scene: Scene): ObjectStates => Object.fromEntries(scene.objects.map((o: SceneObject) => [o.key, o.state]))
/** The squares of the whole scene, as it is at the beginning. */
export const battleMap = (scene: Scene, footprintOf: FootprintOf, landOf?: LandOf): BattleMap => cutSquares(groundOf(scene, footprintOf, landOf), { objects: statesOf(scene) }).map

/** The place a scene means: on the floor closest to the given height. */
export const locationIn = (ground: Ground, { at: [x, y], height = 0 }: { at: readonly [number, number]; height?: number | undefined }): Location => ground.locate(x, y, height) ?? { x, y, layer: 0 }
/** Where somebody stands whom the scene puts there. Whole numbers mean a square, so they stand in the middle of it. */
export const standIn = (ground: Ground, { at: [x, y], height }: { at: readonly [number, number]; height?: number | undefined }): Location => locationIn(ground, { at: [Number.isInteger(x) ? x + 0.5 : x, Number.isInteger(y) ? y + 0.5 : y], height })
export function squareAt(ground: Ground, squareOf: Squares['squareOf'], entry: { at: readonly [number, number]; height?: number | undefined }): Point {
  const corner = { x: Math.floor(entry.at[0]), y: Math.floor(entry.at[1]) }
  // By the middle of its square: creatures are put on squares.
  const at = locationIn(ground, { at: [corner.x + 0.5, corner.y + 0.5], height: entry.height })
  const square = squareOf(at)
  return square && square.x === corner.x && square.y === corner.y ? square : { ...corner, layer: at.layer }
}
/** Hidden things lie on the floor the author means. */
export function layerSecrets(w: World, scene: Scene, ground: Ground, squareOf: Squares['squareOf']): void {
  for (const secret of scene.secrets) if (secret.height !== undefined && w.state.secrets[secret.key]) w.state.secrets[secret.key]!.at = squareAt(ground, squareOf, secret)
}
