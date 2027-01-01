import { Group, MeshBasicMaterial, PerspectiveCamera, PointLight, Texture, Vector3 } from 'three/webgpu'
import { expect, test, vi } from 'vitest'
import { Catalog, type LandAsset, type LandScape } from '../src/catalog.ts'
import { edgeLine } from '../src/edge.ts'
import { leftOver } from '../src/joined.ts'

const [heard, dispose, setParts] = [vi.fn(), vi.fn(), vi.fn()]
const hill: LandAsset = {
  id: 'land.hill', name: 'A hill', group: 'land', size: [10, 8], anywhere: true, parts: { gate: ['closed', 'open'] },
  blocks: (x) => (x < 1 ? 'sight' : 'none'), rough: (_, y) => y > 7, height: (x) => x / 10,
  glow: (x, y) => ({ light: [x, y, 0], from: [1, 0, 0] }), lamps: [{ at: [2, 3], info: { color: '#fff', intensity: 1, distance: 5, height: 2, flicker: 0 } }],
  build: (_quality, at) => ({
    object: new Group(), dispose, setParts,
    update: (_now, camera, lamps, people) => { heard(at, camera.position.toArray(), camera.getWorldDirection(new Vector3()).z, lamps.map((l) => [...l.position.toArray(), l.intensity]), people) },
  }),
}
const catalog = new Catalog([hill, { id: 'floor.moss', name: 'Moss', group: 'floor', build: () => new MeshBasicMaterial() }])
const id = (land: string) => `joined ${JSON.stringify({ floor: 'floor.moss', size: [30, 12], regions: [{ at: [0, 0], size: [12, 12], floor: 'floor.moss' }, { at: [20, 2], size: [10, 8], floor: 'floor.moss', land }] })}`

test('each place asks the landscape that lies there', () => {
  const land = catalog.land(id('land.hill'))!
  expect(catalog.land(id('land.hill'))).toBe(land)
  expect([land.blocks(20.5, 5), land.blocks(22, 5), land.blocks(0.5, 5), land.blocks(15, 5)]).toEqual(['sight', 'none', 'none', 'none'])
  expect([land.rough(25, 9.5), land.rough(25, 5), land.height(25, 5), land.height(25, 11)]).toEqual([true, false, 0.5, 0])
  expect(land.glow!(25, 5).light).toEqual([5, 3, 0])
  expect(land.lamps!.map((lamp) => lamp.at)).toEqual([[22, 5]])
  expect(land.parts).toEqual({ gate: ['closed', 'open'] })
  expect(catalog.land(id('land.nowhere'))).toBeUndefined()
})
test('a landscape hears everything as if it lay alone in the world', () => {
  const scape = catalog.land(id('land.hill'))!.build('high')
  const [camera, lamp] = [new PerspectiveCamera(), new PointLight('#fff', 7)]
  camera.position.set(25, 9, 12)
  camera.lookAt(25, 0, 2)
  camera.updateMatrixWorld()
  lamp.position.set(21, 2, 3)
  scape.update(1, camera, [lamp], [{ x: 24, y: 6, height: 1 }])
  const [at, eye, ahead, lamps, people] = heard.mock.lastCall!
  expect([at, eye, lamps, people]).toEqual([[20, 2], [5, 9, 10], [[1, 2, 1, 7]], [{ x: 4, y: 4, height: 1 }]])
  expect(ahead).toBeLessThan(-0.5)
  expect(camera.position.x).toBe(25)
  expect(scape.object.children.map((child) => child.position.toArray())).toContainEqual([20, 0, 2])
  scape.setParts!({ gate: 'open', other: 'x' })
  expect(setParts).toHaveBeenLastCalledWith({ gate: 'open' })
  scape.dispose()
  expect(dispose).toHaveBeenCalledOnce()
})
test('what lies between the regions gets the floor of the scene', () => {
  const area = (rects: { size: [number, number] }[]) => rects.reduce((sum, { size: [w, h] }) => sum + w * h, 0)
  expect(area(leftOver([30, 12], [{ at: [0, 0], size: [12, 12] }, { at: [20, 2], size: [10, 8] }]))).toBe(30 * 12 - 144 - 80)
  expect(leftOver([20, 10], [{ at: [0, 0], size: [10, 10] }, { at: [10, 0], size: [10, 10] }])).toEqual([])
})
test('a line runs around the edge, on the ground', () => {
  const { geometry } = edgeLine([10, 8], (x) => x / 10)
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  expect([min.x, max.x, min.z, max.z].map((n) => Math.abs(Math.round(n)))).toEqual([0, 10, 0, 8])
  expect(max.y).toBeCloseTo(1.04, 1)
})
test('one place with a sky of its own lends it to all, also when the picture comes later', () => {
  const scape: LandScape = { object: new Group(), update() {}, dispose() {} }
  const both = new Catalog([{ ...hill, build: () => scape }, { id: 'floor.moss', name: 'Moss', group: 'floor', build: () => new MeshBasicMaterial() }]).land(id('land.hill'))!.build('high')
  expect(both.around).toBeUndefined()
  scape.around = { picture: new Texture(), level: 0.8 }
  expect(both.around).toBe(scape.around)
})
test('files that one place still fetches are counted for all', () => {
  const fetching: LandScape = { object: new Group(), files: () => ({ all: 3, coming: 2 }), update() {}, dispose() {} }
  const lands = [{ ...hill, build: () => fetching }, { ...hill, id: 'land.bare' }, { id: 'floor.moss', name: 'Moss', group: 'floor' as const, build: () => new MeshBasicMaterial() }]
  const both = (one: string, two: string) => new Catalog(lands).land(`joined ${JSON.stringify({ floor: 'floor.moss', size: [30, 12], regions: [{ at: [0, 0], size: [10, 8], floor: 'floor.moss', land: one }, { at: [20, 2], size: [10, 8], floor: 'floor.moss', land: two }] })}`)!.build('high')
  expect(both('land.hill', 'land.bare').files!()).toEqual({ all: 3, coming: 2 })
  expect(both('land.hill', 'land.hill').files!()).toEqual({ all: 6, coming: 4 })
})
