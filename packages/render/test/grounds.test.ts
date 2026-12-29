import { expect, test } from 'vitest'
import { InstancedBufferGeometry, Mesh, type Object3D } from 'three/webgpu'
import { vec3 } from 'three/tsl'
import { GROUND_PAINTS } from '../src/index.ts'
import { GroundSheets } from '../src/grounds.ts'

const meshes = (it: GroundSheets) => it.object.children.filter((child: Object3D): child is Mesh => child instanceof Mesh)
const sheets = (size: [number, number] = [10, 8]) => { const it = new GroundSheets(); it.setSize(size, null, 'high'); return it }
test('nothing on the ground is nothing to draw, and what is gone goes', () => {
  const it = sheets()
  expect(meshes(it)).toHaveLength(0)
  it.set([{ look: 'water', color: '#1d5a72', squares: ['2,2', '3,2'] }], {})
  it.update(1)
  expect(meshes(it)).toHaveLength(1)
  // Two squares, and six around them for the frayed edge. Two triangles each.
  expect(meshes(it)[0]!.geometry.index!.count).toBe(8 * 6)
  it.set([], {})
  it.update(0.1)
  expect(meshes(it), 'it fades').toHaveLength(1)
  it.update(1)
  expect(meshes(it)).toHaveLength(0)
})
test('fire has flames, more of them on better graphics, and a limit', () => {
  const flames = (quality: 'low' | 'high', squares: string[]) => {
    const it = new GroundSheets()
    it.setSize([60, 60], null, quality)
    it.set([{ look: 'fire', color: '#000000', squares }], {})
    it.update(1)
    return meshes(it).flatMap(({ geometry }) => (geometry instanceof InstancedBufferGeometry ? [geometry.instanceCount] : []))
  }
  expect([flames('low', ['1,1', '2,1']), flames('high', ['1,1', '2,1'])]).toEqual([[2], [6]])
  const all = Array.from({ length: 3600 }, (_, i) => `${i % 60},${Math.floor(i / 60)}`)
  expect(flames('high', all)[0]).toBeLessThanOrEqual(700)
})
test('a ground without a color takes that of its paint, and flames burn in the color of their ground', () => {
  const it = sheets()
  it.set([{ look: 'fire', squares: ['1,1'] }, { look: 'fire', color: '#ff9e30', squares: ['2,1'] }], {})
  expect(meshes(it), 'one floor and its flames').toHaveLength(2)
  it.set([{ look: 'fire', squares: ['1,1'] }, { look: 'fire', color: '#ffe9b0', squares: ['2,1'] }], {})
  expect(meshes(it)).toHaveLength(4)
})
test('one patch in two colors is two sheets, a sign lies over what it marks, and floors do not mix', () => {
  const it = sheets()
  it.set([{ look: 'water', color: '#1d5a72', squares: ['2,2'] }, { look: 'water', color: '#000000', sign: { look: 'film', color: '#ffffff' }, squares: ['5,5', '5,5,1'] }], { '5,5,1': 10 })
  expect(meshes(it)).toHaveLength(5)
  const high = meshes(it).filter(({ geometry }) => { geometry.computeBoundingBox(); return geometry.boundingBox!.min.y > 1 })
  expect(high).toHaveLength(2)
})
test('a paint of a game takes the place of ours, a wrong one is said, and an unknown one is a smear', () => {
  const it = sheets()
  const said: string[] = []
  it.onProblem = (text) => said.push(text)
  let asked = 0
  it.setPaints([{ name: 'water', doc: '', paint: ({ cover }) => { asked++; return { color: vec3(1, 0, 0), opacity: cover } } }, { name: 'bad', doc: '', paint: () => { throw new Error('no') } }])
  it.set([{ look: 'water', color: '#1d5a72', squares: ['2,2'] }, { look: 'bad', color: '#1d5a72', squares: ['3,2'] }, { look: 'nobody', color: '#1d5a72', squares: ['4,2'] }], {})
  expect([asked, said, meshes(it).length]).toEqual([1, ['the ground look "bad": no'], 2])
})
test('every paint builds, and says what it is', () => {
  const it = sheets()
  it.onProblem = (text) => { throw new Error(text) }
  it.set(GROUND_PAINTS.map(({ name }, i) => ({ look: name, color: '#808080', squares: [`${i % 8},${1 + Math.floor(i / 8)}`] })), {})
  expect(GROUND_PAINTS.every(({ doc }) => doc.endsWith('.'))).toBe(true)
})
