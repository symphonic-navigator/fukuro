import { Bone, BoxGeometry, Float32BufferAttribute, Group, MeshBasicMaterial, PerspectiveCamera, Quaternion, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three/webgpu'
import { expect, test } from 'vitest'
import { aimAtFace, headOf, holdHead, windowOf } from '../src/face.ts'

test('a square of the photo fills its place from top to bottom', () => {
  // The photo is 5 wide and 7 high. A square of 0.8 of its width is 4 by 4.
  const frame = { x: 0.1, y: 0.1, side: 0.8 }
  expect(windowOf({ frame, aspect: 1 })).toEqual({ x: 0.5, y: expect.closeTo(0.7), wide: 4, high: 4 })
  // A narrower place loses the same on both sides, and nothing above or below.
  expect(windowOf({ frame, aspect: 0.5 })).toEqual({ x: 1.5, y: expect.closeTo(0.7), wide: 2, high: 4 })
  expect(windowOf({ frame: null, aspect: 5 / 7 })).toEqual({ x: expect.closeTo(0), y: 0, wide: expect.closeTo(5), high: 7 })
})
test('whatever the pose does with the head, it looks where the photo wants it', () => {
  const [stand, neck, bone] = [new Group(), new Bone(), new Bone()]
  Object.assign(neck, { name: 'neck' })
  bone.position.set(0, 0.1, 0)
  neck.position.set(0, 1.5, 0)
  stand.add(neck.add(bone))
  const head = { bone, high: 0.22, rest: new Quaternion() }
  const looks = () => new Vector3(0, 0, 1).applyQuaternion(bone.getWorldQuaternion(new Quaternion()))
  bone.rotation.set(0.4, -0.7, 0.2)
  neck.rotation.set(0.1, 0.3, 0)
  const at = holdHead(stand, head, 0, 0)
  expect(looks().toArray()).toEqual([0, 0, 1].map((n) => expect.closeTo(n)))
  expect(at.size).toBeCloseTo(0.22)
  // 30 degrees to the right of the picture, and 10 down.
  holdHead(stand, head, 30, 10)
  const [x, y, z] = looks().toArray()
  expect([(Math.atan2(x, z) * 180) / Math.PI, (Math.asin(-y) * 180) / Math.PI]).toEqual([expect.closeTo(30), expect.closeTo(10)])
})
test('the camera gives back how much of the world its part of the photo is high', () => {
  const [camera, at] = [new PerspectiveCamera(18, 1, 0.05, 60), { middle: new Vector3(0, 1.6, 0), size: 0.21 }]
  const all = aimAtFace(camera, at, { tilt: 0, zoom: 1 })
  expect(aimAtFace(camera, at, { tilt: 0, zoom: 2 })).toBeCloseTo(all / 2)
  expect(aimAtFace(camera, at, { tilt: 0, zoom: 1 }, { frame: { x: 0.07, y: 0.045, side: 0.86 }, aspect: 1 })).toBeCloseTo((all * 0.86 * 5) / 7)
})
test('a mesh called head tells how high a head is, before the body and before hair', () => {
  const part = (name: string, top: number) => {
    const bone = new Bone()
    bone.name = 'Head'
    bone.position.y = 1.5
    bone.updateMatrixWorld()
    const geometry = new BoxGeometry(0.2, top, 0.2).translate(0, top / 2, 0)
    const { count } = geometry.getAttribute('position')
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(new Uint16Array(count * 4), 4))
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(Array.from({ length: count * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4))
    const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial())
    mesh.name = name
    mesh.bind(new Skeleton([bone]))
    return mesh
  }
  const [hair, body, head] = [part('hair', 1.9), part('body', 1.55), part('head', 1.75)]
  const high = (...parts: SkinnedMesh[]) => headOf(new Group().add(...parts))?.high
  expect(high(hair, body)).toBeCloseTo(0.05)
  expect(high(hair, body, head)).toBeCloseTo(0.25)
  expect(high(hair, head, body)).toBeCloseTo(0.25)
  expect(high()).toBeUndefined()
})
