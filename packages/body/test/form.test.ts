import { expect, it } from 'vitest'
import { anyShape, faceOfShape, FACES, readShape, SLIDERS, startShape, withFace, withShape, writeShape } from '../src/index.ts'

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
  expect(readShape('height 900, tail 3, weight: -7 , smile=x, lips .5 ,,', 'woman')).toEqual({ ...startShape('woman'), height: 200, weight: -0.8, lips: 0.5 })
  for (const junk of [null, 5, {}, '', '???', 'NaN Infinity']) expect(readShape(junk, 'woman')).toEqual(startShape('woman'))
})
it('knows which face somebody has, until a slider moves', () => {
  for (const start of ['woman', 'man'] as const) for (const { name } of FACES[start]) {
    const shape = withFace(withShape(startShape(start), { weight: 1, elfEars: 1 }), start, name)
    expect([faceOfShape(shape, start), shape['weight'], shape['elfEars']]).toEqual([name, 1, 1])
    expect(faceOfShape(withShape(shape, { noseTip: 0.77 }), start)).toBeNull()
  }
})
