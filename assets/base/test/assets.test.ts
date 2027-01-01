import { Box3, Mesh, SkinnedMesh, Vector3, type Object3D } from 'three/webgpu'
import { expect, test } from 'vitest'
import { Catalog, type PoseName } from '@fukuro/render'
import { BASE_ASSETS, stoneProp } from '../src/index.ts'

const catalog = new Catalog(BASE_ASSETS)
test('everything that can be put down has words to find it by', () => {
  expect(catalog.list('prop', 'light', 'tree').filter((asset) => !asset.tags?.length).map((asset) => asset.id)).toEqual([])
})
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

test.each(catalog.list('stairs').map((a) => [a.id]))('%s goes up as high as it is asked for, in the direction it is asked for', (id) => {
  const object = catalog.get(id, 'stairs')!.build(4, 1.5, 2)
  const box = new Box3().setFromObject(object)
  expect(box.min.y).toBeGreaterThan(-0.01)
  expect(box.max.y).toBeGreaterThan(1.8)
  expect(box.max.y).toBeLessThan(2.6)
  expect(count(object)).toBeLessThanOrEqual(3)
})
test.each(catalog.list('deck').map((a) => [a.id]))('%s has its upper side at 0', (id) => {
  const size = new Box3().setFromObject(catalog.get(id, 'deck')!.build([6, 3], 0.2, 2))
  expect(size.max.y).toBeCloseTo(0)
  expect(size.getSize(new Vector3()).x).toBeCloseTo(6)
})
test.each(['door.oak', 'door.hatch', 'prop.lever'])('%s has something that moves', (id) => {
  const asset = catalog.get(id, 'door', 'thing')!
  const object = 'height' in asset ? asset.build() : asset.build(1.2, 0.4)
  let moving = 0
  object.traverse((c) => { if (c.userData['swing']) moving++ })
  expect(moving).toBe(1)
})
test('a game makes stones of its own, and only what one stumbles over is in the way', () => {
  const large = stoneProp({ id: 'prop.omen', name: 'Omen', stones: [{ kind: 'basalt', seed: 1, size: 0.4, tall: 3 }, { seed: 2, size: 0.1, at: [1.2, 0] }] })
  expect(large.height).toBeCloseTo(1.2)
  expect(large.footprint).toMatchObject({ blocks: 'movement', round: true })
  expect(large.footprint.x).toBeLessThan(0.41)
  expect(count(large.build())).toBe(1)
  expect(stoneProp({ id: 'prop.grit', name: 'Grit', stones: [{ seed: 2, size: 0.1 }] }).footprint.blocks).toBe('none')
})
