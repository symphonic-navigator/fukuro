import { expect, it } from 'vitest'
import { agedBy, anyShape, BODY, EYE_SHAPES, eyesOfShape, faceOfShape, FACES, FACIAL, readShape, SLIDERS, startShape, withFace, withShape, writeShape } from '../src/index.ts'

/** The same numbers every time. */
export function dice(seed: number) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 }
}
it('a shape nobody has touched is an empty line', () => {
  expect(writeShape(startShape('woman'), 'woman')).toBe('')
  expect(readShape(undefined, 'man')).toEqual(startShape('man'))
})
it('the line says only what is different, in words', () => {
  const shape = withShape(startShape('woman'), { height: 172, weight: 0.35 })
  expect(writeShape(shape, 'woman')).toBe('height 172, weight 0.35')
})
it('500 people by chance come back from their line exactly as they were', () => {
  const random = dice(7)
  for (let i = 0; i < 500; i++) {
    const start = i % 2 ? 'man' : 'woman'
    const shape = anyShape(start, random)
    expect(readShape(writeShape(shape, start), start)).toEqual(shape)
    for (const { key, least, most } of SLIDERS) expect(shape[key]! >= least && shape[key]! <= most, key).toBe(true)
  }
})
it('reading forgives: unknown words are dropped, numbers kept within limits, nonsense ignored', () => {
  expect(readShape('height 900, tail 3, weight: -7 , smile=x, lips .5 ,,', 'woman')).toEqual({ ...startShape('woman'), height: 210, weight: -0.8, lips: 0.5 })
  for (const junk of [null, 5, {}, '', '???', 'NaN Infinity']) expect(readShape(junk, 'woman')).toEqual(startShape('woman'))
})
it('nobody is old before 30, everybody at 80, and the years only add', () => {
  expect([20, 25, 28].map(agedBy)).toEqual([0, 0, 0])
  expect(agedBy(80)).toBe(1)
  for (let years = 29; years <= 78; years++) expect(agedBy(years)).toBeGreaterThan(agedBy(years - 1))
  expect(writeShape(withShape(startShape('man'), { age: 61.6, freckles: 0.4 }), 'man')).toBe('age 62, freckles 0.4')
})
it('knows which face somebody has, until a slider moves', () => {
  for (const start of ['woman', 'man'] as const) for (const { name } of FACES[start]) {
    const shape = withFace(withShape(startShape(start), { weight: 1, elfEars: 1 }), start, name)
    expect([faceOfShape(shape, start), shape['weight'], shape['elfEars']]).toEqual([name, 1, 1])
    expect(faceOfShape(withShape(shape, { noseTip: 0.77 }), start)).toBeNull()
  }
})
it('data can make people smaller than the sliders do, and give them other legs', () => {
  const small = readShape('height 108, legs 0.8', 'man')
  expect([small['height'], small['legs']]).toEqual([108, 0.8])
  expect(writeShape(small, 'man')).toBe('height 108, legs 0.8')
  expect(readShape('height 20, legs 9', 'man')).toMatchObject({ height: 95, legs: 1.2 })
  expect(BODY.find((it) => it.key === 'height')!.least).toBe(150)
})
it('somebody by chance can be kept between two ages', () => {
  const random = dice(3)
  const all = Array.from({ length: 200 }, () => anyShape('woman', random, [25, 35])['age']!)
  expect([Math.min(...all), Math.max(...all)]).toEqual([25, 35])
})
it('knows which shape the eyes have, until a slider moves', () => {
  for (const { name, shape } of EYE_SHAPES) expect(eyesOfShape(withShape(startShape('man'), shape))).toBe(name)
  expect(eyesOfShape(withShape(startShape('man'), { eyeTilt: 0.35 }))).toBeNull()
})
it('there are many faces, and no two of them are nearly the same', () => {
  for (const start of ['woman', 'man'] as const) {
    const all = FACES[start].map(({ name }) => ({ name, shape: withFace(startShape(start), start, name) }))
    expect(all.length).toBeGreaterThanOrEqual(15)
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) {
      const apart = Math.hypot(...FACIAL.map((key) => a.shape[key]! - b.shape[key]!))
      expect(apart, `${start}: ${a.name} and ${b.name}`).toBeGreaterThan(1.2)
    }
  }
})
it('every face stays within the sliders', () => {
  for (const start of ['woman', 'man'] as const) for (const { name, shape } of FACES[start]) expect(withShape(startShape(start), shape), name).toMatchObject(shape)
})
