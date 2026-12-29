import { expect, test } from 'vitest'
import { Mesh, type Object3D } from 'three/webgpu'
import { shownDepth } from '../src/index.ts'
import { ORDER } from '../src/hollows.ts'
import { GroundSheets } from '../src/grounds.ts'

const parts = (it: GroundSheets) => it.object.children.filter((child: Object3D): child is Mesh => child instanceof Mesh)
const four = (x: number, y: number) => [`${x},${y}`, `${x + 1},${y}`, `${x},${y + 1}`, `${x + 1},${y + 1}`]
const dug = (views: { look: string; feet?: number; squares: string[] }[]) => {
  const it = new GroundSheets()
  it.onProblem = (text) => { throw new Error(text) }
  it.setSize([12, 12], null, 'high')
  it.set(views, {})
  it.update(1)
  return it
}
test('a hole is an edge, an inside and a lid, and the inside is drawn before the ground and the lid after it', () => {
  const orders = (look: string) => parts(dug([{ look, feet: 30, squares: four(2, 2) }])).map((m) => m.renderOrder).sort((a, b) => a - b)
  expect(orders('pit')).toEqual([ORDER.inside, ORDER.lid, 0.5])
  expect(orders('spiked-pit')).toEqual([ORDER.inside, ORDER.inside, ORDER.lid, 0.5])
  expect(ORDER.inside).toBeLessThan(ORDER.down)
  expect(ORDER.down).toBeLessThan(ORDER.lid)
  expect(ORDER.lid).toBeLessThan(0)
})
test('it is as deep as the rules say, up to where one would see nobody any more', () => {
  const bottom = (feet: number) => { const [inside] = parts(dug([{ look: 'acid-pit', feet, squares: four(2, 2) }])).filter((m) => m.renderOrder === ORDER.inside); inside!.geometry.computeBoundingBox(); return inside!.geometry.boundingBox!.min.y }
  // A square is 5 feet. Rough walls reach a little further down.
  expect(Math.abs(bottom(5) + 1)).toBeLessThan(0.1)
  expect(bottom(100)).toBe(bottom(50))
  expect([shownDepth(5), shownDepth(100)]).toEqual([5, 7])
})
test('two holes side by side keep a wall between them, and what closes is gone', () => {
  const it = dug([{ look: 'pit', feet: 10, squares: four(2, 2) }, { look: 'pit', feet: 10, squares: four(4, 2) }])
  expect(parts(it)).toHaveLength(6)
  let shapes = 0
  it.onShape = () => { shapes++ }
  it.set([], {})
  it.update(0.1)
  expect(parts(it), 'it closes').toHaveLength(6)
  it.update(1)
  expect(parts(it)).toHaveLength(0)
  expect(shapes, 'and its shadow goes with it').toBeGreaterThan(0)
})
