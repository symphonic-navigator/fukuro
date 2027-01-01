import { Bone, Group, Mesh, CylinderGeometry, Vector3 } from 'three/webgpu'
import { expect, test } from 'vitest'
import { Actor } from '../src/actors.ts'
import { Catalog, Serpent, serpentFigure, type ActorView, type FigureAsset } from '../src/index.ts'

const LENGTH = 2.6
const DISTANCES = Array.from({ length: 53 }, (_, i) => (i * LENGTH) / 52)
/** A snake with somebody who walks it about. */
function walked() {
  const snake = new Serpent(LENGTH)
  const at = { x: 0, y: 0, z: 0, yaw: 0 }
  const rest = (pictures: number, more = {}) => { for (let i = 0; i < pictures; i++) snake.go({ ...at, moves: false, seconds: 1 / 30, ...more }) }
  /** Nobody turns within one picture. */
  const walk = (squares: number, yaw = 0) => { for (let i = 0; i < squares * 10; i++) { at.yaw += (yaw - at.yaw) * 0.25; at.x += Math.sin(at.yaw) / 10; at.z += Math.cos(at.yaw) / 10; snake.go({ ...at, moves: true, seconds: 1 / 30 }) } }
  const spots = () => snake.spots(DISTANCES)
  const far = () => Math.max(...spots().map(({ x, z }) => Math.hypot(x - at.x, z - at.z)))
  return { snake, at, rest, walk, spots, far }
}
const long = (spots: { x: number; y: number; z: number }[]) => spots.slice(1).reduce((sum, it, i) => sum + Math.hypot(it.x - spots[i]!.x, it.y - spots[i]!.y, it.z - spots[i]!.z), 0)

test('whoever stands lies in a coil on one square, with the head up', () => {
  const { snake, rest, spots, far } = walked()
  rest(3)
  expect(snake.settled).toBe(true)
  expect(far()).toBeLessThan(0.5)
  expect(spots()[0]!.y).toBeGreaterThan(0.35)
})
test('it gets long when it goes, and coils up again where it stops', () => {
  const { snake, at, rest, walk, spots, far } = walked()
  rest(1)
  walk(4)
  expect(snake.settled).toBe(false)
  expect(at.z - spots().at(-1)!.z).toBeGreaterThan(1.6)
  expect(Math.max(...spots().map(({ y }) => y))).toBeLessThan(0.01)
  rest(2)
  expect(far()).toBeGreaterThan(1)
  rest(40)
  expect(snake.settled).toBe(true)
  expect(far()).toBeLessThan(0.5)
})
test('it swings to both sides, and every part goes where the one before it was', () => {
  const { rest, walk, spots } = walked()
  rest(1)
  walk(5)
  const before = spots()
  expect(Math.max(...before.map(({ x }) => x))).toBeGreaterThan(0.09)
  expect(Math.min(...before.map(({ x }) => x))).toBeLessThan(-0.09)
  walk(0.3)
  // The rear half lies on the line that was there already.
  for (const it of spots().slice(26, 48)) expect(Math.min(...before.map(({ x, z }) => Math.hypot(x - it.x, z - it.z)))).toBeLessThan(0.04)
})
test('it keeps its length, and nothing of it jumps', () => {
  const { snake, rest, walk, spots } = walked()
  rest(3)
  let old = spots()
  const look = () => {
    const now = spots()
    // Out of the coil the neck is pulled along, and that is the quickest of all.
    expect(Math.max(...now.map((it, i) => Math.hypot(it.x - old[i]!.x, it.y - old[i]!.y, it.z - old[i]!.z)))).toBeLessThan(0.3)
    expect(long(now)).toBeGreaterThan(LENGTH * 0.92)
    expect(long(now)).toBeLessThan(LENGTH * 1.06)
    old = now
  }
  for (let i = 0; i < 30; i++) { walk(0.1, i > 15 ? 1.2 : 0); look() }
  for (let i = 0; i < 12; i++) { rest(1); look() }
  // Called away while it still winds up.
  for (let i = 0; i < 20; i++) { walk(0.1, -1); look() }
  for (let i = 0; i < 50; i++) { rest(1); look() }
  expect(snake.settled).toBe(true)
})
test('it can strike before it lies in its coil', () => {
  const { at, rest, walk, spots } = walked()
  rest(1)
  walk(4)
  rest(6, { strikes: true, reach: 1 })
  expect(spots()[0]!.z - at.z).toBeGreaterThan(0.7)
  expect(spots()[0]!.y).toBeGreaterThan(0.2)
})
test('whoever is set down elsewhere leaves no line across the map', () => {
  const { at, rest, walk, far } = walked()
  rest(1)
  walk(3)
  at.x += 20
  rest(1)
  expect(far()).toBeLessThan(0.5)
})

/** A straight body with a few bones, two units long. */
function straight(): Group {
  const body = new Group()
  for (const [name, z] of [['Head', -0.2], ...Array.from({ length: 12 }, (_, i) => [`Spine${i}`, -0.35 - i * 0.14])] as [string, number][]) body.add(Object.assign(new Bone(), { name }).translateZ(z))
  body.add(new Mesh(new CylinderGeometry(0.05, 0.05, 2).rotateX(Math.PI / 2).translate(0, 0, -1)))
  return body
}
const asset: FigureAsset = { id: 'figure.eel', name: 'Eel', group: 'figure', build: () => serpentFigure(straight(), { length: 2 }) }
const view: ActorView = { id: 'eel', label: '', look: { asset: 'figure.eel' }, space: 1, at: { x: 0, y: 0 }, posture: 'standing', facing: 0 }

test('a dead one is not laid on its side: its head sinks by itself', () => {
  const actor = new Actor(view, new Catalog([asset]))
  const head = actor.figure.object.getObjectByName('Head')!
  const high = () => { actor.object.updateMatrixWorld(true); return head.getWorldPosition(new Vector3()).y }
  for (let i = 0; i < 5; i++) actor.update(1 / 30, i / 30)
  expect(high()).toBeGreaterThan(0.25)
  actor.apply({ ...view, posture: 'dead' })
  for (let i = 0; i < 60; i++) actor.update(1 / 30, 1)
  expect(actor.body.rotation.z).toBe(0)
  expect(actor.body.position.y).toBe(0)
  expect(high()).toBeLessThan(0.2)
})
test('its shadow is drawn anew until it lies still', () => {
  const actor = new Actor(view, new Catalog([asset]))
  let now = 0
  const go = (pictures: number, pace: number | null) => { actor.pace = pace; for (let i = 0; i < pictures; i++) { now += 1 / 30; if (pace) actor.object.position.z += pace / 30; actor.update(1 / 30, now) } }
  go(5, null)
  expect(actor.moving).toBe(false)
  go(30, 3)
  go(3, null)
  expect(actor.moving).toBe(true)
  go(60, null)
  expect(actor.moving).toBe(false)
})
test('a body without the bones it needs says so', () => {
  expect(() => serpentFigure(new Group(), { length: 1 })).toThrow('Spine0')
})
