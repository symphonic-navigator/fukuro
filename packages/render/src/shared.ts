// Shader pieces that assets and stage share.
import { abs, bool, dot, float, interleavedGradientNoise, max, mix, normalView, normalWorld, normalize, positionLocal, positionView, screenCoordinate, uniform, vec3 } from 'three/tsl'
import { Color, Matrix4, SkinnedMesh, Sphere, Vector3, type MeshStandardNodeMaterial, type Node, type Object3D } from 'three/webgpu'

/** Walls between camera and creatures are cut at this height. The stage sets userData.cut on each wall. */
const cut = uniform(99).onObjectUpdate(({ object }) => (object?.userData['cut'] as number | undefined) ?? 99)
/** Tall props in the way dissolve: 1 is solid. The stage sets userData.solid. */
const solid = uniform(1).onObjectUpdate(({ object }) => (object?.userData['solid'] as number | undefined) ?? 1)

const white = new Color(1, 1, 1)
/** A color over the one of the material. The stage sets userData.tint. */
export const tinted = uniform(new Color(1, 1, 1)).onObjectUpdate(({ object }) => (object?.userData['tint'] as Color | undefined) ?? white) as unknown as Node<'vec3'>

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
/** The size of a figure for the camera and for every lamp, so that they leave out whoever they do not see. three.js would measure the
 *  bones once and never again. A sphere with room for a stretched arm and a long weapon does for all poses. */
export function boundFigure(object: Object3D, height: number, room = 0): void {
  object.updateMatrixWorld(true)
  const inverse = new Matrix4()
  object.traverse((child) => {
    if (!(child instanceof SkinnedMesh)) return
    child.boundingSphere = new Sphere(new Vector3(0, height * 0.5, 0), Math.max(height * 0.9 + 0.7, room)).applyMatrix4(inverse.copy(child.matrixWorld).invert())
    child.frustumCulled = true
  })
}
/** What every figure has besides the lamps: a bright edge, and the light of the landscape. For the `emissiveNode` of its material. */
export function figureGlow(color: Node<'vec3'>): Node<'vec3'> {
  const rim = float(1).sub(abs(dot(normalView, normalize(positionView)))).pow(3)
  // A cave has no sky for metal to mirror, so a little of its own color stands in for it.
  return color.mul(0.07).add(mix(color, vec3(0.5), 0.15).mul(rim).mul(0.3))
    .add(color.mul(landGlow).mul(max(dot(normalWorld, landGlowFrom), 0).mul(0.8).add(0.2)))
}
