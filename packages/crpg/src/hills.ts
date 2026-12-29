// Hills in a scene: how high its open ground lies, and everything that stands on it without a height of its own.
import { hillsAt } from '@fukuro/world'
import type { Scene } from './scene.ts'

/** The ground of several regions, for whoever draws it. As a text, `joined` and then this as JSON, it is a `land`. */
export interface JoinedGround { floor: string; size: [number, number]; regions: { at: [number, number]; size: [number, number]; floor: string; land?: string }[]; hills?: Scene['hills'] }
const JOINED = 'joined '
export const groundText = (ground: JoinedGround): string => `${JOINED}${JSON.stringify(ground)}`

type HeightAt = (x: number, y: number) => number
const known = new WeakMap<Scene, HeightAt>()
const FLAT: HeightAt = () => 0
/** Feet from the lowest ground to the open ground at a place. Landscapes bring their own ground: hills do not reach into them. */
export function groundHeight(scene: Scene): HeightAt {
  if (!scene.hills || scene.hills.length === 0) return FLAT
  let at = known.get(scene)
  if (!at) {
    const { hills, land } = scene
    const own = land?.startsWith(JOINED) ? (JSON.parse(land.slice(JOINED.length)) as JoinedGround).regions.filter((it) => it.land !== undefined) : []
    at = land !== undefined && !land.startsWith(JOINED) ? FLAT : (x, y) => (own.some((it) => x >= it.at[0] && y >= it.at[1] && x < it.at[0] + it.size[0] && y < it.at[1] + it.size[1]) ? 0 : hillsAt(hills, x, y))
    known.set(scene, at)
  }
  return at
}
/** The `land` to draw: hills belong to the ground. */
export function landOfScene({ land, hills, floor, size }: Scene): string | undefined {
  if (!hills || hills.length === 0 || (land !== undefined && !land.startsWith(JOINED))) return land
  const ground: JoinedGround = land === undefined ? { floor, size, regions: [] } : JSON.parse(land.slice(JOINED.length))
  return groundText({ ...ground, hills })
}

const middle = (n: number) => (Number.isInteger(n) ? n + 0.5 : n)
const raised = new WeakMap<Scene, Scene>()
/** The same scene, but whatever has no height of its own knows how high the hill below it is. Walls stay as they are: they follow the ground. */
export function lifted(scene: Scene): Scene {
  if (!scene.hills || scene.hills.length === 0) return scene
  const old = raised.get(scene)
  if (old) return old
  const height = groundHeight(scene)
  const up = <T extends { height?: number | undefined }>(it: T, [x, y]: readonly [number, number]): T => {
    const feet = it.height === undefined ? Math.round(height(x, y) * 100) / 100 : 0
    return feet === 0 ? it : { ...it, height: feet }
  }
  const at = <T extends { at: [number, number]; height?: number | undefined }>(it: T): T => up(it, it.at)
  /** These name a square and stand in the middle of it. */
  const square = <T extends { at: [number, number]; height?: number | undefined }>(it: T): T => up(it, [middle(it.at[0]), middle(it.at[1])])
  const made: Scene = {
    ...scene,
    creatures: scene.creatures.map(square), secrets: scene.secrets.map(square), traps: scene.traps.map((it) => (it.at ? up(it, it.at) : it)), spots: scene.spots.map(square), props: scene.props.map(at), camps: scene.camps.map(at), landmarks: scene.landmarks.map(at), passages: scene.passages.map(at), places: scene.places.map(at),
    objects: scene.objects.map((it) => (it.kind === 'door' ? up(it, [(it.from[0] + it.to[0]) / 2, (it.from[1] + it.to[1]) / 2]) : at(it))),
    patrols: scene.patrols.map((it) => ({ ...it, points: it.points.map(square) })),
  }
  raised.set(scene, made)
  raised.set(made, made)
  return made
}
