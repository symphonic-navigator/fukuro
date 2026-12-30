import { describe, expect, test } from 'vitest'
import { declarationFaults, paramFaults, ParamValuesSchema, stepOf, withDefaults, type Params } from '../src/index.ts'

const STORM: Params = {
  every: { kind: 'span', doc: 'Seconds between two of them', from: 3, to: 120, unit: 's', default: [18, 55] },
  strength: { kind: 'share', doc: 'How strong it is', default: 0.8 },
  strikes: { kind: 'number', doc: 'How many', from: 1, to: 5, step: 1, default: 1 },
  sky: { kind: 'choice', doc: 'What the sky does', options: ['calm', 'wild'], default: 'calm' },
  thunder: { kind: 'sound', doc: 'What one hears' },
}
const faults = (given: object) => paramFaults('It', STORM, { thunder: 'thunder-near', ...ParamValuesSchema.parse(given) })

describe('what is given to a script', () => {
  test('fits, or is told as a sentence with what would fit', () => {
    expect(faults({ every: [3, 120], strength: 1, strikes: 5, sky: 'wild' })).toEqual([])
    expect(faults({ every: [2, 9] })).toEqual(['It: "every" is [2, 9], and it goes from 3 to 120 s.'])
    expect(faults({ every: [9, 4] })).toEqual(['It: "every" has to be two numbers such as [2, 4.5], the smaller one first.'])
    expect(faults({ every: 9 })).toHaveLength(1)
    expect(faults({ strength: 1.2 })).toEqual(['It: "strength" is 1.2, and it goes from 0 to 1.'])
    expect(faults({ strikes: 0, sky: 'green' })).toEqual(['It: "strikes" is 0, and it goes from 1 to 5.', 'It: "sky" has to be one of: calm, wild.'])
  })
  test('goes one way only, if only one end is said', () => {
    const many: Params = { points: { kind: 'number', doc: '', from: 0 }, depth: { kind: 'number', doc: '', to: 0, unit: 'ft' } }
    expect(paramFaults('It', many, { points: 1000, depth: -1000 })).toEqual([])
    expect(paramFaults('It', many, { points: -1, depth: 1 })).toEqual(['It: "points" is -1, and it goes 0 or more.', 'It: "depth" is 1, and it goes 0 ft or less.'])
  })
  test('is filled up with what is usual', () => {
    expect(withDefaults(STORM, { thunder: 'far', strength: 0 })).toEqual({ every: [18, 55], strength: 0, strikes: 1, sky: 'calm', thunder: 'far' })
  })
})
describe('what a script says about its parameters', () => {
  test('may be nothing at all', () => { expect([declarationFaults('It', {}), declarationFaults('It', STORM), paramFaults('It', {}, {})]).toEqual([[], [], []]) })
  test('is looked at, so that no control shows nonsense', () => {
    const wrong = (param: object) => declarationFaults('It', { x: { kind: 'number', doc: '', ...param } as never })[0]
    expect(wrong({ kind: 'slider' })).toContain('of the kind "slider", which nobody knows. There are: number, share, span')
    expect(wrong({ from: 5, to: 5 })).toContain('"from" has to be less than "to"')
    expect(wrong({ from: 0, to: 5, default: 6 })).toBe('It: the parameter "x": its default is 6, and it goes from 0 to 5.')
    expect(wrong({ kind: 'choice' })).toContain('needs "options"')
    expect(wrong({ options: ['a'] })).toContain('has to be a choice')
    expect(wrong({ kind: 'text', from: 1 })).toContain('is no number')
    expect(wrong({ step: 0 })).toContain('more than 0')
  })
})
test('a slider goes in steps that people would choose', () => {
  const step = (from: number, to: number, kind: 'number' | 'share' = 'number') => stepOf({ kind, doc: '', from, to })
  expect([step(0, 100), step(3, 120), step(0, 24), step(0, 1), step(0, 1, 'share'), step(-1, 1), step(0, 5000), step(0.5, 4)]).toEqual([1, 2, 1, 0.01, 0.01, 0.02, 50, 0.05])
  expect(stepOf({ kind: 'number', doc: '', from: 0, to: 24, step: 0.5 })).toBe(0.5)
})
