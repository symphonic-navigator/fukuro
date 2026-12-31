import { Document } from '@gltf-transform/core'
import sharp from 'sharp'
import { expect, test } from 'vitest'
import { calmRelief, type MouthPoints, openMouth, TARGETS, type Target } from '../tools/open-mouth.ts'

// A face as a hill in millimeters, with a closed mouth: a groove 50 mm wide. Its middle is at 0, 0.
const STEP = 2
const [COLS, ROWS] = [60, 80]
const front = (x: number, y: number) => 90 - x * x * 0.012 - Math.max(0, Math.abs(y) - 45) ** 2 * 0.05 - (Math.abs(x) < 26 ? 5 * Math.exp(-((y / 2) ** 2)) : 0)
const points: MouthPoints = {
  metres_per_unit: 0.001,
  lips_corner_to_corner: [-25, -12, 0, 12, 25].map((x) => [x, 0, front(x, 0)]),
  chin: [0, -42, front(0, -42)], nose_tip: [0, 35, front(0, 35)], eyes_right_left: [[-32, 70, 60], [32, 70, 60]],
}
function face(): Document {
  const document = new Document()
  const buffer = document.createBuffer()
  const [place, uv, faces]: [number[], number[], number[]] = [[], [], []]
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
    const [x, y] = [(c - COLS / 2) * STEP, (r - ROWS / 2) * STEP]
    place.push(x, y, front(x, y))
    uv.push(c / COLS, r / ROWS)
    if (r > 0 && c > 0) { const i = r * (COLS + 1) + c; const [a, b, d] = [i - COLS - 2, i - COLS - 1, i - 1]; faces.push(a, b, i, a, i, d) }
  }
  const accessor = (type: 'VEC3' | 'VEC2' | 'SCALAR', array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>) => document.createAccessor().setType(type).setArray(array as Float32Array<ArrayBuffer>).setBuffer(buffer)
  const prim = document.createPrimitive().setAttribute('POSITION', accessor('VEC3', Float32Array.from(place))).setAttribute('TEXCOORD_0', accessor('VEC2', Float32Array.from(uv))).setIndices(accessor('SCALAR', Uint32Array.from(faces)))
  document.createNode('head').setMesh(document.createMesh('head').addPrimitive(prim))
  return document
}
const primOf = (document: Document, name: string) => document.getRoot().listMeshes().find((it) => it.getName() === name)!.listPrimitives()[0]!

test('the lips are cut from corner to corner, and nothing moves at rest', () => {
  const document = face()
  const cut = openMouth(document, points)
  expect(cut.at[cut.upper[0]!]![0]).toBeCloseTo(-25, -1)
  expect(cut.at[cut.upper.at(-1)!]![0]).toBeCloseTo(25, -1)
  // Both lips lie in the same place, but only the corners hold them together.
  cut.upper.forEach((up, i) => expect(cut.at[cut.lower[i]!]).toEqual(cut.at[up]))
  expect(cut.upper.filter((up, i) => up === cut.lower[i])).toHaveLength(2)
  // No triangle has points of both sides.
  const [up, low] = [new Set(cut.upper.slice(1, -1)), new Set(cut.lower.slice(1, -1))]
  for (let f = 0; f < cut.faces.length; f += 3) {
    const corners = [...cut.faces.slice(f, f + 3)]
    expect(corners.some((it) => up.has(it)) && corners.some((it) => low.has(it))).toBe(false)
    const high = corners.reduce((sum, it) => sum + cut.at[it]![1], 0) / 3
    if (corners.some((it) => up.has(it))) expect(high).toBeGreaterThan(0)
    if (corners.some((it) => low.has(it))) expect(high).toBeLessThan(0)
  }
  expect(document.getRoot().listMeshes().map((it) => it.getWeights())).toEqual([TARGETS.map(() => 0), TARGETS.map(() => 0)])
})

test('the head and the inside of the mouth have the same targets, and the jaw takes the lower lip and the lower teeth along', () => {
  const document = face()
  const cut = openMouth(document, points)
  for (const mesh of document.getRoot().listMeshes()) expect(mesh.getExtras()).toEqual({ targetNames: [...TARGETS] })
  const [head, mouth] = [primOf(document, 'head'), primOf(document, 'mouth')]
  const goes = (prim: typeof head, target: Target) => {
    const [at, by] = [prim.getAttribute('POSITION')!.getArray()!, prim.listTargets()[TARGETS.indexOf(target)]!.getAttribute('POSITION')!.getArray()!]
    return (x: number, y: number) => {
      let [best, near] = [0, Infinity]
      for (let i = 0; i < at.length; i += 3) { const d = Math.hypot(at[i]! - x, at[i + 1]! - y); if (d < near) { near = d; best = i } }
      return [by[best]!, by[best + 1]!, by[best + 2]!] as const
    }
  }
  const jaw = goes(head, 'jawOpen')
  expect(jaw(0, -8)[1]).toBeLessThan(-10)
  expect(Math.abs(jaw(0, 8)[1])).toBeLessThan(1)
  expect(jaw(0, 60)).toEqual([0, 0, 0])
  // Round lips: the corners come in, on both sides alike.
  const round = goes(head, 'mouthPucker')
  expect(round(-24, 0)[0]).toBeGreaterThan(3)
  expect(round(24, 0)[0]).toBeLessThan(-3)
  // The lower teeth go down with the jaw, the upper ones stay.
  const by = mouth.listTargets()[TARGETS.indexOf('jawOpen')]!.getAttribute('POSITION')!.getArray()!
  const down = Array.from({ length: by.length / 3 }, (_, i) => by[i * 3 + 1]!)
  expect(Math.min(...down)).toBeLessThan(-10)
  expect(down.filter((it) => it === 0).length).toBeGreaterThan(500)
  expect(cut.upper.length).toBeGreaterThan(10)
})

test('no tooth stands out between closed lips', () => {
  const document = face()
  openMouth(document, points)
  const at = primOf(document, 'mouth').getAttribute('POSITION')!.getArray()!
  for (let i = 0; i < at.length; i += 3) if (Math.abs(at[i]!) < 24) expect(at[i + 2]!).toBeLessThanOrEqual(front(at[i]!, 0) + 0.5)
})

test('a relief that says the lips look inward becomes even, and what is farther away stays', async () => {
  const document = face()
  const [W, H] = [120, 160]
  const pixels = Buffer.alloc(W * H * 3)
  // Everything leans a little, and a band at the lips looks inward.
  for (let i = 0; i < W * H; i++) pixels.set(Math.abs(Math.floor(i / W) - 80) < 3 ? [128, 40, 60] : [150, 128, 250], i * 3)
  const picture = document.createTexture('relief').setMimeType('image/png').setImage(new Uint8Array(await sharp(pixels, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer()))
  primOf(document, 'head').setMaterial(document.createMaterial('skin').setNormalTexture(picture))
  const cut = openMouth(document, points)
  expect(await calmRelief(document, cut, 1)).toBeGreaterThan(100)
  const after = await sharp(picture.getImage()!).raw().toBuffer()
  const at = (x: number, y: number) => [...after.subarray((y * W + x) * 3, (y * W + x) * 3 + 3)]
  expect(at(60, 80)).toEqual([128, 128, 255])
  expect(at(60, 40)).toEqual([150, 128, 250])
  // The same band, but on the cheek.
  expect(at(5, 80)).toEqual([128, 40, 60])
})
