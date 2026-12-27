// Puts the clips of several files into one model. Services for skeletons give back one file per clip.
// node tools/merge-clips.ts <out.glb> <size of pictures> <name>=<file.glb> <name>=<file.glb> …
// The first file gives the mesh. A clip made for another model is given to this one, if its bones have the same names.
import { NodeIO, type Accessor, type Document, type Node as Bone } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, quantize, resample, textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'
import { sameBody, transfer } from './transfer.ts'

const [out, size, ...parts] = process.argv.slice(2)
if (!out || !size || parts.length === 0) throw new Error('node tools/merge-clips.ts <out.glb> <size of pictures> <name>=<file.glb> …')
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const bones = new Map<string, Bone>()
let base: Document | null = null
for (const part of parts) {
  const [name, file] = part.split('=') as [string, string]
  const doc = await io.read(file)
  const root = doc.getRoot()
  if (!base) {
    base = doc
    for (const node of root.listNodes()) bones.set(node.getName(), node)
  }
  const target = base
  const buffer = target.getRoot().listBuffers()[0]!
  const old = root.listAnimations()[0]!
  const clip = target.createAnimation(name)
  const copy = (accessor: Accessor) => target.createAccessor().setType(accessor.getType()).setArray(accessor.getArray()!.slice()).setBuffer(buffer)
  const theirs = new Map(root.listNodes().map((node) => [node.getName(), node]))
  if (!sameBody(theirs, bones)) {
    for (const { bone, path, times, values } of transfer(old, theirs, bones)) {
      const accessor = (type: 'SCALAR' | 'VEC3' | 'VEC4', array: Float32Array<ArrayBuffer>) => target.createAccessor().setType(type).setArray(array).setBuffer(buffer)
      const own = target.createAnimationSampler().setInput(accessor('SCALAR', times.slice())).setOutput(accessor(path === 'rotation' ? 'VEC4' : 'VEC3', values.slice()))
      clip.addSampler(own).addChannel(target.createAnimationChannel().setTargetNode(bones.get(bone)!).setTargetPath(path).setSampler(own))
    }
    console.log(`${name}: made for another body, transferred`)
    continue
  }
  for (const channel of old.listChannels()) {
    const [bone, path, sampler] = [channel.getTargetNode()!.getName(), channel.getTargetPath()!, channel.getSampler()!]
    // Bones keep their length: only the hips move, everything else turns.
    if (path === 'scale' || (path === 'translation' && bone !== 'Hips')) continue
    const node = bones.get(bone)
    if (!node) throw new Error(`${file} has a bone "${bone}" that the first file does not know`)
    const own = target.createAnimationSampler().setInput(copy(sampler.getInput()!)).setOutput(copy(sampler.getOutput()!)).setInterpolation(sampler.getInterpolation())
    clip.addSampler(own).addChannel(target.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(own))
  }
  for (const channel of old.listChannels()) channel.dispose()
  old.dispose()
}
await base!.transform(textureCompress({ encoder: sharp, slots: /^(?!emissive)/, targetFormat: 'jpeg', resize: [Number(size), Number(size)], quality: 88 }), resample(), dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }))
await io.write(out, base!)
console.log(`${out}: ${base!.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
