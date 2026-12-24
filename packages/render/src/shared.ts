// Shader pieces that assets and stage share.
import { bool, float, positionLocal, screenCoordinate, interleavedGradientNoise, uniform } from 'three/tsl'
import type { MeshStandardNodeMaterial, Object3D } from 'three/webgpu'

/** Walls between camera and creatures are cut at this height. The stage sets userData.cut on each wall. */
const cut = uniform(99).onObjectUpdate(({ object }) => (object?.userData['cut'] as number | undefined) ?? 99)
/** Tall props in the way dissolve: 1 is solid. The stage sets userData.solid. */
const solid = uniform(1).onObjectUpdate(({ object }) => (object?.userData['solid'] as number | undefined) ?? 1)

/** Makes a wall material cuttable. The shadow stays whole. */
export function cuttable(material: MeshStandardNodeMaterial): MeshStandardNodeMaterial {
  material.maskNode = positionLocal.y.lessThan(cut)
  material.maskShadowNode = bool(true)
  return material
}
/** Makes a prop material able to dissolve. */
export function dissolving(material: MeshStandardNodeMaterial): MeshStandardNodeMaterial {
  material.maskNode = interleavedGradientNoise(screenCoordinate.xy).lessThan(solid.add(float(0.001)))
  material.maskShadowNode = bool(true)
  return material
}
export function setOnAll(object: Object3D, key: 'cut' | 'solid', value: number): void {
  object.traverse((child) => { child.userData[key] = value })
}
