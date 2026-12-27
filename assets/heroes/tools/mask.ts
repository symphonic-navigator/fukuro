// Writes into a model which parts of its picture are hair, skin and cloth, so that they can get another color.
// node tools/mask.ts <in.glb> <rules.json> <out.glb> [picture.png]
// The mask lies in the picture for glow, which is switched off: red is hair, green is skin, blue is cloth. Everything else keeps its color.
import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import sharp from 'sharp'

type Range = [number, number]
/** Everything that is given has to hold. */
interface Rule {
  /** Names of bones that pull the most there. */
  bones?: string[]
  /** Where on the body, as shares of its height: x from the middle to either side, y from the ground, z to the front. */
  x?: Range; y?: Range; z?: Range
  /** The color in the picture: hue in degrees (-180 to 180), the others 0 to 1. */
  hue?: Range; sat?: Range; light?: Range
}
/** The first part with a rule that holds gets the place. "keep" is never tinted, such as the eyes. */
interface Rules { keep?: Rule[]; hair?: Rule[]; skin?: Rule[]; cloth?: Rule[] }

const SIZE = 1024
const [from, rulesFile, out, picture] = process.argv.slice(2)
if (!from || !rulesFile || !out) throw new Error('node tools/mask.ts <in.glb> <rules.json> <out.glb> [picture.png]')
const rules = JSON.parse(readFileSync(rulesFile, 'utf8')) as Rules
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(from)
const root = doc.getRoot()
const primitive = root.listMeshes()[0]!.listPrimitives()[0]!
const attribute = (name: string) => primitive.getAttribute(name)!
const [places, uvs, joints, weights] = [attribute('POSITION'), attribute('TEXCOORD_0'), attribute('JOINTS_0'), attribute('WEIGHTS_0')]
const names = root.listSkins()[0]!.listJoints().map((j) => j.getName())
const material = primitive.getMaterial()!
const { data } = await sharp(Buffer.from(material.getBaseColorTexture()!.getImage()!)).resize(SIZE, SIZE).removeAlpha().raw().toBuffer({ resolveWithObject: true })

const points = Array.from({ length: places.getCount() }, (_, i) => places.getElement(i, []))
const [low, high] = [Math.min(...points.map((p) => p[1]!)), Math.max(...points.map((p) => p[1]!))]
const at = points.map((p) => [Math.abs(p[0]!) / (high - low), (p[1]! - low) / (high - low), p[2]! / (high - low)])
const boneOf = points.map((_, i) => { const w = weights.getElement(i, [] as number[]); return names[joints.getElement(i, [])[w.indexOf(Math.max(...w))]!]! })

const inside = (range: Range | undefined, n: number) => !range || (n >= range[0] && n <= range[1])
const PARTS = ['keep', 'hair', 'skin', 'cloth'] as const
const mask = new Uint8Array(SIZE * SIZE * 3)
/** Where the picture lies on the body. */
const covered = new Uint8Array(SIZE * SIZE)
const indices = primitive.getIndices()!.getArray()!
for (let f = 0; f < indices.length; f += 3) {
  const corners = [indices[f]!, indices[f + 1]!, indices[f + 2]!]
  const [a, b, c] = corners.map((i) => uvs.getElement(i, []).map((n) => n * SIZE)) as [number[], number[], number[]]
  const area = (b[1]! - c[1]!) * (a[0]! - c[0]!) + (c[0]! - b[0]!) * (a[1]! - c[1]!)
  if (Math.abs(area) < 1e-9) continue
  const [x0, x1] = [Math.min(a[0]!, b[0]!, c[0]!), Math.max(a[0]!, b[0]!, c[0]!)]
  const [y0, y1] = [Math.min(a[1]!, b[1]!, c[1]!), Math.max(a[1]!, b[1]!, c[1]!)]
  for (let y = Math.max(0, Math.floor(y0) - 1); y <= Math.min(SIZE - 1, Math.ceil(y1) + 1); y++) for (let x = Math.max(0, Math.floor(x0) - 1); x <= Math.min(SIZE - 1, Math.ceil(x1) + 1); x++) {
    const u = ((b[1]! - c[1]!) * (x + 0.5 - c[0]!) + (c[0]! - b[0]!) * (y + 0.5 - c[1]!)) / area
    const v = ((c[1]! - a[1]!) * (x + 0.5 - c[0]!) + (a[0]! - c[0]!) * (y + 0.5 - c[1]!)) / area
    const share = [u, v, 1 - u - v]
    if (Math.min(...share) < -0.001) continue
    const place = [0, 1, 2].map((k) => corners.reduce((sum, corner, i) => sum + at[corner]![k]! * share[i]!, 0))
    const bone = boneOf[corners[share.indexOf(Math.max(...share))]!]!
    const pixel = (y * SIZE + x) * 3
    const [r, g, bl] = [data[pixel]! / 255, data[pixel + 1]! / 255, data[pixel + 2]! / 255]
    const light = Math.max(r, g, bl)
    const sat = (light - Math.min(r, g, bl)) / Math.max(light, 1e-3)
    const hue = (Math.atan2(Math.sqrt(3) * (g - bl), 2 * r - g - bl) * 180) / Math.PI
    const holds = (rule: Rule) => (!rule.bones || rule.bones.includes(bone)) && inside(rule.x, place[0]!) && inside(rule.y, place[1]!) && inside(rule.z, place[2]!) && inside(rule.hue, hue) && inside(rule.sat, sat) && inside(rule.light, light)
    const part = PARTS.findIndex((name) => rules[name]?.some(holds))
    for (let k = 0; k < 3; k++) mask[pixel + k] = part === k + 1 ? 255 : 0
    covered[pixel / 3] = 1
  }
}
/** Spots smaller than this many pixels inside another part belong to it: a shadow or a seam, not a patch of cloth on the skin. */
const SPOT = 900
const partAt = (i: number) => (mask[i * 3] ? 1 : mask[i * 3 + 1] ? 2 : mask[i * 3 + 2] ? 3 : 0)
const seen = new Uint8Array(SIZE * SIZE)
for (let start = 0; start < seen.length; start++) {
  const part = partAt(start)
  if (seen[start] || part < 2) continue
  const spot = [start]
  const around = [0, 0, 0, 0]
  seen[start] = 1
  for (let n = 0; n < spot.length; n++) for (const step of [1, -1, SIZE, -SIZE]) {
    const next = spot[n]! + step
    if (next < 0 || next >= seen.length) continue
    if (partAt(next) !== part) around[partAt(next)]!++
    else if (!seen[next]) { seen[next] = 1; spot.push(next) }
  }
  const other = 5 - part
  if (spot.length >= SPOT || around[other]! < around[0]! + around[1]!) continue
  for (const i of spot) { mask[i * 3 + part - 1] = 0; mask[i * 3 + other - 1] = 255 }
}
// Between the pieces of the picture everything belongs to the nearest one. From afar the picture is read in smaller sizes, where its pieces run into what is beside them, and every seam would show the old color.
let edge = [...covered.keys()].filter((i) => covered[i])
while (edge.length > 0) {
  const next: number[] = []
  for (const i of edge) for (const step of [1, -1, SIZE, -SIZE]) {
    const to = i + step
    if (to < 0 || to >= covered.length || covered[to]) continue
    covered[to] = 1
    for (let k = 0; k < 3; k++) mask[to * 3 + k] = mask[i * 3 + k]!
    next.push(to)
  }
  edge = next
}
const png = await sharp(Buffer.from(mask), { raw: { width: SIZE, height: SIZE, channels: 3 } }).median(5).blur(0.8).png().toBuffer()
if (picture) await sharp(png).toFile(picture)
material.setEmissiveTexture(doc.createTexture('mask').setImage(new Uint8Array(png)).setMimeType('image/png')).setEmissiveFactor([0, 0, 0])
await io.write(out, doc)
const count = [0, 0, 0]
for (let i = 0; i < mask.length; i++) if (mask[i]) count[i % 3]!++
console.log(`${out}: hair ${count[0]}, skin ${count[1]}, cloth ${count[2]} of ${SIZE * SIZE}`)
