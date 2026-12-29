import { expect, test } from 'vitest'
import { Hands, TooFewFingers } from '../src/hands.ts'
import { strainOf, type Done } from '../src/strain.ts'

/** Does all of this with one pair of hands. */
function done(...deeds: [what: string, run: (hands: Hands) => void, more?: Partial<Done>][]): Done[] {
  const hands = new Hands(() => {})
  return deeds.map(([what, run, more]) => {
    hands.effort = { presses: 0, holds: 0, uses: [], reaches: 0, dropped: 0 }
    let impossible: string | undefined
    try { run(hands) } catch (error) { if (!(error instanceof TooFewFingers)) throw error; impossible = error.message }
    return { what, uses: hands.effort.uses, impossible, ...more }
  })
}
const levels = (deeds: Done[]) => strainOf(deeds).map((it) => it.level)

test('dark red: one deed wants two things of one finger at the same moment', () => {
  expect(levels(done(['chord', (h) => { h.hold('lt'); h.tap('lb') }]))).toContain('dark red')
  expect(levels(done(['chord', (h) => { h.hold('x'); h.push('right', { x: 1, y: 0 }) }]))).toContain('dark red')
})
test('red: one deed makes a finger change over, L1 and L2 as well as stick and cross', () => {
  expect(levels(done(['twice', (h) => { h.tap('lb'); h.tap('lt') }]))).toEqual(['red'])
  expect(levels(done(['twice', (h) => { h.push('left', { x: 1, y: 0 }); h.tap('up') }]))).toEqual(['red'])
  // Two different fingers.
  expect(levels(done(['both', (h) => { h.tap('lb'); h.tap('rb') }]))).toEqual([])
})
test('orange: only what is frequent, on Options or Create', () => {
  expect(levels(done(['map', (h) => h.tap('back'), { often: true }]))).toEqual(['orange'])
  expect(levels(done(['help', (h) => h.tap('back')]))).toEqual([])
})
test('yellow: two deeds after each other make a thumb change over, but not from button to button', () => {
  const [walk, sneak] = [(h: Hands) => h.push('left', { x: 1, y: 0 }), (h: Hands) => h.tap('down')]
  expect(strainOf(done(['Walk', walk], ['Sneak', sneak]))).toEqual([{ level: 'yellow', what: 'Walk, then Sneak', why: 'left thumb: from left stick to cross' }])
  expect(levels(done(['a', (h) => h.tap('a')], ['x', (h) => h.tap('x')], ['up', (h) => h.tap('up')], ['left', (h) => h.tap('left')]))).toEqual([])
  // There was time, or something else was done in between.
  expect(levels(done(['Walk', walk], ['Sneak', sneak, { calm: true }]))).toEqual([])
  expect(levels(done(['Walk', walk], ['Talk', (h) => h.tap('a')], ['Sneak', sneak]))).toEqual([])
})
test('a wheel that is held open and chosen from with the stick is easy', () => {
  expect(levels(done(['Walk', (h) => h.push('left', { x: 0, y: 1 })], ['Gear', (h) => { h.hold('rt'); h.push('left', { x: 1, y: 0 }); h.release('rt') }]))).toEqual([])
})
