import { Box3, Mesh, SkinnedMesh, Vector3, type Object3D } from 'three/webgpu'
import { expect, test } from 'vitest'
import { Catalog, type PoseName } from '@fukuro/render'
import { BASE_ASSETS } from '../src/index.ts'

const catalog = new Catalog(BASE_ASSETS)
const count = (object: Object3D) => { let n = 0; object.traverse((c) => { if (c instanceof Mesh) n++ }); return n }

test.each(catalog.list('prop', 'light', 'tree').map((a) => [a.id]))('%s stands on the floor, is as tall as it says and cheap to draw', (id) => {
  const asset = catalog.get(id, 'prop', 'light', 'tree')!
  const object = asset.build()
  const box = new Box3().setFromObject(object)
  expect(box.min.y).toBeGreaterThan(-0.35)
  expect(box.max.y).toBeGreaterThan(0)
  expect(Math.abs(box.max.y - asset.height)).toBeLessThan(0.45)
  expect(count(object)).toBeLessThanOrEqual(5)
})
test.each(catalog.list('wall', 'door').map((a) => [a.id]))('%s fills the length it is asked for', (id) => {
  const size = new Box3().setFromObject(catalog.get(id, 'wall', 'door')!.build(4, 1)).getSize(new Vector3())
  expect(size.x).toBeGreaterThan(3.7)
  expect(size.x).toBeLessThan(4.5)
})
const POSES: PoseName[] = ['idle', 'walk', 'swing', 'shoot', 'bite', 'cast', 'hurt', 'dodge', 'talk']
test.each(catalog.list('figure').map((a) => [a.id]))('%s is one mesh and moves in every pose', (id) => {
  const figure = catalog.get(id, 'figure')!.build({ asset: id })
  expect(count(figure.object)).toBe(1)
  let skin!: SkinnedMesh
  figure.object.traverse((c) => { if (c instanceof SkinnedMesh) skin = c })
  const joints = () => { figure.object.updateMatrixWorld(true); return skin.skeleton.bones.flatMap((b) => b.matrixWorld.toArray()) }
  figure.pose('idle', 0)
  const rest = joints()
  for (const pose of POSES) {
    figure.pose(pose, 0.4)
    const now = joints()
    expect(now.every(Number.isFinite)).toBe(true)
    if (pose !== 'idle') expect(now, pose).not.toEqual(rest)
  }
})
