// Corners that a shader moves, such as those of grass in the wind.
import type { Material, Node, Object3D } from 'three/webgpu'
import { deltaTime, output, time, vec4 } from 'three/tsl'

/** Where the corners of a material were one picture ago, in the space of the thing. */
export const BEFORE = 'before'
const SWAYS = -64
type Moved = Material & { positionNode?: Node<'vec3'> | null; outputNode?: Node | null }
/** Moves the corners of a material, such as grass in the wind. `at` gets the seconds and says where a corner is then. Begin with `positionGeometry`: `positionLocal` has moved already.
 *  The stage knows two things from it. Soft corners leave it alone: they would change with every blade that moves, and the whole meadow would flicker.
 *  And with steady edges it knows where everything was before; what moves without a word about it gets blurred. */
export function swayed<M extends Material>(material: M, at: (seconds: Node<'float'>) => Node<'vec3'>): M {
  const it = material as Moved
  it.positionNode = at(time as unknown as Node<'float'>)
  it.userData[BEFORE] = at((time as unknown as Node<'float'>).sub(deltaTime) as Node<'float'>)
  // Nobody sees how much of an opaque thing covers what is behind it. So this says: no soft corners here.
  // Far below zero, because a glow or smoke in front of it adds its own share, up to 1 each.
  it.outputNode = vec4(output.rgb, SWAYS)
  return material
}
/** Whether something in here sways. */
export function sways(object: Object3D): boolean {
  let found = false
  object.traverse((child) => {
    const { material } = child as unknown as { material?: Material | Material[] }
    if (material && [material].flat().some((it) => it.userData[BEFORE] !== undefined)) found = true
  })
  return found
}
/** The same material for a single picture on clear ground. `swayed` marks it in how much it covers, and there nothing would be seen of it. */
export function atRest<M extends Material>(material: M): M {
  if (material.userData[BEFORE] === undefined) return material
  const { [BEFORE]: before, ...kept } = material.userData
  // Nodes are no plain data, and copying a material goes through JSON.
  material.userData = {}
  const still = material.clone() as M & Moved
  material.userData = { ...kept, [BEFORE]: before }
  still.outputNode = null
  return still
}
