import { BackSide, FrontSide, Mesh, PerspectiveCamera, Vector3, type Material, type MeshBasicNodeMaterial } from 'three/webgpu'
import { expect, test } from 'vitest'
import { Catalog, type Quality } from '@fukuro/render'
import { battleMap, SceneSchema } from '@fukuro/crpg'
import { BASE_ASSETS } from '../src/index.ts'
import { cutShell, frameOf, onSquares, shellGeometry } from '../src/cave/geometry.ts'
import { cutHeight, cutPlace, METERS, PLANKS, toMeters } from '../src/cave/shape.ts'

const catalog = new Catalog(BASE_ASSETS)
const cave = catalog.land('land.cave-lake')!
const [width, height] = cave.size
const scene = SceneSchema.parse({ name: 'cave', size: cave.size, land: cave.id, mood: 'cave' })
const map = battleMap(scene, catalog.footprint, catalog.land)
const closed = new Set([...map.walls, ...map.obstacles])

test('the edge of the cave is closed, so nobody walks out of it', () => {
  for (let x = 0; x < width; x++) for (const y of [0, height - 1]) expect(map.walls).toContain(`${x},${y}`)
  for (let y = 0; y < height; y++) for (const x of [0, width - 1]) expect(map.walls).toContain(`${x},${y}`)
})
test('one can walk from the shore over the jetty to the island, and all around the lake', () => {
  const reached = new Set(['20,21'])
  for (const key of reached) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = `${x + dx},${y + dy}`
      if (!closed.has(next)) reached.add(next)
    }
  }
  for (const plank of PLANKS) expect(reached).toContain(plank.join(','))
  expect(reached).toContain('13,11')
  expect(reached).toContain('26,6')
  const open = width * height - closed.size
  expect(reached.size / open).toBeGreaterThan(0.9)
})
test('one sees across the water but cannot walk on it, and wading is slow', () => {
  expect(cave.blocks(20.5, 12.5)).toBe('movement')
  expect(map.walls).not.toContain('20,12')
  expect(map.difficult.length).toBeGreaterThan(5)
  for (const plank of PLANKS) expect(map.difficult).not.toContain(plank.join(','))
})
test('the jetty is flat and above the water', () => {
  for (const [x, y] of PLANKS) expect(cave.height(x + 0.5, y + 0.5)).toBeGreaterThan(0.1)
})
test('fungi light those who stand near them', () => {
  const [near, far] = [cave.glow!(13.5, 11.2), cave.glow!(23.5, 21.5)]
  expect(Math.max(...near.light)).toBeGreaterThan(Math.max(...far.light))
  expect(Math.max(...near.light)).toBeLessThan(1.2)
  expect(new Vector3(...near.from).length()).toBeCloseTo(1)
})
test.each(['low', 'medium', 'high'] as Quality[])('it is few meshes with sound numbers at quality %s', (quality) => {
  const scape = cave.build(quality)
  let meshes = 0
  scape.object.traverse((child) => {
    if (!(child instanceof Mesh)) return
    meshes++
    for (const name of ['position', 'normal', 'glow', 'toward']) {
      const values = child.geometry.getAttribute(name)?.array as Float32Array | undefined
      if (values) expect(values.every(Number.isFinite), `${name} of mesh ${meshes}`).toBe(true)
    }
  })
  // Rock, floor and lake bed are one shell in three meshes, because floor and bed get by with a cheaper shader.
  // The rock is there twice: whole for the reflection, and without what is cut away for the picture.
  // And so is its dark outside. Of each pair only one is drawn at a time.
  expect(meshes).toBeLessThanOrEqual(18)
  scape.dispose()
})
test('from every side the shell leaves out only what is cut away anyway', () => {
  const whole = onSquares(shellGeometry())
  const [p, all] = [whole.getAttribute('position'), whole.index!.array]
  const cut = cutShell(whole)
  // The corners, the middle of each side, and the middle of the face.
  const shares = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.33, 0.33, 0.34]] as const
  for (let turn = 0; turn < 25; turn++) {
    const angle = turn * 0.61
    const kept = cut.from(Math.sin(angle), Math.cos(angle))
    expect(kept.getAttribute('position')).toBe(p)
    const index = kept.index!.array
    expect(index.length).toBeLessThan(all.length * 0.72)
    let [wrong, next] = [0, 0]
    for (let t = 0; t < all.length; t += 3) {
      const [a, b, c] = [all[t]!, all[t + 1]!, all[t + 2]!]
      if (index[next] === a && index[next + 1] === b && index[next + 2] === c) { next += 3; continue }
      for (const [u, v, w] of shares) {
        const [x, z] = toMeters(p.getX(a) * u + p.getX(b) * v + p.getX(c) * w, p.getZ(a) * u + p.getZ(b) * v + p.getZ(c) * w)
        const place = cutPlace(x, z)
        if ((p.getY(a) * u + p.getY(b) * v + p.getY(c) * w) * METERS < cutHeight(place.angle - angle, place.near, place.waves)) wrong++
      }
    }
    expect(next).toBe(index.length)
    expect(wrong, `turned by ${angle}`).toBe(0)
  }
}, 30_000)
test('the reflection shows the whole shell, the picture itself only what is left of it', () => {
  const scape = cave.build('medium')
  const camera = new PerspectiveCamera()
  const [sizes, count] = [new Set<number>(), () => scape.object.children.filter((it) => it.visible && it instanceof Mesh).reduce((sum, it) => sum + ((it as Mesh).geometry.index?.count ?? 0), 0)]
  for (let i = 0; i < 6; i++) {
    camera.position.set(19 + 20 * Math.sin(i), 20, 15 + 20 * Math.cos(i))
    camera.lookAt(19, 0, 15)
    camera.updateMatrixWorld()
    scape.update(i, camera, [], [])
    sizes.add(count())
  }
  expect(sizes.size).toBeGreaterThan(3)
  scape.dispose()
})
test('the outside of the rock is one dark colour, and costs no more than that', () => {
  const scape = cave.build('medium')
  const camera = new PerspectiveCamera()
  camera.position.set(39, 20, 15)
  camera.lookAt(19, 0, 15)
  camera.updateMatrixWorld()
  scape.update(0, camera, [], [])
  const seen = scape.object.children.filter((it): it is Mesh => it instanceof Mesh && it.visible)
  const outside = seen.filter((it) => (it.material as Material).side === BackSide)
  expect(outside).toHaveLength(1)
  expect((outside[0]!.material as MeshBasicNodeMaterial).isMeshBasicNodeMaterial).toBe(true)
  // The same corners from inside, and one material less that works out both sides.
  const inside = seen.filter((it) => it.geometry === outside[0]!.geometry && it !== outside[0])
  expect(inside).toHaveLength(1)
  expect((inside[0]!.material as Material).side).toBe(FrontSide)
  expect(outside[0]!.renderOrder).toBe(inside[0]!.renderOrder)
  expect(outside[0]!.id).toBeLessThan(inside[0]!.id)
  scape.dispose()
})
test('the reflection is drawn only where water is in the picture', () => {
  const camera = new PerspectiveCamera(40, 2, 0.1, 200)
  const look = (from: [number, number, number], to: [number, number, number]) => { camera.position.set(...from); camera.lookAt(...to); camera.updateMatrixWorld() }
  const square = [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]
  look([0, 20, 0.01], [0, 0, 0])
  const [left, top, right, bottom] = frameOf(square, camera, 0)!
  // 20 squares away the picture is 2 * 20 * tan(20 degrees) = 14.56 high and twice as wide.
  expect(right - left).toBeCloseTo(2 / 29.12, 2)
  expect(bottom - top).toBeCloseTo(2 / 14.56, 2)
  expect(left + right).toBeCloseTo(1, 2)
  // Above the middle of the picture is what lies farther away, and right is right.
  look([-6, 20, 6], [-6, 0, 4])
  const [from, above, , under] = frameOf(square, camera, 0)!
  expect(from).toBeGreaterThan(0.5)
  expect(under).toBeLessThan(0.5)
  expect(frameOf(square, camera, 0.01)![1]).toBeCloseTo(above - 0.01, 5)
  // Behind the camera, beside the picture, and all around it.
  look([0, 5, 10], [0, 5, 30])
  expect(frameOf(square, camera, 0.1)).toBeNull()
  look([40, 20, 1], [40, 0, 0])
  expect(frameOf(square, camera, 0.1)).toBeNull()
  look([0, 0.5, 0], [0, 0, 5])
  expect(frameOf(square, camera, 0)).toEqual([0, 0, 1, 1])
})
