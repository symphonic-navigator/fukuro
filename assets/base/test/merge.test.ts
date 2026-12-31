import { Box3, BoxGeometry, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3, type Object3D } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { swinging } from '@fukuro/render'
import { mergeByMaterial } from '../src/merge.ts'
import { PROPS } from '../src/props.ts'

const swings = (object: Object3D): Object3D[] => {
  const found: Object3D[] = []
  object.traverse((child) => { if (child.userData['swing']) found.push(child) })
  return found
}
const heightOf = (object: Object3D): number => new Box3().setFromObject(object, true).max.y

describe('merging the parts of a thing', () => {
  it('keeps what turns apart, with its hinge where it was', () => {
    const material = new MeshBasicMaterial()
    const block = (x: number) => { const mesh = new Mesh(new BoxGeometry(1, 1, 1), material); mesh.position.x = x; return mesh }
    const leaf = swinging(new Group().add(block(0.5), block(1.5)), 'y', 90)
    leaf.position.set(2, 0, 0)
    const merged = mergeByMaterial(new Group().add(block(0), block(1), leaf))
    const box = () => new Box3().setFromObject(merged, true)
    expect(swings(merged)).toHaveLength(1)
    expect(swings(merged)[0]!.position.x).toBe(2)
    expect(box().max.x).toBeCloseTo(4)
    let meshes = 0
    merged.traverse((child) => { if (child instanceof Mesh) meshes++ })
    expect(meshes).toBe(2)
    swings(merged)[0]!.rotation.y = Math.PI / 2
    expect(box().max.x).toBeCloseTo(2.5)
    expect(box().min.z).toBeCloseTo(-2)
  })

  it('the lid of a chest goes up when it is opened', () => {
    const chest = PROPS.find((it) => it.id === 'prop.chest')!.build()
    const [lid, ...others] = swings(chest)
    expect(others).toEqual([])
    const shut = heightOf(chest)
    const { axis, open } = lid!.userData['swing'] as { axis: 'x' | 'y' | 'z'; open: number }
    lid!.rotation[axis] = open
    expect(heightOf(chest)).toBeGreaterThan(shut + 0.15)
  })

  it('an open chest is hollow, right to its corners', () => {
    const chest = PROPS.find((it) => it.id === 'prop.chest')!.build()
    const [lid] = swings(chest)
    const { axis, open } = lid!.userData['swing'] as { axis: 'x' | 'y' | 'z'; open: number }
    lid!.rotation[axis] = open
    chest.updateMatrixWorld(true)
    const under = (x: number, z: number) => new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0)).intersectObject(chest, true)[0]!.point.y
    for (const x of [-0.28, 0, 0.28]) for (const z of [-0.1, 0, 0.17]) expect(under(x, z)).toBeLessThan(0.1)
    expect(under(0, 0.22)).toBeGreaterThan(0.3)
  })
})
