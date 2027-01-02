import { AnimationClip, Bone, BoxGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, MeshStandardMaterial, Object3D, Quaternion, QuaternionKeyframeTrack, Skeleton, SkinnedMesh, Texture, Uint16BufferAttribute, Vector3, VectorKeyframeTrack } from 'three/webgpu'
import { expect, test } from 'vitest'
import { Actor } from '../src/actors.ts'
import { Catalog, clipTime, figureSkin, modelFigure, modelOf, type ActorView, type Figure, type FigureAsset, type ModelInfo } from '../src/index.ts'
import { carefully, sampledOf, type Learned } from '../src/model.ts'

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
test('one blow can have another clip in the place of the usual one', () => {
  const figure = modelFigure(source({ ...INFO, more: { nod: { clip: 'chop', from: 0, hit: 0.5, to: 1 } } }))
  const turned = (clip?: string) => { figure.pose('swing', 1, undefined, clip); return MathUtils.radToDeg(figure.object.getObjectByName('Right')!.quaternion.angleTo(new Quaternion())) }
  expect(turned('nod')).toBeCloseTo(45)
  // One that the model does not have changes nothing.
  const other = modelFigure(source())
  other.pose('swing', 1, undefined, 'nod')
  expect(MathUtils.radToDeg(other.object.getObjectByName('Right')!.quaternion.angleTo(new Quaternion()))).toBeCloseTo(90)
})
test('a file with its origin in the middle of the body stands on the ground all the same', () => {
  // The same box, a meter lower: from -1 to 1.
  const low = source()
  const scene = new Group().add(low.scene)
  low.scene.position.y = -1
  const { object } = modelFigure(modelOf(scene, [new AnimationClip('stand', 1, []), new AnimationClip('chop', 2, [])], INFO))
  // Hips in the middle of a figure 1.2 high.
  object.updateMatrixWorld(true)
  expect(new Vector3().setFromMatrixPosition(object.getObjectByName('Hips')!.matrixWorld).y).toBeCloseTo(0.6)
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
  // Nobody sees it, and the stage knows that somebody is missing.
  expect([stays.coming, stays.figure.object.visible]).toEqual([true, false])
  goes.dispose()
  arrive()
  await coming
  await Promise.resolve()
  expect(stays.figure.object.name).toBe('model')
  expect([stays.coming, stays.figure.object.visible]).toEqual([false, true])
  expect(goes.figure.object.name).toBe('stand-in')
})
test('a stand-in shows when the file does not come at all', async () => {
  const coming = Promise.reject(new Error('offline'))
  const asset: FigureAsset = { id: 'figure.test', name: 'Test', group: 'figure', loading: () => coming, build: () => ({ object: new Group(), height: 1, pose() {} }) }
  const actor = new Actor({ id: 'a', look: { asset: 'figure.test' }, at: { x: 0, y: 0 }, space: 1, color: '#fff', label: 'A', posture: 'standing' }, new Catalog([asset]))
  await coming.catch(() => {})
  await Promise.resolve()
  expect([actor.coming, actor.figure.object.visible]).toEqual([false, true])
})
test('whoever puts something else on stays as they are until its file is there', async () => {
  const there = new Set(['shirt'])
  const arrivals = new Map<string, () => void>()
  const asset: FigureAsset = {
    id: 'figure.test', name: 'Test', group: 'figure',
    loading: ({ clothes }) => (there.has(String(clothes)) ? null : new Promise((resolve) => { arrivals.set(String(clothes), () => { there.add(String(clothes)); resolve() }) })),
    build: ({ clothes }) => ({ object: Object.assign(new Group(), { name: there.has(String(clothes)) ? String(clothes) : 'stand-in' }), height: 1, pose() {} }),
  }
  const view = (clothes: string): ActorView => ({ id: 'a', look: { asset: 'figure.test', clothes }, at: { x: 0, y: 0 }, space: 1, color: '#fff', label: 'A', posture: 'standing' })
  const actor = new Actor(view('shirt'), new Catalog([asset]))
  const after = async () => { await Promise.resolve(); await Promise.resolve(); return actor.figure.object.name }
  actor.apply(view('coat'))
  expect([actor.coming, actor.figure.object.name, actor.figure.object.visible]).toEqual([true, 'shirt', true])
  // They change their mind on the way.
  actor.apply(view('robe'))
  arrivals.get('coat')!()
  expect(await after()).toBe('shirt')
  arrivals.get('robe')!()
  expect(await after()).toBe('robe')
  expect(actor.coming).toBe(false)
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
test('whoever sits has the hips on the seat, the soles on the ground and nothing in the hands', () => {
  const scene = new Group()
  const bone = (name: string, x: number, y: number, z = 0) => Object.assign(new Bone(), { name }).translateX(x).translateY(y).translateZ(z)
  const hips = bone('Hips', 0, 1)
  const chain = (parent: Object3D, ...bones: Bone[]) => { for (const it of bones) { parent.add(it); parent = it } }
  for (const [side, x] of [['L', 0.1], ['R', -0.1]] as const) {
    chain(hips, bone(`${side}Thigh`, x, 0), bone(`${side}Shin`, 0, -0.48), bone(`${side}Foot`, 0, -0.44))
    chain(hips, bone(`${side}Arm`, x * 2, 0.5), bone(`${side}Fore`, x, -0.25), bone(`${side}Hand`, 0, -0.25))
  }
  const box = new Mesh(new BoxGeometry(1, 2, 1).translate(0, 1, 0))
  scene.add(hips, box)
  const limbs = (kind: string, a: string, b: string, c: string) => ({ [kind]: ['L', 'R'].map((s) => [s + a, s + b, s + c]) })
  const model = modelOf(scene, [new AnimationClip('stand', 1, [new VectorKeyframeTrack('Hips.position', [0, 1], [0, 1, 0, 0, 1, 0])])], {
    height: 2, bones: { hips: 'Hips', right: 'RHand', left: 'LHand', ...limbs('legs', 'Thigh', 'Shin', 'Foot'), ...limbs('arms', 'Arm', 'Fore', 'Hand') }, poses: { idle: { clip: 'stand' } },
  } as ModelInfo)
  const sword = new Mesh(new BoxGeometry())
  const figure = modelFigure(model, { right: sword })
  const at = (name: string) => { figure.object.updateMatrixWorld(true); return figure.object.getObjectByName(name)!.getWorldPosition(new Vector3()) }
  figure.pose('idle', 0)
  const standing = at('LFoot')
  figure.pose('idle', 1, { height: 0.42, share: 1 })
  expect(at('Hips').y).toBeGreaterThan(0.45)
  expect(at('Hips').y).toBeLessThan(0.7)
  // Thighs forward, shins down.
  expect(at('LShin').z).toBeGreaterThan(0.35)
  expect(at('LFoot').y).toBeCloseTo(standing.y, 0)
  expect(Math.abs(at('LFoot').z - at('LShin').z)).toBeLessThan(0.1)
  expect(at('LHand').z).toBeGreaterThan(0.2)
  expect(sword.visible).toBe(false)
  figure.pose('idle', 2)
  expect(sword.visible).toBe(true)
  figure.pose('idle', 3)
  expect(at('Hips').y).toBeCloseTo(1, 1)
})
test('an actor sits at once where a scene puts it, and glides back to its feet', () => {
  const seat = { at: [5.2, 6.1] as const, height: 2, facing: 90 }
  const asked: (number | undefined)[] = []
  const figure: Figure = { object: new Group(), height: 1, pose: (_name, _t, sitting) => { asked.push(sitting?.share) } }
  const asset: FigureAsset = { id: 'figure.test', name: 'Test', group: 'figure', build: () => figure }
  const actor = new Actor({ id: 'a', look: { asset: 'figure.test' }, at: { x: 4, y: 5 }, space: 1, color: '#fff', label: 'A', posture: 'standing', seat }, new Catalog([asset]))
  actor.place({ x: 4, y: 5 })
  expect([actor.object.position.x, actor.object.position.z]).toEqual([5.2, 6.1])
  actor.update(0.1, 1)
  expect(asked.at(-1)).toBe(1)
  actor.sitOn(null)
  for (let i = 0; i < 6; i++) actor.update(0.1, 1.1 + i / 10)
  actor.settle(5, 6)
  expect(asked.at(-1)).toBeUndefined()
  expect([actor.object.position.x, actor.object.position.z]).toEqual([5, 6])
})

test('whoever is quick runs, if they can, and does not change over at every little thing', () => {
  const asked: string[] = []
  const seconds = { walk: 0.32, run: 0.22 }
  const asset = (own: object) => ({ id: 'figure.test', name: 'Test', group: 'figure', build: () => ({ object: new Object3D(), height: 1, ...own, pose: (name: string) => { asked.push(name) } }) }) as unknown as Parameters<typeof Catalog.prototype.get>[0] & never
  const walker = (own: object) => new Actor({ id: 'a', look: { asset: 'figure.test' }, at: { x: 0, y: 0 }, space: 1, color: '#fff', label: 'A', posture: 'standing' }, new Catalog([asset(own)]))
  const at = (actor: Actor, pace: number) => { actor.pace = pace; actor.update(0.02, 0); return asked.at(-1) }
  const hero = walker({ seconds })
  expect([2, 4, 2.7, 2].map((pace) => at(hero, pace))).toEqual(['walk', 'run', 'run', 'walk'])
  expect(at(hero, 2.7)).toBe('walk')
  expect(at(walker({ seconds: { walk: 0.32 } }), 4)).toBe('walk')
})

/** Turns the right hand by 60 degrees within two seconds. */
const nod: Learned = { seconds: 2, clip: sampledOf({ seconds: 2, times: [0, 2], turns: { Right: [...about(0), ...about(60)] }, hips: [0, 1, 0, 0, 1, 0], speed: 0 }) }
test('a gesture runs evenly from its beginning to its end, and the bones glide into it and out of it', () => {
  const figure = modelFigure(source(), {}, 1, { learn: (movement) => (movement === 'nod' ? nod : null) })
  const hand = figure.object.getObjectByName('Right')!
  const turned = () => MathUtils.radToDeg(hand.quaternion.angleTo(new Quaternion()))
  expect(figure.gesture!('gone')).toBeNull()
  figure.pose('idle', 0)
  const { seconds, pose } = figure.gesture!('nod')!
  expect(seconds).toBe(2)
  for (const t of [0, 0.25, 0.5]) pose(t)
  expect(turned()).toBeCloseTo(30)
  pose(1)
  expect(turned()).toBeCloseTo(60)
  figure.pose('idle', 9)
  expect(turned()).toBeCloseTo(60)
  figure.pose('idle', 9.5)
  expect(turned()).toBeCloseTo(0)
  expect(modelFigure(source()).gesture).toBeUndefined()
})
test('an actor does a gesture once, and whatever is meant seriously ends it', () => {
  const seen: string[] = []
  const figure: Figure = { object: new Group(), height: 1, pose: (name) => { seen.push(name) }, gesture: (movement) => (movement === 'nod' ? { seconds: 1, pose: (t) => { seen.push(`nod ${t.toFixed(1)}`) } } : null) }
  const asset: FigureAsset = { id: 'figure.test', name: 'Test', group: 'figure', build: () => figure }
  const actor = new Actor({ id: 'a', look: { asset: 'figure.test' }, at: { x: 4, y: 5 }, space: 1, color: '#fff', label: 'A', posture: 'standing' }, new Catalog([asset]))
  const run = (n: number) => { seen.length = 0; for (let i = 0; i < n; i++) actor.update(0.4, i); return seen.join(', ') }
  expect(actor.gesture('gone')).toBeNull()
  actor.talking = true
  expect(actor.gesture('nod')!.seconds).toBe(1)
  expect(actor.moving).toBe(true)
  expect(run(4)).toBe('nod 0.4, nod 0.8, talk, talk')
  const [first, second] = [actor.gesture('nod')!, actor.gesture('nod')!]
  first.stop()
  expect(run(1)).toBe('nod 0.4')
  second.stop()
  expect(run(1)).toBe('talk')
  actor.gesture('nod')
  actor.pace = 2
  expect(run(1)).toBe('walk')
  expect(actor.gesture('nod')).toBeNull()
})

test('an actor stays in a movement until it is told to get up, and begins in the middle when it is drawn anew', () => {
  const seen: string[] = []
  const figure: Figure = { object: new Group(), height: 1, pose: (name) => { seen.push(name) }, gesture: (movement) => (movement === 'sit' ? { seconds: 10, stays: [2, 6], pose: (t, part) => { seen.push(`${(t * 10).toFixed(1)}${part}`) } } : movement === 'bow' ? { seconds: 1, pose: (t) => { seen.push(`bow ${t}`) } } : null) }
  const catalog = new Catalog([{ id: 'figure.test', name: 'Test', group: 'figure', build: () => figure } satisfies FigureAsset])
  const view = { id: 'a', look: { asset: 'figure.test' }, at: { x: 4, y: 5 }, space: 1, color: '#fff', label: 'A', posture: 'standing' as const }
  const actor = new Actor(view, catalog)
  const run = (n: number, of = actor) => { seen.length = 0; for (let i = 0; i < n; i++) of.update(1, i); return seen.join(', ') }
  actor.apply({ ...view, stays: 'sit' })
  expect(run(8)).toBe('1.0, 2.0, 3.0, 4.0, 5.0, 2.0, 3.0, 4.0')
  // Nothing new: it goes on. Nobody bows while they sit.
  actor.apply({ ...view, stays: 'sit' })
  expect(actor.gesture('bow')).toBeNull()
  expect([run(1), actor.moving]).toEqual(['5.0', true])
  actor.apply(view)
  expect(run(6)).toBe('6.0rises, 7.0rises, 8.0rises, 9.0rises, 10.0rises, idle')
  // Without marks it stays as it is at the end.
  actor.apply({ ...view, stays: 'bow' })
  expect(run(3)).toBe('bow 1, bow 1, bow 1')
  actor.pace = 2
  expect(run(1)).toBe('walk')
  expect(run(1, new Actor({ ...view, stays: 'sit' }, catalog))).toBe('3.0')
})

test('whoever stays in a movement has empty hands until they are nearly up again', () => {
  const [sword, shield] = [new Group(), new Group()]
  const figure = modelFigure(source(), { right: sword }, 1, { wears: [{ bone: 'Left', thing: shield, held: true }], learn: (movement) => (movement === 'nod' || movement === 'on' ? { ...nod, seconds: 10, stays: [4, 6] } : null) })
  const catalog = new Catalog([{ id: 'figure.test', name: 'Test', group: 'figure', build: () => figure } satisfies FigureAsset])
  const view = { id: 'a', look: { asset: 'figure.test' }, at: { x: 4, y: 5 }, space: 1, color: '#fff', label: 'A', posture: 'standing' as const }
  const actor = new Actor(view, catalog)
  const armed = (seconds: number, of = actor) => { of.update(seconds, 0); expect(shield.visible).toBe(sword.visible); return sword.visible }
  expect(armed(1)).toBe(true)
  actor.apply({ ...view, stays: 'nod' })
  expect([armed(0.5), armed(0.5), armed(4), armed(3)]).toEqual([true, false, false, false])
  // Into another movement: nothing flashes up in between.
  actor.apply({ ...view, stays: 'on' })
  expect([armed(0.1), armed(4)]).toEqual([false, false])
  actor.apply(view)
  expect([armed(1), armed(3), armed(1), armed(1)]).toEqual([false, true, true, true])
  // After loading, and for whoever walks away in the middle of it.
  const anew = new Actor({ ...view, stays: 'nod' }, catalog)
  expect(armed(0.1, anew)).toBe(false)
  anew.walking = true
  expect(armed(0.1, anew)).toBe(true)
  // A single movement keeps what the hands hold.
  figure.gesture!('nod')!.pose(0.5)
  expect(sword.visible).toBe(true)
})

test('in a fight the legs go as fast as the ground goes by, and stand still when time does', () => {
  const asked: [string, number][] = []
  const figure: Figure = { object: new Group(), height: 1, seconds: { walk: 0.32, run: 0.22 }, pose: (name, t) => { asked.push([name, t]) } }
  const asset: FigureAsset = { id: 'figure.test', name: 'Test', group: 'figure', build: () => figure }
  const actor = new Actor({ id: 'a', look: { asset: 'figure.test' }, at: { x: 0, y: 0 }, space: 1, color: '#fff', label: 'A', posture: 'standing' }, new Catalog([asset]))
  const step = (pace: number) => { actor.pace = pace; actor.update(0.1, 50); return asked.at(-1)! }
  actor.walking = true
  const [first, second] = [step(4), step(4)]
  expect([first[0], second[0]]).toEqual(['run', 'run'])
  expect(second[1] - first[1]).toBeCloseTo(0.1 * 4 * 0.22)
  // Somebody has pressed pause in the middle of a stride.
  expect(step(0)).toEqual(second)
  expect(step(2)[0]).toBe('walk')
  actor.walking = false
  expect(step(0)[0]).toBe('idle')
})

test('whoever knows how to fall does it alone, once, and nobody lays them down', () => {
  const actorWith = (seconds: Figure['seconds'], posture: ActorView['posture'] = 'standing') => {
    const asked: [string, number][] = []
    const figure: Figure = { object: new Group(), height: 1, falls: 'side', seconds: seconds!, pose: (name, t) => { asked.push([name, t]) } }
    const view: ActorView = { id: 'a', look: { asset: 'figure.test' }, at: { x: 0, y: 0 }, space: 1, color: '#fff', label: 'A', posture }
    const actor = new Actor(view, new Catalog([{ id: 'figure.test', name: 'Test', group: 'figure', build: () => figure } satisfies FigureAsset]))
    return { actor, be: (now: ActorView['posture']) => actor.apply({ ...view, posture: now }), after: (seconds: number) => { for (let t = 0; t < seconds - 0.001; t += 0.1) actor.update(0.1, t); return asked.at(-1)! } }
  }
  const spider = actorWith({ fall: 2 })
  expect(spider.after(0.2)[0]).toBe('idle')
  spider.be('dead')
  const [name, t] = spider.after(1)
  expect([name, spider.actor.moving]).toEqual(['fall', true])
  expect(t).toBeCloseTo(0.5)
  expect(spider.after(1.5)).toEqual(['fall', 1])
  expect([spider.actor.moving, spider.actor.body.rotation.z, spider.actor.body.rotation.x]).toEqual([false, 0, 0])
  // Somebody has helped it up.
  spider.be('standing')
  expect(spider.after(1.5)[0]).toBe('idle')
  // Whoever trips is not dead.
  spider.be('prone')
  expect(spider.after(1)[0]).toBe('idle')
  expect(spider.actor.body.rotation.z).toBeGreaterThan(1)
  // Whoever lies there already when the scene opens does not die once more.
  expect(actorWith({ fall: 2 }, 'dead').after(0.1)).toEqual(['fall', 1])
  const wolf = actorWith({}, 'dead')
  expect(wolf.after(0.2)[0]).toBe('idle')
  expect(wolf.actor.body.rotation.z).toBeGreaterThan(1)
})
test('a body that sways goes where its clip says', () => {
  const figure = modelFigure(source({ ...INFO, sways: true }))
  figure.pose('swing', 1)
  expect(figure.object.getObjectByName('Hips')!.position.toArray()).toEqual([5, 0.5, 5])
})

test('whoever sneaks crouches, standing and walking, and never runs', () => {
  const asked: string[] = []
  const actorWith = (seconds: Figure['seconds']) => {
    const figure: Figure = { object: new Group(), height: 1, seconds: seconds!, pose: (name) => { asked.push(name) } }
    const asset: FigureAsset = { id: 'figure.test', name: 'Test', group: 'figure', build: () => figure }
    return new Actor({ id: 'a', look: { asset: 'figure.test' }, at: { x: 0, y: 0 }, space: 1, color: '#fff', label: 'A', posture: 'standing' }, new Catalog([asset]))
  }
  const after = (actor: Actor, seconds = 0.5) => { for (let t = 0; t < seconds; t += 0.05) actor.update(0.05, t); return asked.at(-1) }
  const hero = actorWith({ walk: 0.32, run: 0.22, sneak: 0.5 })
  expect(after(hero)).toBe('idle')
  hero.sneaks = true
  // The shadow has to follow while it goes down.
  expect(hero.moving).toBe(true)
  expect(after(hero)).toBe('crouch')
  expect(hero.moving).toBe(false)
  expect(hero.height).toBeLessThan(0.8)
  expect(hero.body.scale.y).toBe(1)
  hero.talking = true
  expect(after(hero)).toBe('crouch')
  hero.pace = 4
  expect(after(hero)).toBe('sneak')
  hero.sneaks = false
  expect(after(hero)).toBe('run')
  expect(hero.height).toBe(1)
  // A fight puts everybody in their place, upright.
  hero.sneaks = true
  hero.place({ x: 1, y: 1 })
  hero.talking = false
  expect(after(hero)).toBe('idle')
  // A wolf has no such movement. It walks, only lower.
  const wolf = actorWith({ walk: 0.32 })
  wolf.sneaks = true
  wolf.pace = 1
  expect(after(wolf)).toBe('walk')
  expect(wolf.body.scale.y).toBeLessThan(0.8)
  wolf.sneaks = false
  after(wolf)
  expect(wolf.body.scale.y).toBe(1)
})
test('what the file says gives light only shines if the figure asks for it', () => {
  const embers = () => { const file = new MeshStandardMaterial(); file.emissiveMap = new Texture(); return file }
  const [plain, shining] = [figureSkin(embers()), figureSkin(embers(), undefined, {}, 2)]
  const pictures = (material: { emissiveNode: unknown }) => { let count = 0; (material.emissiveNode as { traverse(see: (node: { isTextureNode?: boolean }) => void): void }).traverse((node) => { if (node.isTextureNode) count++ }); return count }
  expect(pictures(plain)).toBe(0)
  expect(pictures(shining)).toBe(1)
})

test('files are read one after the other, and again while something of them got lost', async () => {
  const seen: string[] = []
  const reading = (name: string, losses: number) => carefully(async (lost) => {
    seen.push(`${name} begins`)
    await Promise.resolve()
    if (losses-- > 0) lost()
    seen.push(`${name} ends`)
    return name
  }, 3, 0)
  expect(await Promise.all([reading('hut', 1), reading('boat', 0)])).toEqual(['hut', 'boat'])
  expect(seen).toEqual(['hut begins', 'hut ends', 'hut begins', 'hut ends', 'boat begins', 'boat ends'])
})
test('a file that never comes whole is taken as it is, and a broken one does not stop the next', async () => {
  let times = 0
  const poor = carefully(async (lost) => { times++; lost(); return 'poor' }, 3, 0)
  const broken = carefully(async () => { throw new Error('no model') }, 3, 0)
  const next = carefully(async () => 'next', 3, 0)
  await expect(broken).rejects.toThrow('no model')
  expect([await poor, times, await next]).toEqual(['poor', 3, 'next'])
})
