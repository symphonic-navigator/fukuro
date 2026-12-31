// Finds what glows in the picture of a model, such as embers, lava or fiery eyes, and writes it into the model as light of its own.
// node tools/embers.ts <in.glb> <out.glb> [size of the picture] [what-glows.png] [how bright embers are at least, 150]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import sharp from 'sharp'
import { emberAt } from './ember.ts'

const [input, out, size = '1024', look, from = '150'] = process.argv.slice(2)
if (!input || !out) throw new Error('node tools/embers.ts <in.glb> <out.glb> [size of the picture] [what-glows.png] [how bright embers are at least]')
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(input)
for (const material of doc.getRoot().listMaterials()) {
  const picture = material.getBaseColorTexture()
  if (!picture) continue
  const { data, info } = await sharp(picture.getImage()!).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let glowing = 0
  for (let i = 0; i < data.length; i += 3) {
    const share = emberAt(data[i]!, data[i + 1]!, data[i + 2]!, Number(from))
    if (share > 0) glowing++
    // Dark embers shine as bright as others. What they are in the picture is only how the painter saw them.
    const full = share > 0 ? (share * 255) / data[i]! : 0
    for (let k = 0; k < 3; k++) data[i + k] = Math.round(data[i + k]! * full)
  }
  const light = sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).resize(Number(size), Number(size), { fit: 'fill' })
  if (look) await light.clone().png().toFile(look)
  material.setEmissiveTexture(doc.createTexture('embers').setMimeType('image/jpeg').setImage(new Uint8Array(await light.jpeg({ quality: 88 }).toBuffer()))).setEmissiveFactor([1, 1, 1])
  material.getEmissiveTextureInfo()!.setTexCoord(material.getBaseColorTextureInfo()!.getTexCoord())
  console.log(`${material.getName() || 'material'}: ${((glowing * 300) / data.length).toFixed(2)} % of the picture glows`)
}
await io.write(out, doc)
