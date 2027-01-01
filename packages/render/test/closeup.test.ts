import { expect, test } from 'vitest'
import { Bone, BoxGeometry, Float32BufferAttribute, Group, Mesh, PerspectiveCamera, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three/webgpu'
import { aimAtAll, pointsOf } from '../src/closeup.ts'

/** Left, right, bottom and top of all points in the picture, whose edges are at -1 and 1. */
function edges(camera: PerspectiveCamera, points: readonly Vector3[]) {
  const at = points.map((it) => it.clone().project(camera))
  const [x, y] = [at.map((it) => it.x), at.map((it) => it.y)]
  return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)] as const
}

test('an animal that is long towards the camera is not cut off, and lies in the middle', () => {
  // As long as a dog: the muzzle is much nearer to the camera than the tail.
  const dog = new Mesh(new BoxGeometry(0.4, 0.9, 2.2).translate(0, 0.45, 0.3))
  dog.rotation.y = 0.4
  const points = pointsOf(new Group().add(dog))
  const camera = new PerspectiveCamera(26, 1, 0.05, 80)
  for (const from of [new Vector3(0, 0.12, 1), new Vector3(0.75, 0.62, 1)]) {
    aimAtAll(camera, points, from, 0.9)
    const [left, right, bottom, top] = edges(camera, points)
    expect(Math.max(right, top, -left, -bottom)).toBeCloseTo(0.9, 3)
    expect(left + right).toBeCloseTo(0, 2)
    expect(bottom + top).toBeCloseTo(0, 2)
  }
})
test('of somebody with a head only what moves with it can be asked for, in the pose they have', () => {
  const [body, head, ears] = [new Bone(), new Bone(), new Bone()]
  head.name = 'head'
  body.add(head.add(ears))
  const shape = new BoxGeometry(1, 1, 1, 1, 2, 1)
  const high = Array.from({ length: shape.getAttribute('position').count }, (_, i) => shape.getAttribute('position').getY(i) > 0.4)
  shape.setAttribute('skinIndex', new Uint16BufferAttribute(high.flatMap((it, i) => [it ? 1 + (i % 2) : 0, 0, 0, 0]), 4))
  shape.setAttribute('skinWeight', new Float32BufferAttribute(high.flatMap(() => [1, 0, 0, 0]), 4))
  const mesh = new SkinnedMesh(shape)
  mesh.add(body)
  mesh.bind(new Skeleton([body, head, ears]))
  head.position.y = 2
  const found = pointsOf(new Group().add(mesh), true)
  expect(found).toHaveLength(high.filter(Boolean).length)
  for (const it of found) expect(it.y).toBeCloseTo(2.5)
  expect(pointsOf(new Group().add(new Mesh(shape)), true)).toEqual([])
})
