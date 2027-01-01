import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three/webgpu'
import { stone, type StoneLook } from './stone.ts'

/** A mesh cut into pieces of `size` squares, so that three.js can leave out those that are not in the picture, and draws the near ones
 *  first. All pieces share the corners of the mesh; only the lists of triangles are new. `sway`: how far a shader moves things. */
export function tiled(geometry: BufferGeometry, size: number, sway = 0): BufferGeometry[] {
  const p = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const count = index ? index.count : p.count
  const corner = (i: number): number => (index ? index.getX(i) : i)
  const pieces = new Map<string, number[]>()
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)]
    const key = `${Math.floor((p.getX(a) + p.getX(b) + p.getX(c)) / 3 / size)},${Math.floor((p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3 / size)}`
    let list = pieces.get(key)
    if (!list) pieces.set(key, (list = []))
    list.push(a, b, c)
  }
  const at = new Vector3()
  return [...pieces.values()].map((list) => {
    const piece = new BufferGeometry()
    for (const [name, attribute] of Object.entries(geometry.attributes)) piece.setAttribute(name, attribute)
    piece.setIndex(new BufferAttribute(new Uint32Array(list), 1))
    const box = new Box3()
    for (const i of list) box.expandByPoint(at.fromBufferAttribute(p, i))
    piece.boundingBox = box.expandByScalar(sway)
    piece.boundingSphere = box.getBoundingSphere(new Sphere())
    return piece
  })
}
/** One stone as a mesh of its own, with `color`, `shine` and `moss` at its corners. `stone()` gives the same as plain numbers. */
export function stoneGeometry(look: StoneLook): BufferGeometry {
  const it = stone(look)
  const put = (values: Float32Array, size: number) => new BufferAttribute(values, size)
  return new BufferGeometry().setAttribute('position', put(it.position, 3)).setAttribute('normal', put(it.normal, 3)).setAttribute('uv', put(it.uv, 2)).setAttribute('color', put(it.color, 3)).setAttribute('shine', put(it.shine, 1)).setAttribute('moss', put(it.moss, 1)).setIndex(it.index)
}
