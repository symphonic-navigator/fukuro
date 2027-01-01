// A thing from a model file. The file is written here byte by byte: a box 2 wide, 4 high, 1 deep that hangs in the air.
import { Box3, Mesh, SkinnedMesh, Vector3, type Object3D } from 'three/webgpu'
import { expect, test, vi } from 'vitest'
import { entryOf, measureGlb, mimicFromFile, propFromFile } from '../src/index.ts'

type Nodes = { name?: string; mesh?: number; children?: number[]; translation?: number[]; scale?: number[] }[]
const HANGING: Nodes = [{ children: [1], translation: [0, -2, 0] }, { mesh: 0, translation: [0, 2, 0] }]
function glb(nodes = HANGING): Uint8Array<ArrayBuffer> {
  const [a, b] = [[-1, 3, -0.5], [1, 7, 0.5]]
  const corners = new Float32Array([...a, b[0]!, a[1]!, a[2]!, ...b, ...a, ...b, a[0]!, b[1]!, b[2]!])
  const head = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes, meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.5, 0.4, 0.3, 1] } }], accessors: [{ bufferView: 0, componentType: 5126, count: 6, type: 'VEC3', min: a, max: b }], bufferViews: [{ buffer: 0, byteLength: corners.byteLength }], buffers: [{ byteLength: corners.byteLength }] }
  let text = JSON.stringify(head)
  while (text.length % 4) text += ' '
  const out = new Uint8Array(28 + text.length + corners.byteLength)
  const view = new DataView(out.buffer)
  ;[0x46546c67, 2, out.length, text.length, 0x4e4f534a].forEach((n, i) => view.setUint32(i * 4, n, true))
  out.set(new TextEncoder().encode(text), 20)
  view.setUint32(20 + text.length, corners.byteLength, true)
  view.setUint32(24 + text.length, 0x004e4942, true)
  out.set(new Uint8Array(corners.buffer), 28 + text.length)
  return out
}
const boxOf = (it: Object3D) => new Box3().setFromObject(it)
const meshes = (it: Object3D) => { const all: Mesh[] = []; it.traverse((one) => { if (one instanceof Mesh) all.push(one) }); return all }
const urn = { id: 'prop.urn', name: 'Urn', tags: ['castle', 'stone'], wide: 1, deep: 0.5, high: 2, file: 'urn.glb' }

test('it is as high as it shall be and stands on its feet', async () => {
  const asset = propFromFile({ ...urn, here: () => true, bytes: async () => glb().buffer })
  await asset.loading!()
  expect(asset.loading!()).toBeNull()
  const [one, two] = [asset.build(), asset.build()]
  const { min, max } = boxOf(one)
  expect([min.y, max.y, max.x, max.z].map((n) => Number(n.toFixed(3)))).toEqual([0, 2, 0.5, 0.25])
  // A hundred of them are still one shape for the graphics chip.
  expect(meshes(one)[0]!.geometry).toBe(meshes(two)[0]!.geometry)
  expect(meshes(one)[0]!.material).toBe(meshes(two)[0]!.material)
  expect(meshes(one)[0]!.geometry.userData['shared']).toBe(true)
  expect(asset.missing!()).toBe(false)
})
test('a house stays as it is in its file', async () => {
  const asset = propFromFile({ ...urn, asIs: true, here: () => true, bytes: async () => glb().buffer })
  await asset.loading!()
  expect(boxOf(asset.build()).getSize(new Vector3()).toArray()).toEqual([2, 4, 1])
})
test('without its file a block of the same size stands there, and the rules see no difference', () => {
  const [gone, here] = [false, true].map((is) => propFromFile({ ...urn, here: () => is, bytes: async () => glb().buffer })) as [ReturnType<typeof propFromFile>, ReturnType<typeof propFromFile>]
  expect([gone.loading!(), gone.missing!(), gone.footprint]).toEqual([null, true, here.footprint])
  expect(boxOf(gone.build()).getSize(new Vector3()).toArray()).toEqual([1, 2, 0.5])
  // Its picture in the Studio is another one then.
  expect(gone.from!()).not.toBe(here.from!())
  expect(propFromFile({ ...urn, edge: 0.2, blocks: 'sight', here: () => false, bytes: async () => glb().buffer }).footprint).toEqual({ blocks: 'sight', x: 0.3, y: 0.05 })
})
test('a file that did not come is asked for again', async () => {
  const bytes = vi.fn<() => Promise<ArrayBuffer>>().mockRejectedValueOnce(new Error('away')).mockResolvedValue(glb().buffer)
  const asset = propFromFile({ ...urn, here: () => true, bytes })
  await expect(asset.loading!()).rejects.toThrow('away')
  await asset.loading!()
  expect(bytes).toHaveBeenCalledTimes(2)
  expect(asset.loading!()).toBeNull()
})
test('the size of a file is read from its head, and the line for the list is ready', () => {
  const measured = measureGlb(glb())
  expect(measured).toEqual({ min: [-1, 3, -0.5], max: [1, 7, 0.5], triangles: 2 })
  expect(entryOf('files/old-urn.glb', measured, { high: 2, tags: ['castle', 'stone'] })).toBe("{ id: 'prop.old-urn', name: 'Old urn', file: 'old-urn.glb', tags: ['castle', 'stone'], wide: 1, deep: 0.5, high: 2 },")
  expect(entryOf('house.glb', measured)).toContain('wide: 2, deep: 1, high: 7, asIs: true')
  expect(() => measureGlb(new Uint8Array(40))).toThrow('no .glb')
})

// A box on the ground, and a lid whose origin lies in the hinge at its rear edge.
const CHEST: Nodes = [{ name: 'box', children: [1, 2] }, { mesh: 0, scale: [0.39, 0.08, 0.48], translation: [0, -0.24, 0] }, { name: 'lid', children: [3], translation: [0, 0.32, -0.24] }, { mesh: 0, scale: [0.39, 0.05, 0.48], translation: [0, -0.15, 0.24] }]
const chest = { id: 'prop.chest', name: 'Chest', tags: ['wood'], wide: 0.78, deep: 0.48, high: 0.52, asIs: true, file: 'chest.glb', here: () => true }

test('a part of the file turns when the thing is opened, in every copy', async () => {
  const asset = propFromFile({ ...chest, opens: [{ part: 'lid', degrees: -90 }], bytes: async () => glb(CHEST).buffer })
  await asset.loading!()
  asset.build()
  const one = asset.build()
  const lid = one.getObjectByName('lid')!
  expect(lid.userData['swing']).toEqual({ axis: 'x', shut: 0, open: -Math.PI / 2 })
  lid.rotation.x = -Math.PI / 2
  one.updateMatrixWorld(true)
  // It stands upright behind the box now, and the box has stayed.
  const open = boxOf(lid)
  expect([open.min.y, open.max.y, open.max.z].map((n) => Number(n.toFixed(2)))).toEqual([0.32, 0.8, -0.24])
  expect(boxOf(asset.build()).max.y).toBeCloseTo(0.52)
})
test('a part that is not in the file is said by name, with those that are', async () => {
  const asset = propFromFile({ ...chest, opens: [{ part: 'cover', degrees: 90 }], bytes: async () => glb(CHEST).buffer })
  await expect(asset.loading!()).rejects.toThrow(/"cover".*box.*lid/)
})
test('a mimic wears the chest of a file, and its lid is the lid', async () => {
  const asset = mimicFromFile({ id: 'figure.mimic', name: 'Mimic', here: () => true, bytes: async () => glb(CHEST).buffer })
  const look = { asset: 'figure.mimic' }
  // Until the file is there, it is ours.
  expect(meshes(asset.build(look).object).every((it) => it instanceof SkinnedMesh)).toBe(true)
  await asset.loading!(look)
  const [one, two] = [asset.build(look), asset.build(look)]
  const worn = (it: typeof one) => meshes(it.object).filter((mesh) => !(mesh instanceof SkinnedMesh))
  expect(worn(one)).toHaveLength(2)
  expect(worn(one)[0]!.geometry).toBe(worn(two)[0]!.geometry)
  const highest = (gape: number) => { one.pose('bite', gape); one.object.updateMatrixWorld(true); return boxOf(one.object.getObjectByName('lid')!).max.y }
  expect(highest(0.35)).toBeGreaterThan(highest(0.6) + 0.2)
  expect(Math.min(...worn(one).map((it) => boxOf(it).min.y))).toBeCloseTo(0, 2)
})
