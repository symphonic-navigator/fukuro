// A clip of one body, done by another one.
import { describe, expect, it } from 'vitest'
import { Document, type Node as Bone } from '@gltf-transform/core'
import { Quaternion, Vector3 } from 'three'
import { sameBody, transfer } from '../tools/transfer.ts'

const about = (x: number, y: number, z: number, degrees: number) => new Quaternion().setFromAxisAngle(new Vector3(x, y, z), (degrees * Math.PI) / 180)
/** Hips, a back, and an arm that hangs `out` degrees from straight down. */
function body(height: number, out: number) {
  const doc = new Document()
  doc.createBuffer()
  const bone = (name: string, at: [number, number, number], turn = new Quaternion(), parent?: Bone) => {
    const node = doc.createNode(name).setTranslation(at).setRotation(turn.toArray() as [number, number, number, number])
    parent?.addChild(node)
    return node
  }
  const hips = bone('Hips', [0, height, 0])
  const spine = bone('Spine', [0, height / 5, 0], undefined, hips)
  const arm = bone('LeftArm', [0.2, height / 5, 0], about(0, 0, 1, 180 + out), spine)
  bone('LeftHand', [0, height / 3, 0], undefined, arm)
  return { doc, bones: new Map(doc.getRoot().listNodes().map((node) => [node.getName(), node])) }
}
/** One second: the bone goes from how it stands to `end`. */
function clip({ doc, bones }: ReturnType<typeof body>, bone: string, end: Quaternion) {
  const input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0, 1]))
  const output = doc.createAccessor().setType('VEC4').setArray(new Float32Array([...bones.get(bone)!.getRotation(), ...end.toArray()]))
  const sampler = doc.createAnimationSampler().setInput(input).setOutput(output)
  return doc.createAnimation('x').addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(bones.get(bone)!).setTargetPath('rotation').setSampler(sampler))
}
const last = (turned: ReturnType<typeof transfer>, bone: string) => new Quaternion().fromArray([...turned.find((t) => t.bone === bone)!.values.slice(-4)])

describe('a clip for another body', () => {
  it('knows whether two bodies are the same', () => {
    expect(sameBody(body(1, 20).bones, body(1, 20).bones)).toBe(true)
    expect(sameBody(body(1, 20).bones, body(1, 35).bones)).toBe(false)
    expect(sameBody(body(1, 20).bones, body(1.1, 20).bones)).toBe(false)
  })
  it('an arm that is lifted straight up points straight up, however it hung before', () => {
    const [from, to] = [body(1, 20), body(1.2, 45)]
    const turned = transfer(clip(from, 'LeftArm', new Quaternion()), from.bones, to.bones)
    const up = new Vector3(0, 1, 0).applyQuaternion(last(turned, 'LeftArm'))
    expect(up.y).toBeCloseTo(1, 4)
  })
  it('a back bends as far as it bent there', () => {
    const [from, to] = [body(1, 20), body(1.2, 20)]
    to.bones.get('Spine')!.setRotation(about(1, 0, 0, 5).toArray() as [number, number, number, number])
    const turned = transfer(clip(from, 'Spine', about(1, 0, 0, 30)), from.bones, to.bones)
    expect((last(turned, 'Spine').angleTo(new Quaternion()) * 180) / Math.PI).toBeCloseTo(35, 3)
  })
  it('hips move with the size of the body', () => {
    const [from, to] = [body(1, 20), body(1.5, 20)]
    const { doc, bones } = from
    const sampler = doc.createAnimationSampler().setInput(doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0, 1])))
      .setOutput(doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, 1, 0, 0, 0.6, 0])))
    const crouch = doc.createAnimation('x').addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(bones.get('Hips')!).setTargetPath('translation').setSampler(sampler))
    expect([...transfer(crouch, bones, to.bones)[0]!.values.slice(-3)][1]).toBeCloseTo(0.9, 5)
  })
})
