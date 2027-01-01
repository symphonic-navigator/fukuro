// Where the camera stands so that somebody fills a square picture and nothing of them is cut off.
import { type Object3D, type PerspectiveCamera, type SkinnedMesh, Vector3 } from 'three/webgpu'

/** More points say nothing new about the outline. */
const ENOUGH = 6000
/** Of a point of the skin, so much has to follow the head. */
const HEAD_LIKE = 0.5
/** Every point of somebody, in the pose they have now. `head`: only what moves with the bone "Head", large or small, and with those that hang on it, such as jaw and ears. Empty if nobody has one. */
export function pointsOf(figure: Object3D, head = false): Vector3[] {
  const found: Vector3[] = []
  // Not `updateWorldMatrix`: only this one tells a skin where it is.
  figure.updateMatrixWorld(true)
  figure.traverse((child) => {
    const mesh = child as SkinnedMesh
    const places = mesh.isMesh && mesh.visible ? mesh.geometry.getAttribute('position') : undefined
    if (!places) return
    const top = mesh.skeleton?.bones.find((it) => it.name.toLowerCase() === 'head')
    if (head && !top) return
    const theirs = new Set<Object3D>()
    top?.traverse((it) => { theirs.add(it) })
    const [bones, shares] = [mesh.geometry.getAttribute('skinIndex'), mesh.geometry.getAttribute('skinWeight')]
    const step = Math.max(1, Math.floor(places.count / ENOUGH))
    for (let i = 0; i < places.count; i += step) {
      if (head) {
        let share = 0
        for (let n = 0; n < 4; n++) if (theirs.has(mesh.skeleton.bones[bones!.getComponent(i, n)]!)) share += shares!.getComponent(i, n)
        if (share < HEAD_LIKE) continue
      }
      found.push(mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld))
    }
  })
  return found
}
/** Turns the camera to the points, seen from the direction `from`. They fill the share `fill` of the picture, and lie in its middle. */
export function aimAtAll(camera: PerspectiveCamera, points: readonly Vector3[], from: Vector3, fill: number): void {
  const back = from.clone().normalize()
  const right = new Vector3(0, 1, 0).cross(back).normalize()
  const up = back.clone().cross(right)
  const tan = Math.tan((camera.fov * Math.PI) / 360) * fill
  // What is nearer to the camera needs more room. So for each side: how far away the camera has to be for it, seen from where it looks.
  const span = (way: Vector3): [number, number] => {
    let [most, least] = [-Infinity, -Infinity]
    for (const point of points) {
      const [side, near] = [point.dot(way), point.dot(back) * tan]
      most = Math.max(most, side + near)
      least = Math.max(least, near - side)
    }
    return [(most - least) / 2, (most + least) / 2 / tan]
  }
  const [across, along] = [span(right), span(up)]
  const far = Math.max(across[1], along[1])
  // The side that has room to spare is put into the middle too.
  const middle = (way: Vector3, start: number): number => {
    let now = start
    for (let round = 0; round < 6; round++) {
      let [left, right] = [Infinity, -Infinity]
      for (const point of points) {
        const at = (point.dot(way) - now) / (far - point.dot(back))
        left = Math.min(left, at)
        right = Math.max(right, at)
      }
      now += ((left + right) / 2) * far
    }
    return now
  }
  const [x, y] = [middle(right, across[0]), middle(up, along[0])]
  camera.position.copy(right.multiplyScalar(x)).addScaledVector(up, y).addScaledVector(back, far)
  const depths = points.map((point) => far - point.dot(back))
  camera.near = Math.max(0.01, Math.min(...depths) * 0.9)
  camera.far = Math.max(...depths) * 1.1
  camera.lookAt(camera.position.clone().sub(back))
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
}
