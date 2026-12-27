import { AnimationClip, Bone, BoxGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, QuaternionKeyframeTrack, Skeleton, SkinnedMesh, Texture, Uint16BufferAttribute, Vector3, VectorKeyframeTrack } from 'three/webgpu'
import { expect, test } from 'vitest'
import { Actor } from '../src/actors.ts'
import { Catalog, clipTime, modelFigure, modelOf, type ActorView, type FigureAsset, type ModelInfo } from '../src/index.ts'

const INFO: ModelInfo = { height: 1.2, bones: { hips: 'Hips', right: 'Right', left: 'Left' }, poses: { idle: { clip: 'stand' }, swing: { clip: 'chop', from: 0.5, hit: 1.5, to: 2 } }, seconds: { swing: 0.8 } }
const about = (degrees: number) => new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (degrees * Math.PI) / 180).toArray()
/** A box of two meters with hips and two hands. The clip `chop` turns the right hand and walks away. */
function source(info = INFO, material = new MeshStandardMaterial()) {
  const scene = new Group()
  const bone = (name: string, x: number, y: number) => Object.assign(new Bone(), { name }).translateX(x).translateY(y)
  const [hips, right, left] = [bone('Hips', 0, 1), bone('Right', -0.5, 0), bone('Left', 0.5, 0)]
  hips.add(right, left)
  const box = new BoxGeometry(1, 2, 1).translate(0, 1, 0)
  const count = box.getAttribute('position').count
  box.setAttribute('skinIndex', new Uint16BufferAttribute(new Uint16Array(count * 4), 4))
  box.setAttribute('skinWeight', new Float32BufferAttribute(Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)), 4))
  const mesh = new SkinnedMesh(box, material)
  scene.add(hips, mesh)
  scene.updateMatrixWorld(true)
  mesh.bind(new Skeleton([hips, right, left]))
  const clips = [
    new AnimationClip('stand', 2, [new QuaternionKeyframeTrack('Right.quaternion', [0, 2], [...about(0), ...about(0)]), new VectorKeyframeTrack('Hips.position', [0, 2], [0, 1, 0, 0, 1, 0])]),
    new AnimationClip('chop', 2, [new QuaternionKeyframeTrack('Right.quaternion', [0, 2], [...about(0), ...about(90)]), new VectorKeyframeTrack('Hips.position', [0, 2], [0, 1, 0, 5, 0.5, 5])]),
  ]
  return modelOf(scene, clips, info)
}

test('a blow lands halfway through its pose, and standing goes round and round', () => {
  const use = { clip: 'chop', from: 0.5, hit: 1.5, to: 2 }
  expect([0, 0.25, 0.5, 0.75, 1].map((t) => clipTime(use, 3, 'swing', t))).toEqual([0.5, 1, 1.5, 1.75, 2])
  expect(clipTime({ clip: 'stand' }, 2, 'idle', 5)).toBe(1)
  expect(clipTime({ clip: 'run', rate: 2 }, 2, 'walk', 1.5)).toBe(1)
})
test('a model gets its height, and its clips move the bones', () => {
  const figure = modelFigure(source())
  expect(figure.height).toBe(1.2)
  expect(figure.object.children[0]!.scale.x).toBeCloseTo(0.6)
  expect(figure.seconds?.swing).toBe(0.8)
  figure.pose('swing', 1)
  const hand = figure.object.getObjectByName('Right')!
  expect(hand.quaternion.angleTo(new Quaternion().fromArray(about(90)))).toBeCloseTo(0)
  // The body sinks with the blow, but the stage alone moves it over the ground.
  expect(figure.object.getObjectByName('Hips')!.position.toArray()).toEqual([0, 0.5, 0])
})
test('what a figure holds follows its hand', () => {
  const sword = new Object3D()
  const figure = modelFigure(source(), { right: sword })
  figure.pose('idle', 0)
  expect(sword.position.x).toBeCloseTo(-0.3)
  expect(sword.position.y).toBeCloseTo(0.6)
})
test('a two-handed weapon is carried still while its owner walks, and glides there', () => {
  const sword = new Object3D()
  const figure = modelFigure(source({ ...INFO, carry: [0, 0, -1], poses: { ...INFO.poses, walk: { clip: 'chop' } } }), { right: sword, both: true })
  const points = () => new Vector3(0, 1, 0).applyQuaternion(sword.quaternion).z
  figure.pose('idle', 0)
  const before = points()
  figure.pose('walk', 0.01)
  expect(points()).toBeCloseTo(before)
  for (const t of [1, 1.4]) {
    figure.pose('walk', t)
    expect(points()).toBeCloseTo(-1)
  }
})
test('a staff stands upright beside its owner, except in a blow', () => {
  const staff = new Object3D()
  const figure = modelFigure(source(), { right: staff, both: true, stands: true })
  const up = () => new Vector3(0, 1, 0).applyQuaternion(staff.quaternion).y
  for (const pose of ['idle', 'walk', 'talk'] as const) {
    figure.pose(pose, 3)
    expect(up()).toBeGreaterThan(0.95)
  }
  figure.pose('swing', 0)
  figure.pose('swing', 1)
  expect(up()).toBeLessThan(0.9)
})
test('from one pose to the next the bones glide', () => {
  const figure = modelFigure(source())
  const hand = figure.object.getObjectByName('Right')!
  figure.pose('swing', 1)
  figure.pose('idle', 7)
  expect(hand.quaternion.angleTo(new Quaternion())).toBeCloseTo(Math.PI / 2)
  figure.pose('idle', 7.08)
  expect(hand.quaternion.angleTo(new Quaternion())).toBeCloseTo(Math.PI / 4)
  figure.pose('idle', 7.5)
  expect(hand.quaternion.angleTo(new Quaternion())).toBeCloseTo(0)
})
test('standing poses put the feet around the middle, whatever the clip says', () => {
  const model = source({ ...INFO, bones: { ...INFO.bones, feet: ['Right', 'Right'] } })
  const figure = modelFigure(model)
  figure.pose('idle', 0)
  figure.object.updateMatrixWorld(true)
  expect(new Vector3().setFromMatrixPosition(figure.object.getObjectByName('Right')!.matrixWorld).x).toBeCloseTo(0)
})
test('two figures of one model move on their own and share its geometry', () => {
  const model = source()
  const [a, b] = [modelFigure(model), modelFigure(model)]
  a.pose('swing', 1)
  b.pose('idle', 0)
  expect(b.object.getObjectByName('Right')!.quaternion.x).toBeCloseTo(0)
  const geometry = (o: Object3D) => { let found; o.traverse((c) => { if (c instanceof Mesh) found = c.geometry }); return found }
  expect(geometry(a.object)).toBe(geometry(b.object))
})
test('a stand-in is replaced as soon as the model is there, unless the creature has gone', async () => {
  let there = false
  let arrive!: () => void
  const coming = new Promise<void>((resolve) => { arrive = () => { there = true; resolve() } })
  const figure = (name: string) => ({ object: Object.assign(new Group(), { name }), height: 1, pose() {} })
  const asset: FigureAsset = { id: 'figure.test', name: 'Test', group: 'figure', loading: () => (there ? null : coming), build: () => figure(there ? 'model' : 'stand-in') }
  const view: ActorView = { id: 'a', look: { asset: 'figure.test' }, at: { x: 0, y: 0 }, space: 1, color: '#fff', label: 'A', posture: 'standing' }
  const [stays, goes] = [new Actor(view, new Catalog([asset])), new Actor(view, new Catalog([asset]))]
  expect(stays.figure.object.name).toBe('stand-in')
  goes.dispose()
  arrive()
  await coming
  await Promise.resolve()
  expect(stays.figure.object.name).toBe('model')
  expect(goes.figure.object.name).toBe('stand-in')
})
test('a calm figure moves less while it stands, around the pose it takes most', () => {
  const scene = source({ ...INFO, poses: { ...INFO.poses, idle: { clip: 'chop' } } })
  const [calm, usual] = [modelFigure(scene, {}, 1, { calm: 0.1 }), modelFigure(scene)]
  const swing = (figure: ReturnType<typeof modelFigure>) => {
    const turns = [0, 0.5, 1, 1.5, 1.99].map((t) => { figure.pose('idle', t); return figure.object.getObjectByName('Right')!.quaternion.clone() })
    return turns[0]!.angleTo(turns[4]!)
  }
  expect(swing(calm)).toBeCloseTo(swing(usual) * 0.1, 1)
  // A blow is a whole blow.
  calm.pose('swing', 0)
  calm.pose('swing', 1)
  expect(calm.object.getObjectByName('Right')!.quaternion.angleTo(new Quaternion().fromArray(about(90)))).toBeCloseTo(0)
})
test('what somebody wears stays on its bone, where it lies on the model', () => {
  const model = source()
  const hat = new Mesh(new BoxGeometry(0.1, 0.1, 0.1).translate(-0.5, 1, 0))
  const figure = modelFigure(model, {}, 1, { wears: [{ bone: 'Right', thing: hat }] })
  figure.pose('idle', 0)
  figure.object.updateMatrixWorld(true)
  const middle = () => { const corners = hat.geometry.getAttribute('position'); const sum = new Vector3(); for (let i = 0; i < corners.count; i++) sum.add(new Vector3().fromBufferAttribute(corners, i).applyMatrix4(hat.matrixWorld)); return sum.divideScalar(corners.count) }
  const hand = new Vector3().setFromMatrixPosition(figure.object.getObjectByName('Right')!.matrixWorld)
  expect(middle().distanceTo(hand)).toBeCloseTo(0)
})
test('colors make a material of their own, once for all who wear them', () => {
  const model = source({ ...INFO, own: { hair: '#402010', skin: '#a08060', cloth: '#a0a0a0' } }, new MeshStandardMaterial({ map: new Texture(), emissiveMap: new Texture() }))
  const material = (tints: Record<string, string>) => { let found: unknown; modelFigure(model, {}, 1, { tints }).object.traverse((c) => { if (c instanceof Mesh) found = c.material }); return found }
  expect(material({ skin: '#553322' })).toBe(material({ skin: '#553322' }))
  expect(material({ skin: '#553322' })).not.toBe(material({ skin: '#f0c9a8' }))
})
