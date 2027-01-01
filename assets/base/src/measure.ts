// How large the model in a .glb is, from its head alone: nothing is decoded, so it works without a browser.
import { Box3, Matrix4, Quaternion, Vector3 } from 'three/webgpu'

interface Node { mesh?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }
interface Head { scene?: number; scenes?: { nodes: number[] }[]; nodes?: Node[]; meshes?: { primitives: { attributes: Record<string, number>; indices?: number }[] }[]; accessors?: { min?: number[]; max?: number[]; count: number; componentType: number; normalized?: boolean }[] }
/** Whole numbers that stand for 0 to 1, or -1 to 1. */
const PARTS: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }
export interface Measured { /** Of the model as it stands in the file. */ min: [number, number, number]; max: [number, number, number]; triangles: number }
export function measureGlb(bytes: Uint8Array): Measured {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) throw new Error('This is no .glb file.')
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true)))) as Head
  const box = new Box3()
  let triangles = 0
  const walk = (index: number, above: Matrix4): void => {
    const node = head.nodes![index]!
    const own = node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(new Vector3(...(node.translation ?? [0, 0, 0])), new Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new Vector3(...(node.scale ?? [1, 1, 1])))
    const place = above.clone().multiply(own)
    for (const { attributes, indices } of node.mesh === undefined ? [] : head.meshes![node.mesh]!.primitives) {
      const at = head.accessors![attributes['POSITION']!]!
      const part = at.normalized ? PARTS[at.componentType] ?? 1 : 1
      const [a, b] = [at.min!, at.max!].map((it) => it.map((n) => n / part)) as [number[], number[]]
      box.union(new Box3(new Vector3(...a), new Vector3(...b)).applyMatrix4(place))
      triangles += (indices === undefined ? at.count : head.accessors![indices]!.count) / 3
    }
    for (const child of node.children ?? []) walk(child, place)
  }
  for (const root of head.scenes?.[head.scene ?? 0]?.nodes ?? []) walk(root, new Matrix4())
  if (box.isEmpty()) throw new Error('There is no model in this file.')
  return { min: box.min.toArray(), max: box.max.toArray(), triangles: Math.round(triangles) }
}
/** The line for the list of a game. Without `high` the thing stays as large as it is in the file. */
export function entryOf(file: string, { min, max }: Measured, { high, tags = [] }: { high?: number; tags?: readonly string[] } = {}): string {
  const word = file.replace(/^.*\//, '').replace(/\.glb$/, '')
  const size = high === undefined ? 1 : high / (max[1] - min[1])
  // From the origin to the farther edge, twice: that is where the rules think it stands.
  const across = (axis: 0 | 2) => Number((Math.max(-min[axis], max[axis]) * 2 * size).toFixed(2))
  const name = word.replaceAll('-', ' ').replace(/^./, (it) => it.toUpperCase())
  return `{ id: 'prop.${word}', name: '${name}', file: '${word}.glb', tags: [${(tags.length > 0 ? tags : ['furniture']).map((it) => `'${it}'`).join(', ')}], wide: ${across(0)}, deep: ${across(2)}, high: ${Number((high ?? max[1]).toFixed(2))}${high === undefined ? ', asIs: true' : ''} },`
}
