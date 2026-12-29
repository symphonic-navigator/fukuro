// Whatever the landscape puts between the camera and those the player looks after makes way: a hole around the line of sight, as large on
// the screen as the figure. A landscape needs to do nothing for it. Shadows stay whole, and so does the ground.
import { bool, float, interleavedGradientNoise, positionWorld, screenCoordinate, uniform, vec3 } from 'three/tsl'
import { Mesh, Vector3, Vector4, type Material, type Node, type NodeMaterial, type Object3D } from 'three/webgpu'

/** So many can be looked after at once. Each costs every pixel of the landscape a little. */
export const SEEN = 6
/** The part of the way to the eye beside a figure that stays, and how far above their feet it begins, in squares. Lower things hide nobody. */
const [BESIDE, ABOVE] = [0.6, 0.55]
/** What hangs right before the camera goes altogether: a beam, a branch. */
const BEFORE = 1.8
const eye = uniform(new Vector3())
/** The middle of a figure and how large the hole is; and the height of their feet, and how far it has opened. */
const holes = Array.from({ length: SEEN }, () => ({ at: uniform(new Vector4()), more: uniform(new Vector4(0, 0, 0, 0)) }))

export interface Looked { id: string; x: number; y: number; z: number; /** How tall. */ height: number }
/** Whether a point of the landscape stands in the way of somebody. The shader below says the same. */
export function standsBefore(point: Vector3, from: Vector3, who: Omit<Looked, 'id'>): boolean {
  const middle = new Vector3(who.x, who.y + who.height / 2, who.z)
  const [way, to] = [middle.sub(from), point.clone().sub(from)]
  const long = way.length()
  const share = to.dot(way) / (long * long)
  if (point.y <= who.y + ABOVE || share <= 0 || share >= 1 - BESIDE / long) return false
  return to.length() < BEFORE || to.distanceTo(way.multiplyScalar(share)) < holeOf(who.height) * share
}
const holeOf = (height: number) => Math.max(0.95, height * 0.85)

const wrapped = new WeakSet<Material>()
type Bool = Node<'bool'>
/** Teaches everything in a landscape to make way. Leave something out with `userData.stays`. */
export function clearing(object: Object3D): void {
  object.traverse((it) => {
    if (!(it instanceof Mesh) || it.userData['stays'] === true) return
    for (const material of (Array.isArray(it.material) ? it.material : [it.material]) as NodeMaterial[]) {
      if (wrapped.has(material) || material.transparent || material.isNodeMaterial !== true) continue
      wrapped.add(material)
      const old = material.maskNode as Bool | null
      material.maskShadowNode ??= old ?? bool(true)
      material.maskNode = old ? old.and(clear) : clear
      material.needsUpdate = true
    }
  })
}
const clear = (() => {
  const here = positionWorld as unknown as Node<'vec3'>
  const to = here.sub(eye as unknown as Node<'vec3'>)
  const noise = interleavedGradientNoise(screenCoordinate.xy)
  let hides = float(0) as unknown as Node<'float'>
  for (const { at, more } of holes) {
    const way = vec3(at.xyz).sub(eye as unknown as Node<'vec3'>)
    const long = way.length()
    const share = to.dot(way).div(long.mul(long))
    const off = to.sub(way.mul(share)).length().div(at.w.mul(share).max(0.001))
    const near = to.length().lessThan(BEFORE)
    // The edge is ragged, so that nobody sees a circle.
    const inside = near.select(float(1), off.smoothstep(1, 0.72))
    const between = share.greaterThan(0).and(share.lessThan(float(1).sub(float(BESIDE).div(long)))).and(here.y.greaterThan(more.x.add(ABOVE)))
    hides = hides.max(between.select(inside.mul(more.y), float(0))) as unknown as Node<'float'>
  }
  return noise.greaterThanEqual(hides) as unknown as Bool
})()

/** Who has a hole right now. It opens and closes softly, and stays with the same one. */
export class Clearing {
  #now: ({ id: string; open: number } | null)[] = Array.from({ length: SEEN }, () => null)
  /** The most important ones first. */
  update(from: Vector3, all: readonly Looked[], dt: number): void {
    eye.value.copy(from)
    const wanted = new Map(all.slice(0, SEEN).map((it) => [it.id, it]))
    const missing = [...wanted.keys()].filter((id) => !this.#now.some((it) => it?.id === id))
    const step = dt * 5
    this.#now.forEach((it, i) => {
      const { at, more } = holes[i]!
      const who = it && wanted.get(it.id)
      if (it) {
        it.open = Math.min(1, Math.max(0, it.open + (who ? step : -step)))
        if (!who && it.open === 0) this.#now[i] = null
      }
      if (!this.#now[i] && missing.length > 0) this.#now[i] = { id: missing.shift()!, open: 0 }
      const one = this.#now[i]
      const body = one ? wanted.get(one.id) : undefined
      if (body) { at.value.set(body.x, body.y + body.height / 2, body.z, holeOf(body.height)); more.value.x = body.y }
      more.value.y = one?.open ?? 0
    })
  }
  /** For a picture that nobody looks at from the table, such as the map. */
  shut(): void {
    this.#now.fill(null)
    for (const { more } of holes) more.value.y = 0
  }
}
