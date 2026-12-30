// Many small parts make many draw calls. These two put them together: furniture by material, figures into one skinned mesh.
import {
  Bone, BufferAttribute, Color, Float32BufferAttribute, Group, Matrix4, Mesh, Skeleton, SkinnedMesh, Uint16BufferAttribute, type BufferGeometry, type Material, type Object3D,
} from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { figurePaint, type Paint } from './materials.ts'

const plain = (mesh: Mesh, to: Matrix4): BufferGeometry => {
  const geometry = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(to)
  for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal'].includes(name)) geometry.deleteAttribute(name)
  return geometry
}
const meshesIn = (object: Object3D): Mesh[] => {
  const found: Mesh[] = []
  object.traverse((child) => { if (child instanceof Mesh) found.push(child) })
  return found
}
/** Puts everything of one material into one mesh. What turns when the thing is opened stays a part of its own, on its own hinge. */
export function mergeByMaterial(object: Object3D): Object3D {
  object.updateMatrixWorld(true)
  // The place of the thing itself goes into its meshes.
  return fuse(object, new Matrix4())
}
/** Into a group whose own place is `space`. */
function fuse(object: Object3D, space: Matrix4): Object3D {
  const result = new Group()
  const back = space.clone().invert()
  const groups = new Map<Material, BufferGeometry[]>()
  const visit = (it: Object3D): void => {
    if (it !== object && it.userData['swing']) {
      const part = fuse(it, it.matrixWorld)
      back.clone().multiply(it.matrixWorld).decompose(part.position, part.quaternion, part.scale)
      part.userData['swing'] = it.userData['swing']
      result.add(part)
      return
    }
    if (it instanceof Mesh) {
      const material = it.material as Material
      groups.set(material, [...(groups.get(material) ?? []), plain(it, back.clone().multiply(it.matrixWorld))])
      it.geometry.dispose()
    }
    it.children.forEach(visit)
  }
  visit(object)
  for (const [material, geometries] of groups) result.add(new Mesh(mergeGeometries(geometries)!, material))
  return result
}

/** Replaces all parts of a jointed figure by one skinned mesh. Each part hangs on its joint alone. */
export function assemble(object: Object3D, ghost: boolean): void {
  object.updateMatrixWorld(true)
  const joints: Object3D[] = []
  const geometries: BufferGeometry[] = []
  for (const mesh of meshesIn(object)) {
    let joint = mesh.parent!
    while (!joint.userData['joint']) joint = joint.parent!
    if (!joints.includes(joint)) joints.push(joint)
    const paint = (mesh.material as Material).userData['paint'] as Paint
    const geometry = plain(mesh, joint.matrixWorld.clone().invert().multiply(mesh.matrixWorld))
    const count = geometry.getAttribute('position').count
    const color = new Color(paint.color)
    const fill = (...values: number[]) => new Float32BufferAttribute(Float32Array.from({ length: count * values.length }, (_, i) => values[i % values.length]!), values.length)
    geometry.setAttribute('tint', fill(color.r, color.g, color.b))
    geometry.setAttribute('surface', fill(paint.rough, paint.metal, paint.glow, paint.noise))
    geometry.setAttribute('grain', fill(paint.scale))
    const index = joints.indexOf(joint)
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(Uint16Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? index : 0)), 4) as BufferAttribute)
    geometry.setAttribute('skinWeight', fill(1, 0, 0, 0))
    geometries.push(geometry)
    mesh.geometry.dispose()
    mesh.removeFromParent()
  }
  const figure = new SkinnedMesh(mergeGeometries(geometries)!, figurePaint(ghost))
  // The vertices are already in the space of their joints, so there is nothing to undo.
  figure.bind(new Skeleton(joints as Bone[], joints.map(() => new Matrix4())), new Matrix4())
  figure.frustumCulled = false
  object.add(figure)
}
