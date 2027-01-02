import { Document, NodeIO } from '@gltf-transform/core'
import { bytesOf } from '@fukuro/assets-heroes'
import { readGlb } from '@fukuro/render'
import { expect, test } from 'vitest'
import { asText, lighter } from '../lighter.ts'

type Scene = Awaited<ReturnType<typeof readGlb>>['scene']
/** A mesh as three.js reads it. */
interface Shape { isMesh?: boolean; name: string; geometry: { getIndex(): { count: number; getX(i: number): number } | null; getAttribute(name: string): { itemSize: number; array: ArrayLike<number>; getComponent(i: number, k: number): number } } }

const SIDE = 60
/** A hilly field of ten meters with a clip, as a service would write it: every corner of a triangle has numbers of its own order. */
async function field(change: (file: Document) => void = () => {}): Promise<Uint8Array> {
  const file = new Document()
  const buffer = file.createBuffer()
  const [place, turn, picture, corners]: number[][] = [[], [], [], []]
  for (let x = 0; x <= SIDE; x++) for (let y = 0; y <= SIDE; y++) {
    const [u, v] = [x / SIDE, y / SIDE]
    place!.push(u * 10 - 5, Math.sin(u * 9) * Math.cos(v * 7), v * 10 - 5)
    const slope = [-Math.cos(u * 9), 1, Math.sin(v * 7)], long = Math.hypot(...slope)
    turn!.push(...slope.map((it) => it / long))
    picture!.push(u, v)
    if (x < SIDE && y < SIDE) { const at = x * (SIDE + 1) + y; corners!.push(at, at + 1, at + SIDE + 1, at + 1, at + SIDE + 2, at + SIDE + 1) }
  }
  const list = (type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4', array: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>) => file.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  const shape = file.createPrimitive().setIndices(list('SCALAR', new Uint16Array(corners!))).setAttribute('POSITION', list('VEC3', new Float32Array(place!))).setAttribute('NORMAL', list('VEC3', new Float32Array(turn!))).setAttribute('TEXCOORD_0', list('VEC2', new Float32Array(picture!)))
  const node = file.createNode('Hill').setMesh(file.createMesh('Hill').addPrimitive(shape))
  file.createScene().addChild(node)
  const sampler = file.createAnimationSampler().setInput(list('SCALAR', new Float32Array([0, 0.3, 1]))).setOutput(list('VEC3', new Float32Array([0, 0, 0, 0.1, 0.7, 0.2, 0, 1, 0])))
  file.createAnimation('rise').addSampler(sampler).addChannel(file.createAnimationChannel().setTargetNode(node).setTargetPath('translation').setSampler(sampler))
  change(file)
  return new NodeIO().writeBinary(file)
}
const read = (bytes: Uint8Array) => readGlb(new Uint8Array(bytes).buffer)
const meshOf = (scene: Scene): Shape => { let one: Shape | undefined; scene.traverse((it) => { const shape = it as unknown as Shape; if (shape.isMesh) one ??= shape }); return one! }
/** Every corner of every triangle with all its numbers, in an order that does not depend on the file. */
function corners(mesh: Shape): number[][] {
  const index = mesh.geometry.getIndex()!
  const lists = ['position', 'normal', 'uv'].map((it) => mesh.geometry.getAttribute(it)!)
  const three = Array.from({ length: index.count }, (_, i) => lists.flatMap((list) => Array.from({ length: list.itemSize }, (_, k) => list.getComponent(index.getX(i), k))))
  const key = (it: number[]) => Math.round(it[0]! * 50) * 1e5 + Math.round(it[2]! * 50)
  return three.sort((a, b) => key(a) - key(b))
}

test('a model gets much lighter, and nobody can see it', async () => {
  const heavy = await field()
  const light = await lighter(heavy)
  expect(light.length).toBeLessThan(heavy.length * 0.45)
  const [before, after] = [meshOf((await read(heavy)).scene), meshOf((await read(light)).scene)]
  const [a, b] = [corners(before), corners(after)]
  expect(b).toHaveLength(a.length)
  const off = (from: number, to: number) => Math.max(...a.flatMap((it, i) => it.slice(from, to).map((n, k) => Math.abs(n - b[i]![from + k]!))))
  expect(off(0, 3)).toBeLessThan(0.0005) // half a millimeter on ten meters
  expect(off(3, 6)).toBeLessThan(0.002)
  expect(off(6, 8)).toBeLessThan(1 / 2048 / 8) // an eighth of a point of a large picture
  // Code of games reads the lists itself, so they stay what they were.
  for (const name of ['position', 'normal', 'uv']) expect(after.geometry.getAttribute(name)!.array).toBeInstanceOf(Float32Array)
  expect(after.name).toBe(before.name)
})
test('clips stay as they are, bit for bit', async () => {
  const heavy = await field()
  const [[before], [after]] = [(await read(heavy)).animations, (await read(await lighter(heavy))).animations]
  expect(after!.name).toBe('rise')
  expect([...after!.tracks[0]!.times]).toEqual([...before!.tracks[0]!.times])
  expect([...after!.tracks[0]!.values]).toEqual([...before!.tracks[0]!.values])
})
test('the same file always gives the same bytes, and a light one stays as it is', async () => {
  const light = await lighter(await field())
  expect(Buffer.from(light).equals(await lighter(await field()))).toBe(true)
  expect(await lighter(light)).toBe(light)
})
test('a script that holds a packed file gives it back as it was', async () => {
  const bytes = Uint8Array.from({ length: 5000 }, (_, i) => (i * i) % 7)
  expect(new Uint8Array(await bytesOf(`data:application/x-deflate;base64,${asText(bytes)}`))).toEqual(bytes)
})
