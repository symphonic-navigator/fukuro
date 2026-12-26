// Shader pieces that assets and stage share.
import { bool, float, positionLocal, screenCoordinate, interleavedGradientNoise, uniform } from 'three/tsl'
import { Vector3, type MeshStandardNodeMaterial, type Object3D } from 'three/webgpu'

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
const [dark, up] = [new Vector3(0, 0, 0), new Vector3(0, 1, 0)]
/** Light of the landscape where a figure stands, for its material. The stage sets userData.glow and userData.glowFrom. */
export const landGlow = uniform(new Vector3()).onObjectUpdate(({ object }) => (object?.userData['glow'] as Vector3 | undefined) ?? dark)
export const landGlowFrom = uniform(new Vector3()).onObjectUpdate(({ object }) => (object?.userData['glowFrom'] as Vector3 | undefined) ?? up)
/** Something in an object that turns when the object is opened or pulled: by this many degrees, around this axis. The stage does the turning. */
export function swinging<T extends Object3D>(object: T, axis: 'x' | 'y' | 'z', degrees: number, shut = 0): T {
  object.userData['swing'] = { axis, shut: (shut * Math.PI) / 180, open: (degrees * Math.PI) / 180 }
  return object
}
export function setOnAll(object: Object3D, key: 'cut' | 'solid', value: number): void {
  object.traverse((child) => { child.userData[key] = value })
}
