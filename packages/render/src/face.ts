// How a face is looked at: on a photo, and while somebody speaks. Both do it the same way, so that one can take the place of the other.
import { Color, type DirectionalLight, type HemisphereLight, Matrix4, type Object3D, type PerspectiveCamera, Quaternion, type Scene, type SkinnedMesh, Vector3 } from 'three/webgpu'

/** How a face is taken. Angles are in degrees. */
export interface FaceShot {
  /** 0 looks straight at you, more than 0 to the right of the picture. */
  turn: number
  /** How high the camera is: more than 0 looks down at the face, less than 0 up. */
  tilt: number
  zoom: number
  /** Where the lamp stands. `around` goes around the face like the hand of a clock, with 0 above. `behind` goes from 0, beside the camera, over 90, beside the face, to 180, behind it. */
  light: { around: number; behind: number; color: string }
  /** Pixels. The picture is 5 by 7. */
  high: number
}
/** From chin to crown, as a share of the picture, and where the middle of that lies. */
const HEAD_HIGH = 0.42
const HEAD_AT = 0.37
/** Shoulders go along with a part of a turn. The rest is up to neck and head. */
const BODY_TURNS = 0.45
/** `high`: from the bone to the crown, in the measure of the bone. `rest`: how the bone is turned while the face looks straight ahead. */
export interface Head { bone: Object3D; high: number; rest: Quaternion }
/** Null if there is no bone of that name, or nobody whom it moves. */
export function headOf(figure: Object3D): Head | null {
  let found: Head | null = null
  let best = -1
  figure.traverse((child) => {
    const { skeleton, geometry, name } = child as SkinnedMesh
    const at = skeleton?.bones.findIndex((it) => it.name === 'Head') ?? -1
    // Whoever is made of several meshes has one that is the head, or else the body. Hair would make the head too high.
    const rank = ['body', 'head'].indexOf(name)
    if (at < 0 || (found && rank <= best)) return
    best = rank
    geometry.computeBoundingBox()
    const { bindMatrix } = child as SkinnedMesh
    const top = geometry.boundingBox!.max.clone().setX(0).applyMatrix4(bindMatrix)
    const inverse = skeleton.boneInverses[at]!
    const [root, rest, large] = [new Vector3(), new Quaternion(), new Vector3()]
    new Matrix4().copy(inverse).invert().decompose(root, rest, large)
    found = { bone: skeleton.bones[at]!, high: (top.y - root.y) / large.y, rest }
  })
  return found
}
/** Turns a bone to the side, as seen from the ground, whatever its own axes are. */
function turnBy(bone: Object3D, angle: number): void {
  const above = bone.parent!.getWorldQuaternion(new Quaternion())
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle)
  bone.quaternion.premultiply(above.clone().invert().multiply(turn).multiply(above))
  bone.updateWorldMatrix(true, true)
}
/** Where a head is. `size`: from the bone to the crown, in meters. */
export interface HeadAt { middle: Vector3; size: number }
/** Whatever the pose does with the head: at `turn` 0 the eyes look into the camera, and they are level. `nod`: a little down, in degrees like `turn`. Call it after each pose. */
export function holdHead(stand: Object3D, head: Head, turn: number, nod: number): HeadAt {
  const all = (turn * Math.PI) / 180
  stand.rotation.y = all * BODY_TURNS
  stand.updateMatrixWorld(true)
  const neck = head.bone.parent!
  if (/neck/i.test(neck.name)) turnBy(neck, all * (1 - BODY_TURNS) * 0.4)
  const wanted = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), all).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (nod * Math.PI) / 180)).multiply(head.rest)
  head.bone.quaternion.copy(neck.getWorldQuaternion(new Quaternion()).invert().multiply(wanted))
  head.bone.updateWorldMatrix(true, true)
  const size = head.high * head.bone.getWorldScale(new Vector3()).y
  return { size, middle: head.bone.getWorldPosition(new Vector3()).add(new Vector3(0, size / 2, 0)) }
}
/** Which part of the picture, 5 by 7, is wanted: a square, its left and top as shares of the picture, its side as a share of the width. `aspect`: how wide the place for it is for its height. It is always filled from top to bottom. */
export interface FaceCut { frame: { x: number; y: number; side: number } | null; aspect: number }
/** Gives back how high the picture is there, in meters. */
export function aimAtFace(camera: PerspectiveCamera, { middle, size }: HeadAt, { tilt, zoom }: Pick<FaceShot, 'tilt' | 'zoom'>, cut?: FaceCut): number {
  const tall = size / HEAD_HIGH / zoom
  const far = tall / 2 / Math.tan((camera.fov * Math.PI) / 360)
  const up = (tilt * Math.PI) / 180
  camera.position.set(middle.x, middle.y + Math.sin(up) * far, middle.z + Math.cos(up) * far)
  camera.lookAt(middle)
  const { x, y, wide, high } = cut ? windowOf(cut) : { x: 0, y: 0, wide: 5, high: 7 }
  // The picture is cut out lower than the camera looks, so that shoulders are on it.
  camera.aspect = 5 / 7
  camera.setViewOffset(5, 7, x, 7 * (0.5 - HEAD_AT) + y, wide, high)
  return (tall * high) / 7
}
/** The part of the picture, in its own measure of 5 by 7. */
export function windowOf({ frame, aspect }: FaceCut): { x: number; y: number; wide: number; high: number } {
  const [middle, y, high] = frame ? [(frame.x + frame.side / 2) * 5, frame.y * 7, frame.side * 5] : [2.5, 0, 7]
  return { x: middle - (high * aspect) / 2, y, wide: high * aspect, high }
}
/** Puts the lamp where somebody wants it. The other lights are weaker then than for things, or it would hardly matter where it stands. Null: as for things. */
export function shine(scene: Scene, { key, rim, sky }: { key: DirectionalLight; rim: DirectionalLight; sky: HemisphereLight }, light: FaceShot['light'] | null, { middle, size }: HeadAt = { middle: new Vector3(), size: 1 }): void {
  key.castShadow = light !== null
  key.color.set(light?.color ?? '#ffe2b8')
  key.position.set(2.5, 3.5, 4)
  key.target.position.set(0, 0, 0)
  key.intensity = 3.4
  rim.intensity = light ? 1.5 : 3.2
  sky.intensity = light ? 0.45 : 1.1
  scene.environmentIntensity = light ? 0.32 : 0.7
  if (!light) return
  const [around, behind] = [(light.around * Math.PI) / 180, (light.behind * Math.PI) / 180]
  key.position.set(Math.sin(behind) * Math.sin(around), Math.sin(behind) * Math.cos(around), Math.cos(behind)).multiplyScalar(size * 6).add(middle)
  key.target.position.copy(middle)
  key.target.updateMatrixWorld()
  // A dark color would only make the picture darker.
  const { r, g, b } = new Color(light.color)
  key.intensity = 4.2 / Math.max(0.35, Math.sqrt(0.3 * r + 0.59 * g + 0.11 * b))
  const { shadow } = key
  shadow.mapSize.set(1024, 1024)
  Object.assign(shadow.camera, { left: -size * 2, right: size * 2, top: size * 2, bottom: -size * 2, near: size, far: size * 11 })
  shadow.camera.updateProjectionMatrix()
  shadow.bias = -0.0008
  shadow.normalBias = size * 0.015
  shadow.radius = 4
}
