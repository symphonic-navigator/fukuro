// Light, sound, and people who walk their rounds.
import { describe, expect, it } from 'vitest'
import { buildGround, hearing, layRound, lightAt, roundAt, type Ground, type GroundPlan, type Lighting, type Location, type RoundPlan } from '../src/index.ts'
import { block, floor, wall } from './rooms.ts'

const at = (g: Ground, x: number, y: number, height = 0): Location => g.locate(x, y, height)!
const NOW = { objects: {} }
const lit = (more: Partial<Lighting>): Lighting => ({ open: 'dark', roofed: 'dark', sources: [], ...more })

describe('light', () => {
  const g = buildGround({ size: [40, 10], shapes: [floor([40, 10])] })
  // A torch: normal light 20 feet wide, and one step brighter for 20 feet more. 4 and 8 squares.
  const torch = { at: at(g, 2, 5), feet: 20 }
  it('of a torch reaches 20 feet, and a little of it 40', () => {
    const light = lit({ sources: [torch] })
    expect([5, 6, 6.1, 10, 10.1].map((x) => lightAt(g, at(g, x, 5), light, NOW))).toEqual(['normal', 'normal', 'dim', 'dim', 'dark'])
  })
  it('makes a dim place normal in its outer ring, and never brighter than normal', () => {
    const light = lit({ open: 'dim', sources: [torch] })
    expect([3, 9, 11].map((x) => lightAt(g, at(g, x, 5), light, NOW))).toEqual(['normal', 'normal', 'dim'])
    expect(lightAt(g, at(g, 9, 5), lit({ open: 'normal', sources: [torch] }), NOW)).toBe('normal')
    expect(lightAt(g, at(g, 3, 5), lit({ open: 'bright', sources: [torch] }), NOW)).toBe('bright')
  })
  it('is held up by walls and by closed doors, but not by a low wall', () => {
    const plan: GroundPlan = {
      size: [20, 10], shapes: [floor([20, 10]), wall([5, 0], [5, 4], 0.5), wall([5, 6], [5, 10], 0.5)],
      gates: [{ object: 'door', shape: { kind: 'solid', area: { at: [5, 5], size: [0.5, 2] }, bottom: 0, top: 10, blocks: 'sight' }, when: ['closed'] }],
    }
    const room = buildGround(plan)
    const light = lit({ sources: [{ at: at(room, 3, 5), feet: 20 }] })
    expect(lightAt(room, at(room, 6, 5), light, { objects: { door: 'open' } })).toBe('normal')
    expect(lightAt(room, at(room, 6, 5), light, { objects: { door: 'closed' } })).toBe('dark')
    const low = buildGround({ size: [20, 10], shapes: [floor([20, 10]), block([5, 5], [0.5, 10])] })
    expect(lightAt(low, at(low, 6, 5), lit({ sources: [{ at: at(low, 3, 5), feet: 20 }] }), NOW)).toBe('normal')
  })
  it('is another one under a roof', () => {
    const roof = buildGround({ size: [10, 10], shapes: [floor([10, 10]), { kind: 'floor', area: { at: [7, 5], size: [6, 10] }, height: 10 }] })
    const light = lit({ open: 'bright', roofed: 'normal' })
    expect([lightAt(roof, at(roof, 1, 5), light, NOW), lightAt(roof, at(roof, 7, 5), light, NOW), lightAt(roof, at(roof, 7, 5, 10), light, NOW)]).toEqual(['bright', 'normal', 'bright'])
  })
})

describe('sound', () => {
  /** Three rooms in a row, 6 squares each, with a door in each wall. */
  const plan: GroundPlan = {
    size: [18, 6], shapes: [floor([18, 6]), ...[6, 12].flatMap((x) => [wall([x, 0], [x, 2], 0.5), wall([x, 4], [x, 6], 0.5)])],
    gates: ['a', 'b'].map((object, i) => ({ object, shape: { kind: 'solid', area: { at: [6 + i * 6, 3], size: [0.5, 2] }, bottom: 0, top: 10, blocks: 'sight' as const }, when: ['closed', 'locked'], opens: ['closed'] })),
  }
  const g = buildGround(plan)
  const far = (x: number, y: number, objects: Record<string, string>) => hearing(g, at(g, 1, 3), 200, { objects })(at(g, x, y))
  it('goes as far as the way', () => {
    expect(far(3, 3, { a: 'open', b: 'open' })).toBeCloseTo(10, 0)
    // Straight through both doors.
    expect(far(17, 3, { a: 'open', b: 'open' })).toBeCloseTo(80, 0)
    // Around the corner of the doorway it is further than the straight line through the wall.
    expect(far(7, 0.5, { a: 'open', b: 'open' })).toBeGreaterThan(33)
  })
  it('loses 50 feet in every closed door', () => {
    expect(far(17, 3, { a: 'closed', b: 'open' })).toBeCloseTo(130, 0)
    expect(far(17, 3, { a: 'closed', b: 'locked' })).toBeCloseTo(180, 0)
  })
  it('does not go through walls, and ends where it is too quiet', () => {
    const walled = buildGround({ size: [12, 6], shapes: [floor([12, 6]), wall([6, 0], [6, 6], 0.5)] })
    expect(hearing(walled, at(walled, 1, 3), 500, NOW)(at(walled, 8, 3))).toBe(Infinity)
    expect(hearing(g, at(g, 1, 3), 30, { objects: { a: 'open', b: 'open' } })(at(g, 17, 3))).toBe(Infinity)
  })
  it('comes up from below and down from above', () => {
    const gallery = buildGround({ size: [10, 6], shapes: [floor([10, 6]), { kind: 'floor', area: { at: [2, 3], size: [4, 6] }, height: 10 }] })
    // 4 squares and 10 feet of height.
    const heard = hearing(gallery, at(gallery, 6, 3), 100, NOW)(at(gallery, 2, 3, 10))
    expect(heard).toBeGreaterThan(20)
    expect(heard).toBeLessThan(35)
  })
})

describe('a round', () => {
  const g = buildGround({ size: [30, 10], shapes: [floor([30, 10])] })
  const plan = (more: Partial<RoundPlan> = {}): RoundPlan => ({ route: 'there-and-back', pace: 0.1, points: [{ at: at(g, 2, 5), wait: 0 }, { at: at(g, 12, 5), wait: 50, does: 'look-around' }, { at: at(g, 22, 5), wait: 20 }], ...more })
  it('goes there and back, with its stops', () => {
    const round = layRound(g, plan(), NOW)!
    // Twice 20 squares at 0.1 are 400 beats; the stop in the middle counts twice, the one at the end once.
    expect(round.beats).toBeCloseTo(400 + 100 + 20)
    const x = (beat: number) => roundAt(round, beat).at.x
    expect([0, 50, 100, 149, 150, 250, 269, 370, 419, 520].map((b) => Math.round(x(b)))).toEqual([2, 7, 12, 12, 12, 22, 22, 12, 12, 2])
    expect(roundAt(round, 120)).toMatchObject({ does: 'look-around', walks: false })
    expect(roundAt(round, 50)).toMatchObject({ walks: true, facing: 90 })
    expect(roundAt(round, 440).facing).toBe(-90)
  })
  it('goes in a circle', () => {
    const round = layRound(g, plan({ route: 'circle' }), NOW)!
    expect(round.beats).toBeCloseTo(400 + 70)
  })
  it('is the same after any time, as if it had really been walked', () => {
    const round = layRound(g, plan(), NOW)!
    const { at: soon } = roundAt(round, 77)
    const { at: late } = roundAt(round, 77 + 1000 * round.beats)
    expect(late.x).toBeCloseTo(soon.x, 4)
  })
  it('is none if there is no way', () => {
    const walled = buildGround({ size: [12, 6], shapes: [floor([12, 6]), wall([6, 0], [6, 6], 0.5)] })
    expect(layRound(walled, { route: 'circle', pace: 0.1, points: [{ at: at(walled, 1, 3), wait: 0 }, { at: at(walled, 9, 3), wait: 0 }] }, NOW)).toBe(null)
  })
  it('knows the doors on its way', () => {
    const hall = buildGround({
      size: [12, 6], shapes: [floor([12, 6]), wall([6, 0], [6, 2], 0.5), wall([6, 4], [6, 6], 0.5)],
      gates: [{ object: 'door', shape: { kind: 'solid', area: { at: [6, 3], size: [0.5, 2] }, bottom: 0, top: 10, blocks: 'sight' }, when: ['closed', 'locked'], opens: ['closed'] }],
    })
    const round = layRound(hall, { route: 'there-and-back', pace: 0.1, points: [{ at: at(hall, 1, 3), wait: 0 }, { at: at(hall, 11, 3), wait: 0 }] }, { objects: { door: 'locked' } })!
    // The door stands 5 squares away: 50 beats.
    expect(round.doors).toMatchObject([{ object: 'door' }, { object: 'door' }])
    expect(round.doors[0]!.beat).toBeGreaterThan(40)
    expect(round.doors[0]!.beat).toBeLessThan(50)
  })
})
