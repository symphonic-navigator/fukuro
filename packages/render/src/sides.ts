// From which side somebody can be looked at with nothing in between.
import { Raycaster, Vector3, type Material, type Mesh, type Object3D } from 'three/webgpu'

/** Knees, chest and head, and a little to the left and right. */
const POINTS = [[0.3, 0], [0.6, -0.25], [0.6, 0.25], [0.95, 0]] as const
export interface Look {
  /** Where they stand, and how tall they are. */
  at: Vector3
  tall: number
  /** How far the camera is from them along the ground, and how high above their feet. */
  reach: number
  eye: number
}
/** The first of these angles from which nothing hides them, or the one from which the least does. An angle is that of the camera around them. */
export function openSide(things: Object3D[], { at, tall, reach, eye }: Look, angles: readonly number[]): number {
  const ray = new Raycaster()
  // Glows, smoke and water hide nobody.
  const solid: Object3D[] = []
  for (const thing of things) {
    thing.traverseVisible((it) => {
      const { isMesh, material } = it as Mesh
      if (isMesh && [material].flat().some((m: Material) => m.depthWrite)) solid.push(it)
    })
  }
  const way = new Vector3()
  let [best, least] = [angles[0]!, Infinity]
  for (const angle of angles) {
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
    const from = new Vector3(at.x + sin * reach, at.y + eye, at.z + cos * reach)
    let hidden = 0
    for (const [up, aside] of POINTS) {
      way.set(at.x + cos * aside, at.y + up * tall, at.z - sin * aside).sub(from)
      ray.near = 0
      // What they stand at, or lean on, is no reason to go elsewhere.
      ray.far = way.length() - 0.15
      ray.set(from, way.normalize())
      if (ray.intersectObjects(solid, false).length > 0 && ++hidden >= least) break
    }
    if (hidden < least) [best, least] = [angle, hidden]
    if (least === 0) break
  }
  return best
}
