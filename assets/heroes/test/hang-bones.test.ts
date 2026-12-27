// Loose bones hang on each other, and still go where they went.
import { describe, expect, it } from 'vitest'
import { Document, type Node as Bone } from '@gltf-transform/core'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { hangBones } from '../tools/hang-bones.ts'

type Place = [number, number, number]
type Turn = [number, number, number, number]
const tilt = (degrees: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (degrees * Math.PI) / 180)
/** A spine that leans to the side by 90 degrees, and an arm that was baked to go along with it, though it hangs on nothing. */
function heap() {
  const doc = new Document()
  const buffer = doc.createBuffer()
  const node = (name: string, at: Place) => doc.createNode(name).setTranslation(at)
  const [spine, arm, hand] = [node('spine', [0, 1, 0]), node('arm', [0, 2, 0]), node('hand', [0, 0.5, 0])]
  arm.addChild(hand)
  const rig = doc.createNode('rig').addChild(spine).addChild(arm)
  doc.createScene().addChild(rig)
  doc.createSkin().addJoint(spine).addJoint(arm).addJoint(hand)
  const clip = doc.createAnimation('lean')
  const input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0, 1])).setBuffer(buffer)
  const track = (bone: Bone, path: 'rotation' | 'translation', values: number[]) => {
    const output = doc.createAccessor().setType(path === 'rotation' ? 'VEC4' : 'VEC3').setArray(new Float32Array(values)).setBuffer(buffer)
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(output)
    clip.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(bone).setTargetPath(path).setSampler(sampler))
  }
  track(spine, 'rotation', [0, 0, 0, 1, ...tilt(90).toArray()])
  track(arm, 'rotation', [0, 0, 0, 1, ...tilt(90).toArray()])
  track(arm, 'translation', [0, 2, 0, -1, 1, 0])
  return { doc, spine, arm, hand, clip }
}
describe('loose bones', () => {
  it('hang where one says, and stand as they stood', () => {
    const { doc, spine, arm, hand } = heap()
    hangBones(doc, 'spine', { arm: 'spine' })
    expect(arm.getParentNode()).toBe(spine)
    expect(arm.getTranslation()).toEqual([0, 1, 0])
    expect(hand.getWorldTranslation()).toEqual([0, 2.5, 0])
  })
  it('go along with what they hang on, so that their clips only turn them', () => {
    const { doc, spine, arm, clip } = heap()
    hangBones(doc, 'spine', { '*': 'spine' })
    const end = (bone: Bone) => {
      const channels = clip.listChannels().filter((it) => it.getTargetNode() === bone)
      expect(channels.map((it) => it.getTargetPath())).toEqual(['rotation'])
      return new Quaternion(...(channels[0]!.getSampler()!.getOutput()!.getElement(1, []) as Turn))
    }
    const at = new Matrix4().compose(new Vector3(0, 1, 0), end(spine), new Vector3(1, 1, 1)).multiply(new Matrix4().compose(new Vector3(...arm.getTranslation()), end(arm), new Vector3(1, 1, 1)))
    const place = new Vector3().setFromMatrixPosition(at)
    expect(place.x).toBeCloseTo(-1)
    expect(place.y).toBeCloseTo(1)
  })
  it('have to know where they belong', () => {
    expect(() => hangBones(heap().doc, 'spine', {})).toThrow('"arm" hangs on nothing')
    expect(() => hangBones(heap().doc, 'spine', { arm: 'hand' })).toThrow('hangs on itself')
    expect(() => hangBones(heap().doc, 'back', {})).toThrow('there is no bone "back"')
  })
})
