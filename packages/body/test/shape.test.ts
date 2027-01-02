import { describe, expect, it } from 'vitest'
import { BodyFile, BodyShaper, bonesOf, carriers, FileWriter, Follower, follow, LOOSE, placed, posed, settle, slacken, startShape, withShape, type BodyInfo, type Turns, type Vec, type WornInfo } from '../src/index.ts'

// A person of 22 points, one at each bone, because the real files are not in the repository.
const BONES: [name: string, parent: string | null, at: Vec][] = [
  ['Hips', null, [0, 0.95, 0]], ['Spine02', 'Hips', [0, 1.05, 0]], ['Spine01', 'Spine02', [0, 1.15, 0]], ['Spine', 'Spine01', [0, 1.25, 0]], ['neck', 'Spine', [0, 1.385, 0]], ['Head', 'neck', [0, 1.455, 0]],
  ...(['Left', 'Right'] as const).flatMap((side): [string, string, Vec][] => {
    const s = side === 'Left' ? 1 : -1
    return [[`${side}Shoulder`, 'Spine', [0.05 * s, 1.35, 0]], [`${side}Arm`, `${side}Shoulder`, [0.17 * s, 1.35, 0]], [`${side}ForeArm`, `${side}Arm`, [0.3 * s, 1.13, 0]], [`${side}Hand`, `${side}ForeArm`, [0.42 * s, 0.93, 0.03]],
      [`${side}UpLeg`, 'Hips', [0.09 * s, 0.9, 0]], [`${side}Leg`, `${side}UpLeg`, [0.09 * s, 0.5, 0]], [`${side}Foot`, `${side}Leg`, [0.09 * s, 0.09, 0]], [`${side}ToeBase`, `${side}Foot`, [0.09 * s, 0.02, 0.12]]]
  }),
]
const names = BONES.map(([name]) => name)
const woman = BONES.map(([, , at]) => at)
const man = woman.map(([x, y, z]): Vec => [x * 1.2, y, z])
const index = (name: string) => names.indexOf(name)
const none = { at: 0, count: 0, as: 'u16' as const }
function bodyFile(): BodyFile<BodyInfo> {
  const writer = new FileWriter()
  const every = names.map((_, i) => i)
  const belly = [index('Hips'), index('Spine02')]
  const info: BodyInfo = {
    kind: 'body', version: 1, points: names.length, point: writer.put(every, 'u16'), uv: writer.put(names.flatMap(() => [0, 0]), 'u16'), triangles: writer.put([0, 1, 2, 3, 4, 5, 6, 7, 8], 'u16'),
    bones: writer.put(every.flatMap((i) => [i, 0, 0, 0]), 'u8'), weights: writer.put(every.flatMap(() => [255, 0, 0, 0]), 'u8'), woman: writer.put(woman.flat(), 'f32'), man: writer.put(man.flat(), 'f32'),
    shapes: { weight: { points: writer.put(belly, 'u16'), woman: writer.put([0, 0, 0.1, 0, 0, 0.1], 'f32'), man: writer.put([0, 0, 0.2, 0, 0, 0.2], 'f32') } },
    skeleton: { names, parents: BONES.map(([, parent]) => (parent ? index(parent) : -1)), woman, man, around: writer.put(every, 'u16'), share: writer.put(every.map(() => 1), 'u16') },
    grip: { woman: { at: [-0.45, 0.85, 0.05], up: [0, 0, 1], edge: [0, -1, 0] }, man: { at: [-0.54, 0.85, 0.05], up: [0, 0, 1], edge: [0, -1, 0] } },
    usual: {} as BodyInfo['usual'], clips: {}, simple: {}, pictures: {} as BodyInfo['pictures'],
  }
  return new BodyFile<BodyInfo>(writer.file(info).buffer)
}
const shaper = new BodyShaper(bodyFile())
const bones = bonesOf(shaper.file.info.skeleton)
const point = (place: Float32Array, name: string) => [...place.subarray(index(name) * 3, index(name) * 3 + 3)]
const near = (a: readonly number[], b: readonly number[]) => a.forEach((n, i) => expect(n).toBeCloseTo(b[i]!, 5))

describe('a body from sliders', () => {
  it('is the woman or the man of the file at both ends, and between them in the middle', () => {
    const size = { height: 170 }
    near(point(shaper.shape(withShape(startShape('woman'), size)).place, 'LeftUpLeg'), [0.09, 0.9, 0])
    near(point(shaper.shape(withShape(startShape('man'), size)).place, 'LeftUpLeg'), [0.108, 0.9, 0])
    near(point(shaper.shape(withShape(startShape('woman'), { ...size, build: 0.5 })).place, 'LeftUpLeg'), [0.099, 0.9, 0])
  })
  it('a slider pushes its points as far as the mix of both says, and bones go along', () => {
    const { place, joints } = shaper.shape(withShape(startShape('woman'), { height: 170, build: 0.5, weight: 0.5 }))
    near(point(place, 'Hips'), [0, 0.95, 0.075])
    near(joints['Hips']!, [0, 0.95, 0.075])
    near(point(place, 'LeftLeg'), [0.099, 0.5, 0])
  })
  it('height is a scale, and small people have larger heads for it', () => {
    const [small, tall] = [150, 200].map((height) => shaper.shape(withShape(startShape('woman'), { height })))
    expect(tall!.scale / small!.scale).toBeCloseTo(200 / 150)
    const head = (it: typeof small) => it!.place[index('Head') * 3 + 1]! - it!.joints['neck']![1]
    expect(head(small)).toBeGreaterThan(head(tall))
  })
  it('short legs leave feet and arms as they are, and nobody gets smaller by it', () => {
    const [usual, short] = [1, 0.7].map((legs) => shaper.shape(withShape(startShape('woman'), { height: 170, legs })))
    // From the hip at 0.9 to the ankle at 0.09 seven tenths are left, so everything above goes down by 0.243.
    near(point(short!.place, 'LeftLeg'), [0.09, 0.377, 0])
    near(point(short!.place, 'LeftFoot'), point(usual!.place, 'LeftFoot'))
    near(point(short!.place, 'LeftToeBase'), point(usual!.place, 'LeftToeBase'))
    near(point(short!.place, 'LeftHand'), [0.42, 0.687, 0.03])
    for (const name of names) near(point(short!.place, name), short!.joints[name]!)
    // As tall as before, so all the rest is bigger.
    expect(short!.tall).toBeCloseTo(1.7 - 0.243)
    expect(short!.scale * short!.tall).toBeCloseTo(usual!.scale * usual!.tall)
  })
  it('clothes go where the skin below them went', () => {
    const body = shaper.shape(withShape(startShape('woman'), { height: 170, weight: 1 }))
    const place = follow(new Float32Array([0, 1, 0.1, 0.09, 0.5, 0.1]), new Uint16Array([index('Hips'), index('Spine02'), index('LeftLeg'), 0]), new Uint8Array([155, 100, 255, 0]), body.moved)
    near([...place], [0, 1, 0.2, 0.09, 0.5, 0.1])
  })
  it('finds the skin that carries something, and the shares are whole', () => {
    const { near: found, share } = carriers(new Float32Array([0.09, 0.5, 0.01]), shaper.shape(startShape('woman')).place)
    expect(found[0]).toBe(index('LeftLeg'))
    expect(share.reduce((a, b) => a + b, 0)).toBe(255)
  })
  it('finds the same carriers as if it had looked at every point, far outside as well, and fast', () => {
    let seed = 7
    const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const skin = Float32Array.from({ length: 3 * 20_000 }, (_, i) => Math.round(next() * (i % 3 === 1 ? 1800 : 400)) / 1000)
    const points = Float32Array.from({ length: 3 * 300 }, (_, i) => next() * (i % 3 === 1 ? 2.2 : 0.8) - 0.2)
    const { near: found } = carriers(points, skin)
    for (let i = 0; i < 300; i++) {
      const far = Array.from({ length: 20_000 }, (_, p): [number, number] => [[0, 1, 2].reduce((sum, k) => sum + (skin[p * 3 + k]! - points[i * 3 + k]!) ** 2, 0), p])
      expect([...found.subarray(i * 4, i * 4 + 4)]).toEqual(far.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 4).map(([, p]) => p))
    }
  })
  it('what lies below clothes is left out', () => {
    const writer = new FileWriter()
    const info: WornInfo = { kind: 'clothes', version: 1, name: 'sash', points: 1, point: writer.put([0], 'u16'), uv: none, triangles: none, bones: none, weights: none, place: writer.put([0, 1, 0], 'f32'), near: writer.put([0], 'u16'), share: writer.put([255], 'u8'), shows: writer.put([0b10100000], 'u8'), usual: [], seen: none, simple: { middle: none, far: none }, pictures: { color: none, normal: none, mask: none } }
    const sash = new BodyFile<WornInfo>(writer.file(info).buffer)
    expect([...shaper.showing([sash])]).toEqual([0, 1, 2, 6, 7, 8])
    expect([...shaper.showing([])]).toHaveLength(9)
    near([...new Follower(sash).on(shaper.shape(withShape(startShape('woman'), { height: 170, weight: 1 }))).place], [0, 1, 0.1])
  })
  it('refuses what is no such file', () => {
    expect(() => new BodyFile(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]).buffer)).toThrow('no file of a body')
  })
})
describe('how a body stands', () => {
  const body = shaper.shape(withShape(startShape('woman'), { height: 170 }))
  it('without turns every bone and point is where it was', () => {
    const at = placed(bones, body.joints, new Map())
    for (const name of names) near(at.get(name)!.at, body.joints[name]!)
    const { info } = shaper.file
    near([...posed(body.place, shaper.file.raw(info.bones), shaper.file.raw(info.weights), bones, body.joints, at)], [...body.place])
  })
  it('a turned bone takes along what hangs on it', () => {
    const half = Math.SQRT1_2
    const at = placed(bones, body.joints, new Map([['LeftUpLeg', [-half, 0, 0, half]]]))
    // Sitting: the knee is in front of the hip, and the foot in front of the knee.
    near(at.get('LeftLeg')!.at, [0.09, 0.9, 0.4])
    near(at.get('LeftFoot')!.at, [0.09, 0.9, 0.81])
    near(at.get('RightLeg')!.at, body.joints['RightLeg']!)
  })
  it('empty arms hang lower, and stay out of wide hips', () => {
    const wide = { joints: body.joints, hips: 0.42 }
    const turns: Turns = new Map()
    slacken(turns, wide.joints, bones, 1)
    const hung = placed(bones, wide.joints, turns).get('LeftHand')!.at
    expect(hung[0]).toBeLessThan(body.joints['LeftHand']![0])
    settle(turns, wide, bones)
    const [left, right] = ['LeftHand', 'RightHand'].map((it) => placed(bones, wide.joints, turns).get(it)!.at)
    expect(left![0]).toBeGreaterThan(0.45)
    expect(right![0]).toBeCloseTo(-left![0], 5)
  })
  it('a coat rides on the thigh that is lifted, and only there', () => {
    const turns: Turns = new Map([['LeftUpLeg', [-0.6, 0, 0, 0.8]]])
    settle(turns, body, bones)
    const turned = (name: string) => 1 - Math.abs(turns.get(name)![3])
    const front = (side: 1 | -1) => LOOSE.filter((it) => it.parent === 'Hips').find((it) => Math.sign(Math.round(Math.sin(it.angle) * 9)) === side && Math.cos(it.angle) > 0.5)!.name
    expect(turned(front(1))).toBeGreaterThan(turned(front(-1)) + 0.02)
  })
})
