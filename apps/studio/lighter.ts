// Makes models lighter on their way into a finished game. Files in a game stay as they are, so nobody has to think of it while making one.
// Corners get a better order, the numbers between them are written shorter, and places, normals and places in the picture are rounded so finely that nobody can see it. Pictures, clips and bones stay as they are, bit for bit.
import { readFile } from 'node:fs/promises'
import { deflateRawSync } from 'node:zlib'
import { Logger, NodeIO, VertexLayout } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { reorder } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import type { Plugin } from 'vite'

const NAME = 'EXT_meshopt_compression'
/** How many bits a number keeps, measured against the largest one in its list. A house of ten meters is right to a third of a millimeter, a picture of 2048 points to a sixteenth of one. */
const BITS: Record<string, number> = { POSITION: 16, NORMAL: 10, TANGENT: 10, TEXCOORD_0: 15, TEXCOORD_1: 15 }
const WIDE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }
const BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
const [FLOAT, TRIANGLES, MAGIC, JSON_PART, BINARY] = [5126, 4, 0x46546c67, 0x4e4f534a, 0x004e4942]

interface View { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number; target?: number; extensions?: Record<string, unknown> }
interface Accessor { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; sparse?: unknown; min?: number[]; max?: number[] }
interface Gltf {
  buffers: { byteLength: number; uri?: string; extensions?: Record<string, unknown> }[]
  bufferViews: View[]
  accessors?: Accessor[]
  meshes?: { primitives: { mode?: number; indices?: number; attributes: Record<string, number>; targets?: Record<string, number>[] }[] }[]
  extensionsUsed?: string[]
  extensionsRequired?: string[]
}
const padded = (bytes: Uint8Array, by = 0): Uint8Array => { const all = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(by); all.set(bytes); return all }

/** The same model in fewer bytes, read by `readGlb` in packages/render. A file that this does not help comes back as it was. */
export async function lighter(model: Uint8Array): Promise<Uint8Array> {
  const json = JSON.parse(new TextDecoder().decode(model.subarray(20, 20 + new DataView(model.buffer, model.byteOffset).getUint32(12, true)))) as Gltf
  // Somebody has done it already, in their own way.
  if (json.extensionsUsed?.some((it) => /meshopt|draco/.test(it))) return model
  await MeshoptEncoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).setVertexLayout(VertexLayout.SEPARATE)
  const file = (await io.readBinary(model)).setLogger(new Logger(Logger.Verbosity.SILENT))
  await file.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }))
  const light = shorter(await io.writeBinary(file))
  return light.length < model.length ? light : model
}
/** Writes every list of numbers as meshoptimizer does. */
function shorter(model: Uint8Array): Uint8Array {
  const view = new DataView(model.buffer, model.byteOffset, model.byteLength)
  const length = view.getUint32(12, true)
  const gltf = JSON.parse(new TextDecoder().decode(model.subarray(20, 20 + length))) as Gltf
  const numbers = model.subarray(28 + length)
  const [triangles, bits] = [new Set<number>(), new Map<number, number>()]
  for (const { mode = TRIANGLES, indices, attributes } of (gltf.meshes ?? []).flatMap((it) => it.primitives)) {
    if (indices !== undefined && mode === TRIANGLES) triangles.add(indices)
    for (const [what, at] of Object.entries(attributes)) if (BITS[what]) bits.set(at, BITS[what])
  }
  const parts: Uint8Array[] = []
  let size = 0
  const put = (bytes: Uint8Array): number => { const at = size; const part = padded(bytes); parts.push(part); size += part.length; return at }
  const users = gltf.bufferViews.map((_, i) => (gltf.accessors ?? []).flatMap((it, nth) => (it.bufferView === i ? [nth] : [])))
  let apart = 0
  gltf.bufferViews.forEach((it, i) => {
    const mine = users[i]!.map((nth) => gltf.accessors![nth]!)
    const [first] = mine
    const stride = first && (it.byteStride ?? BYTES[first.componentType]! * WIDE[first.type]!)
    const isTriangles = users[i]!.length === 1 && triangles.has(users[i]![0]!)
    // Behind three corners each there may be a gap.
    const from = it.byteOffset ?? 0
    const bytes = numbers.slice(from, from + (isTriangles ? first!.count * stride! : it.byteLength))
    // One kind of list in it, and nothing that the codec cannot write.
    const plain = first && stride && mine.every((a) => !a.sparse && a.type === first.type && a.componentType === first.componentType) && bytes.length % stride === 0 && (isTriangles ? stride > 1 : stride % 4 === 0 && stride <= 256)
    if (!plain) { it.buffer = 0; it.byteOffset = put(bytes); return }
    const count = bytes.length / stride
    const keep = users[i]!.map((nth) => bits.get(nth) ?? 0)
    const rounded = first.componentType === FLOAT && stride === 4 * WIDE[first.type]! && keep.every((n) => n > 0) ? Math.max(...keep) : 0
    const source = rounded ? MeshoptEncoder.encodeFilterExp(new Float32Array(bytes.buffer), count, stride, rounded, 'SharedComponent') : bytes
    const mode = isTriangles ? 'TRIANGLES' : 'ATTRIBUTES'
    const short = MeshoptEncoder.encodeGltfBuffer(source, count, stride, mode)
    if (short.length >= bytes.length) { it.buffer = 0; it.byteOffset = put(bytes); return }
    it.extensions = { ...it.extensions, [NAME]: { buffer: 0, byteOffset: put(short), byteLength: short.length, byteStride: stride, count, mode, ...(rounded ? { filter: 'EXPONENTIAL' } : {}) } }
    // Where the numbers would be if they were written out. Nobody ever makes that buffer.
    it.buffer = 1
    it.byteOffset = apart
    apart += Math.ceil(bytes.length / 4) * 4
  })
  gltf.buffers = [{ byteLength: size }, ...(apart > 0 ? [{ byteLength: apart, extensions: { [NAME]: { fallback: true } } }] : [])]
  if (apart > 0) for (const list of ['extensionsUsed', 'extensionsRequired'] as const) gltf[list] = [...new Set([...(gltf[list] ?? []), NAME])]
  const text = padded(new TextEncoder().encode(JSON.stringify(gltf)), 32)
  const all = new Uint8Array(28 + text.length + size)
  const head = new DataView(all.buffer)
  ;[MAGIC, 2, all.length, text.length, JSON_PART].forEach((n, i) => head.setUint32(i * 4, n, true))
  all.set(text, 20)
  head.setUint32(20 + text.length, size, true)
  head.setUint32(24 + text.length, BINARY, true)
  let at = 28 + text.length
  for (const part of parts) { all.set(part, at); at += part.length }
  return all
}

/** A file as text. Packed first, because text takes a third more room. `bytesOf` in assets/heroes/src/files.ts reads it. */
export const asText = (bytes: Uint8Array): string => deflateRawSync(bytes, { level: 9 }).toString('base64')
/** What a file that is no recording and no picture travels as. */
export const readLight = async (path: string): Promise<Uint8Array> => { const bytes = await readFile(path); return path.endsWith('.glb') ? lighter(bytes) : bytes }
const FILE = /^([^\0].*\.(?:glb|body))\?inline$/
/** A built Studio carries models inside of scripts. */
export function lightModels(): Plugin {
  return {
    name: 'fukuro-light-models', apply: 'build', enforce: 'pre',
    async load(id) {
      const path = FILE.exec(id)?.[1]
      return path ? { code: `export default ${JSON.stringify(`data:application/x-deflate;base64,${asText(await readLight(path))}`)}`, map: null } : null
    },
  }
}
