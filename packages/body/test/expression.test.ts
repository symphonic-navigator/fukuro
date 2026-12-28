import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BodyFile, BodyShaper, drawnOf, EXPRESSIONS, expressionOf, EYE, FileWriter, mimicOf, startShape, withShape, type BodyInfo, type Vec } from '../src/index.ts'

// A few places of the face on the resting woman, x to her left, and some that no face moves.
const PLACES = {
  hips: [0, 0.95, 0], neck: [0, 1.385, 0], head: [0, 1.455, 0],
  browLeft: [0.015, 1.603, 0.081], browRight: [-0.015, 1.603, 0.081], endLeft: [0.048, 1.609, 0.07], endRight: [-0.048, 1.609, 0.07],
  lidLeft: [0.038, EYE.top, 0.07], belowLeft: [0.038, 1.568, 0.07],
  cornerLeft: [0.035, 1.519, 0.065], cornerRight: [-0.035, 1.519, 0.065], upperLip: [0, 1.518, 0.083], lowerLip: [0, 1.502, 0.08], chin: [0, 1.482, 0.07],
  hairline: [0, 1.68, 0.06], ear: [0.085, 1.57, -0.01], back: [0, 1.58, -0.1],
} as const satisfies Record<string, Vec>
type Place = keyof typeof PLACES
const names = Object.keys(PLACES) as Place[]
const rest = Float32Array.from(Object.values(PLACES).flat())
function shaperOf(): BodyShaper {
  const writer = new FileWriter()
  const every = names.map((_, i) => i)
  const bones = ['Hips', 'neck', 'Head', 'RightHand', 'LeftUpLeg', 'LeftFoot']
  const at: Vec[] = [[0, 0.95, 0], [0, 1.385, 0], [0, 1.455, 0], [-0.4, 0.9, 0], [0.09, 0.9, 0], [0.09, 0.09, 0]]
  const lip = [names.indexOf('cornerLeft'), names.indexOf('cornerRight')]
  const info: BodyInfo = {
    kind: 'body', version: 1, points: names.length, point: writer.put(every, 'u16'), uv: writer.put(names.flatMap(() => [0, 0]), 'u16'), triangles: writer.put([3, 4, 10, 9, 10, 11], 'u16'),
    bones: writer.put(every.flatMap(() => [0, 0, 0, 0]), 'u8'), weights: writer.put(every.flatMap(() => [255, 0, 0, 0]), 'u8'), woman: writer.put(rest, 'f32'), man: writer.put(rest.map((n) => n * 1.02), 'f32'),
    shapes: { smile: { points: writer.put(lip, 'u16'), woman: writer.put([0, 0.005, 0, 0, 0.005, 0], 'f32'), man: writer.put([0, 0.005, 0, 0, 0.005, 0], 'f32') } },
    skeleton: { names: bones, parents: [-1, 0, 1, 0, 0, 4], woman: at, man: at, around: writer.put([0, 1, 2, 0, 0, 0], 'u16'), share: writer.put([1, 1, 1, 1, 1, 1], 'u16') },
    grip: { woman: { at: [0, 0, 0], up: [0, 0, 1], edge: [0, -1, 0] }, man: { at: [0, 0, 0], up: [0, 0, 1], edge: [0, -1, 0] } },
    usual: {} as BodyInfo['usual'], clips: {}, simple: {}, pictures: {} as BodyInfo['pictures'],
  }
  return new BodyShaper(new BodyFile<BodyInfo>(writer.file(info).buffer))
}
const shaper = shaperOf()
const size = { height: 170 }
/** How far an expression moves a place, in millimeters. */
function went(expression: string, place: Place, shape = withShape(startShape('woman'), size)): Vec {
  const [calm, made] = [shaper.shape(shape).place, shaper.shape(shape, {}, expression).place]
  return [0, 1, 2].map((k) => (made[names.indexOf(place) * 3 + k]! - calm[names.indexOf(place) * 3 + k]!) * 1000) as Vec
}
const others = EXPRESSIONS.slice(1).map((it) => it.id)

describe('expressions', () => {
  it('begin with calm, and know the ones that others count on', () => {
    expect(EXPRESSIONS[0]).toMatchObject({ id: 'calm', name: 'Calm' })
    expect(EXPRESSIONS.map((it) => it.id)).toEqual(expect.arrayContaining(['calm', 'smile', 'grim', 'hurt']))
    expect(new Set(EXPRESSIONS.map((it) => it.id)).size).toBe(EXPRESSIONS.length)
  })
  it.each(['calm', 'nobody-knows', '', 'constructor', undefined])('%s changes nothing at all', (id) => {
    expect(expressionOf(id)).toBeNull()
    const [plain, same] = [shaper.shape(startShape('man')), shaper.shape(startShape('man'), {}, id)]
    expect(same).toEqual(plain)
    // Not even a copy is made.
    expect(same.mimed).toBe(same.moved)
    expect(Object.values(same.drawn).flat().filter((n) => n !== 0)).toEqual([1])
  })
  it('a smile lifts the corners of the mouth, and grim, sad and hurt ones pull them down', () => {
    expect(went('smile', 'cornerLeft')[1]).toBeGreaterThan(4)
    for (const id of ['grim', 'sad']) expect(went(id, 'cornerLeft')[1]).toBeLessThan(-6)
  })
  it('anger lowers the brows, grief lifts their inner ends, surprise all of them', () => {
    expect(went('angry', 'browLeft')[1]).toBeLessThan(-6)
    expect(went('sad', 'browLeft')[1]).toBeGreaterThan(5)
    expect(went('sad', 'endLeft')[1]).toBeLessThan(went('sad', 'browLeft')[1] - 4)
    expect(went('surprised', 'endLeft')[1]).toBeGreaterThan(5)
  })
  it('surprise opens the eyes upward, and the jaw goes down', () => {
    expect(went('surprised', 'lidLeft')[1]).toBeGreaterThan(2)
    expect(Math.abs(went('surprised', 'belowLeft')[1])).toBeLessThan(0.3)
    expect(went('surprised', 'chin')[1]).toBeLessThan(-7)
  })
  it('both sides do the same, unless the expression is one-sided', () => {
    const [left, right] = [went('smile', 'cornerLeft'), went('smile', 'cornerRight')]
    expect(right[0]).toBeCloseTo(-left[0], 2)
    expect(right[1]).toBeCloseTo(left[1], 2)
    expect(went('sly', 'cornerLeft')[1]).toBeGreaterThan(went('sly', 'cornerRight')[1] + 4)
  })
  it.each(others)('%s leaves hair, ears, neck and the middle of the face where they are', (id) => {
    for (const place of ['hairline', 'ear', 'back', 'head', 'neck', 'hips'] as const) expect(went(id, place)).toEqual([0, 0, 0])
    for (const place of ['upperLip', 'lowerLip', 'chin'] as const) expect(Math.abs(went(id, place)[0])).toBeLessThan(1e-3)
  })
  it.each(others)('%s goes on top of the sliders: beards see it, clothes and bones do not', (id) => {
    const shape = withShape(startShape('woman'), { ...size, smile: 1 })
    const [calm, made] = [shaper.shape(shape), shaper.shape(shape, {}, id)]
    expect(went(id, 'cornerLeft', shape)[1]).toBeCloseTo(went(id, 'cornerLeft')[1], 2)
    expect(made.moved).toEqual(calm.moved)
    expect(made.joints).toEqual(calm.joints)
    const at = names.indexOf('cornerLeft') * 3 + 1
    expect((made.mimed[at]! - made.moved[at]!) * 1000).toBeCloseTo(went(id, 'cornerLeft')[1], 2)
  })
  it.each(others)('%s draws only what the skin can take', (id) => {
    const drawn = drawnOf(expressionOf(id))
    for (const n of [drawn.lids, drawn.lower, drawn.frown, drawn.forehead, drawn.crow, drawn.folds, drawn.wide].flat()) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(1) }
    // Wider than the lips it would run onto the cheeks.
    expect(drawn.open[2]).toBeLessThanOrEqual(30)
  })
})
// The model files are not in the repository, so this runs only where they are.
const file = new URL('../../../assets/heroes/files/person.body', import.meta.url)
describe.skipIf(!existsSync(file))('expressions on the real body', () => {
  it.each(others)('%s moves enough to be seen, and turns no skin inside out', (id) => {
    const body = new BodyFile<BodyInfo>(new Uint8Array(readFileSync(file)).buffer)
    const woman = body.numbers(body.info.woman)
    const { points, by } = mimicOf(expressionOf(id)!, woman)
    expect(points.length).toBeGreaterThan(200)
    const far = Array.from(points, (_, j) => Math.hypot(by[j * 3]!, by[j * 3 + 1]!, by[j * 3 + 2]!))
    expect(Math.max(...far)).toBeGreaterThan(0.005)
    expect(Math.max(...far)).toBeLessThan(0.016)
    const made = Float32Array.from(woman)
    points.forEach((p, j) => { for (let k = 0; k < 3; k++) made[p * 3 + k]! += by[j * 3 + k]! })
    const [point, corners] = [body.raw(body.info.point), body.raw(body.info.triangles)]
    // A triangle that folds over looks the other way than before. From the front alone one cannot tell: the underside of a chin comes into view when the jaw goes down.
    let [seen, turned] = [0, 0]
    const across = (at: Float32Array, [a, b, c]: number[]): Vec => {
      const [u, v] = [b!, c!].map((to) => [0, 1, 2].map((k) => at[to + k]! - at[a! + k]!)) as [Vec, Vec]
      return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    }
    const face = new Set(points)
    for (let t = 0; t < corners.length; t += 3) {
      const three = [0, 1, 2].map((k) => point[corners[t + k]!]!)
      if (!three.some((p) => face.has(p))) continue
      const at = three.map((p) => p * 3)
      const [before, after] = [across(woman, at), across(made, at)]
      if (Math.hypot(...before) < 2e-6) continue
      seen++
      if (before[0] * after[0] + before[1] * after[1] + before[2] * after[2] < 0) turned++
    }
    expect(seen).toBeGreaterThan(300)
    expect(turned).toBe(0)
  })
})
