import { describe, expect, it } from 'vitest'
import { alone, basis, curve, drop, duplicate, dropKeys, flatten, followAgain, followersOf, keysOf, momentsOf, needsOf, put, shiftKeys, soften, stretch, valueAt, type Library, type Movement } from '../src/index.ts'

const movement = (more: Partial<Movement>): Movement => ({ name: 'Sway', seconds: 2, loop: true, needs: [], marks: [], keys: {}, notes: [], ...more })
const SWAY: Library = { sway: movement({ keys: { 'hips.sideways': [[0, 0], [1, 10], [2, 0]], 'head.turn': [[0, 5], [1, -5], [2, 5]] }, marks: [{ at: 1, name: 'hits' }] }) }
const NOD: Library = { nod: movement({ name: 'Nod', loop: false, keys: { 'head.nod': [[0, 0], [0.5, 30], [2, 0]] } }), talk: movement({ name: 'Talk', recording: 'talk' }) }

describe('the curve through keys', () => {
  it('goes through each key and never past one', () => {
    const keys = [[0, 0], [0.4, 0], [0.5, 10], [1, 10], [2, 3]] as const
    for (const [at, value] of keys) expect(curve(keys, at, 2, false)).toBeCloseTo(value)
    // A foot that stands from 0 to 0.4 does not sink into the ground before it leaves it.
    for (let t = 0; t <= 2; t += 0.01) { expect(curve(keys, t, 2, false)).toBeGreaterThanOrEqual(0); expect(curve(keys, t, 2, false)).toBeLessThanOrEqual(10.000001) }
    for (let t = 0; t <= 0.4; t += 0.05) expect(curve(keys, t, 2, false)).toBe(0)
  })
  it('of a loop has no corner where the end meets the beginning', () => {
    const keys = [[0, 0], [0.5, 10], [1.5, -10], [2, 0]] as const
    const speed = (t: number) => (curve(keys, t + 0.001, 2, true) - curve(keys, t, 2, true)) / 0.001
    expect(speed(0)).toBeCloseTo(speed(1.998), 0)
    expect(speed(0)).toBeGreaterThan(5)
    // Without a loop it begins at rest.
    expect((curve(keys, 0.001, 2, false) - curve(keys, 0, 2, false)) / 0.001).toBeLessThan(0.2)
  })
  it('of nothing is the usual place, and on a recording no correction', () => {
    expect(valueAt(NOD, 'nod', 'right-hand.height', 1)).toBe(96)
    expect(valueAt(NOD, 'talk', 'right-hand.height', 1)).toBe(0)
  })
})
describe('changing keys', () => {
  it('sets the key that is close, or makes a new one', () => {
    const near = put(NOD, 'nod', 'head.nod', 0.53, 20)
    expect(near['nod']!.keys['head.nod']).toEqual([[0, 0], [0.5, 20], [2, 0]])
    expect(put(NOD, 'nod', 'head.nod', 1, 7)['nod']!.keys['head.nod']).toEqual([[0, 0], [0.5, 30], [1, 7], [2, 0]])
    // What was there before is as it was.
    expect(NOD['nod']!.keys['head.nod']).toEqual([[0, 0], [0.5, 30], [2, 0]])
  })
  it('of a loop keeps end and beginning together, from both sides', () => {
    expect(put(SWAY, 'sway', 'hips.sideways', 0, 4)['sway']!.keys['hips.sideways']).toEqual([[0, 4], [1, 10], [2, 4]])
    expect(put(SWAY, 'sway', 'hips.sideways', 2, 6)['sway']!.keys['hips.sideways']).toEqual([[0, 6], [1, 10], [2, 6]])
    expect(put(SWAY, 'sway', 'chest.lean', 1, 8)['sway']!.keys['chest.lean']).toEqual([[0, 0], [1, 8], [2, 0]])
  })
  it('a first correction of a recording holds from start to end, until somebody sets a key', () => {
    const once = put(NOD, 'talk', 'right-hand.height', 1, 6)
    expect(once['talk']!.keys['right-hand.height']).toEqual([[0, 6]])
    expect(put(once, 'talk', 'right-hand.height', 0.5, 9)['talk']!.keys['right-hand.height']).toEqual([[0, 9]])
    expect(put(once, 'talk', 'right-hand.height', 1, 3, true)['talk']!.keys['right-hand.height']).toEqual([[0, 6], [1, 3], [2, 6]])
  })
  it('moves keys between their neighbors, but not the first and the last', () => {
    const moved = shiftKeys(NOD, 'nod', ['head.nod'], 0.5, 1.99)
    expect(moved.at).toBe(1.96)
    expect(moved.all['nod']!.keys['head.nod']![1]).toEqual([1.96, 30])
    expect(shiftKeys(NOD, 'nod', ['head.nod'], 0, 1).at).toBe(0)
  })
  it('takes keys away, but leaves one number', () => {
    expect(dropKeys(NOD, 'nod', 'head', 0.5)['nod']!.keys['head.nod']).toEqual([[0, 0], [2, 0]])
    const flat = flatten(NOD, 'nod', 'head', (key) => (key === 'head.nod' ? 12 : 0))
    expect(flat['nod']!.keys['head.nod']).toEqual([[0, 12]])
    expect(dropKeys(flat, 'nod', 'head', 0)['nod']!.keys['head.nod']).toEqual([[0, 12]])
    expect(momentsOf(NOD, 'nod', 'head')).toEqual([0, 0.5, 2])
    expect(momentsOf(NOD, 'nod', 'chest')).toEqual([])
  })
  it('softer: the head arrives later than the hips, and all keys stay in order', () => {
    const soft = soften(SWAY, 'sway', 0.1)['sway']!.keys
    expect(soft['head.turn']).toEqual([[0, 5], [1.075, -5], [2, 5]])
    expect(soft['hips.sideways']).toEqual(SWAY['sway']!.keys['hips.sideways'])
    const far = soften(SWAY, 'sway', 9)['sway']!.keys['head.turn']!
    expect(far[1]![0]).toBeCloseTo(1.98)
  })
})
describe('copies', () => {
  const { all, id } = duplicate(SWAY, 'sway', { name: 'Sway, with a tail', follows: true, needs: ['tail'] })
  it('get a name for their file, and a first idea for what is new', () => {
    expect(id).toBe('sway-with-a-tail')
    expect(all[id]).toMatchObject({ follows: 'sway', needs: ['tail'], notes: [] })
    expect(Object.keys(all[id]!.keys)).toEqual(['tail.swing', 'tail.lift', 'tail.curl'])
    expect(needsOf(all, id)).toEqual(['tail'])
    expect(duplicate(all, 'sway', { name: 'Uses', follows: true }).id).toBe('uses-2')
  })
  it('that follow are corrected together with their original', () => {
    const corrected = put(all, 'sway', 'hips.sideways', 1, 3)
    expect(valueAt(corrected, id, 'hips.sideways', 1)).toBe(3)
    expect(basis(all, id)).toMatchObject({ seconds: 2, loop: true, marks: [{ at: 1, name: 'hits' }] })
  })
  it('have a part of their own as soon as somebody changes it, until they follow again', () => {
    const own = put(all, id, 'hips.sideways', 1, 7)
    expect(valueAt(put(own, 'sway', 'hips.sideways', 1, 3), id, 'hips.sideways', 1)).toBe(7)
    expect(keysOf(followAgain(own, id, 'hips'), id, 'hips.sideways')).toEqual(SWAY['sway']!.keys['hips.sideways'])
  })
  it('that stand on their own do not notice', () => {
    const own = duplicate(SWAY, 'sway', { name: 'Mine', follows: false })
    expect(own.all['mine']!.follows).toBeUndefined()
    expect(valueAt(put(own.all, 'sway', 'hips.sideways', 1, 3), 'mine', 'hips.sideways', 1)).toBe(10)
  })
  it('are stretched along, and survive when the original goes', () => {
    expect(followersOf(all, 'sway')).toEqual([id])
    const long = stretch(all, 'sway', 4)
    expect(long[id]!.keys['tail.swing']!.at(-1)).toEqual([4, 20])
    expect(long['sway']!.marks).toEqual([{ at: 2, name: 'hits' }])
    const left = drop(all, 'sway')
    expect(Object.keys(left)).toEqual([id])
    expect(left[id]).toMatchObject({ seconds: 2, loop: true, needs: ['tail'], marks: [{ at: 1, name: 'hits' }] })
    expect(left[id]!.follows).toBeUndefined()
    expect(valueAt(left, id, 'hips.sideways', 1)).toBe(10)
    expect(alone(all, id).keys['tail.swing']).toBeDefined()
  })
})
