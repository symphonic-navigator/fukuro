// A crawler gets its skeleton and clips, and its feet stay where they stand while the body moves over them.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { Document, NodeIO, type Root } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { BoxGeometry, Vector3 } from 'three'
import spec from '../tools/spider.json' with { type: 'json' }

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const folder = mkdtempSync(join(tmpdir(), 'crawler-'))
let root: Root
/** A box as a model file. */
async function box(file: string, shape: BoxGeometry) {
  const doc = new Document()
  const buffer = doc.createBuffer()
  const part = doc.createPrimitive().setMaterial(doc.createMaterial()).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(shape.index!.array)).setBuffer(buffer))
  for (const [name, key, type] of [['POSITION', 'position', 'VEC3'], ['NORMAL', 'normal', 'VEC3'], ['TEXCOORD_0', 'uv', 'VEC2']] as const) part.setAttribute(name, doc.createAccessor().setType(type).setArray(new Float32Array(shape.getAttribute(key).array)).setBuffer(buffer))
  doc.createScene().addChild(doc.createNode().setMesh(doc.createMesh().addPrimitive(part)))
  await io.write(join(folder, file), doc)
}
beforeAll(async () => {
  await box('body.glb', new BoxGeometry(0.5, 0.4, 1).translate(0, 0.5, -0.1))
  await box('leg.glb', new BoxGeometry(1, 0.05, 0.05, 10).translate(0.5, 0, 0))
  execFileSync('node', ['tools/rig-crawler.ts', join(folder, 'body.glb'), join(folder, 'leg.glb'), 'tools/spider.json', join(folder, 'out.glb')], { cwd: join(import.meta.dirname, '..') })
  root = (await io.read(join(folder, 'out.glb'))).getRoot()
})
afterAll(() => rmSync(folder, { recursive: true }))

/** Where the tip of a leg is in a clip, at the picture with this number. */
function tip(clip: string, picture: number, side: 'Left' | 'Right', pair: number): Vector3 {
  for (const channel of root.listAnimations().find((it) => it.getName() === clip)!.listChannels()) {
    const value = channel.getSampler()!.getOutput()!.getElement(picture, [])
    if (channel.getTargetPath() === 'rotation') channel.getTargetNode()!.setRotation(value as [number, number, number, number])
    else channel.getTargetNode()!.setTranslation(value as [number, number, number])
  }
  const m = root.listNodes().find((it) => it.getName() === `${side}Foot${pair}`)!.getWorldMatrix()
  const long = (1 - spec.joints[1]!) * spec.legs[pair - 1]!.length
  return new Vector3(m[12] + m[0] * long, m[13] + m[1] * long, m[14] + m[2] * long)
}
test('it has all clips, and three bones in each of its eight legs', () => {
  expect(root.listAnimations().map((it) => it.getName())).toEqual(['idle', 'walk', 'bite', 'hurt', 'dodge', 'fall', 'hang'])
  expect(root.listNodes().filter((it) => /^(Left|Right)(Thigh|Shin|Foot)[1-4]$/.test(it.getName()))).toHaveLength(24)
})
test('while it breathes, its feet stay where they stand', () => {
  for (const pair of [2, 3, 4]) for (const picture of [0, 20, 60, 140]) {
    const at = tip('idle', picture, 'Left', pair)
    const [x, z] = spec.legs[pair - 1]!.foot as [number, number]
    expect(at.distanceTo(new Vector3(x, 0, z)), `leg ${pair} at ${picture}`).toBeLessThan(0.03)
  }
  expect(tip('idle', 0, 'Right', 3).x).toBeCloseTo(-tip('idle', 0, 'Left', 3).x)
})
test('dead, it lies on its back with all legs in the air', () => {
  for (const side of ['Left', 'Right'] as const) for (const pair of [1, 2, 3, 4]) expect(tip('fall', 76, side, pair).y).toBeGreaterThan(0.3)
})
