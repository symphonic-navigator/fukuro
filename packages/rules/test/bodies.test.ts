// Whoever lies on the ground is no obstacle. The rulebook: one may move through the square of a helpless creature, and end the move there.
import { describe, expect, it } from 'vitest'
import { reachable, squaresOf, keyOf } from '../src/space.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import type { BattleMap } from '../src/index.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const more = [
  { id: 'feature.mountain', name: 'Mountain of Flesh', kind: 'monster-ability', rules: [{ rule: 'body-blocks', set: true }] },
]
const content = contentOf(pack('bodies', [...definitions, ...more], handlers))
/** A corridor one square wide. */
const corridor: BattleMap = { width: 10, height: 1, walls: [], obstacles: [], difficult: [] }
const set = (lies: 'dying' | 'dead', features: string[] = []) => {
  const t = new Table(content)
  const mira = t.hero(soldier('Mira'))
  const brute = t.monster('creature.brute')
  const other = t.monster('creature.brute')
  t.fight({ [mira]: [2, 0], [brute]: [3, 0], [other]: [9, 0] }, corridor)
  t.edit((w) => {
    for (const f of features) w.applyFeature(brute, f, { source: brute })
    if (lies === 'dead') w.kill(brute, mira)
    else w.damage({ target: brute, source: mira, parts: [{ amount: w.hp(brute) + 1, type: 'slashing', label: 'test' }] })
  })
  expect(t.look((w) => [w.creature(brute).dead, w.isUp(brute)])).toEqual([lies === 'dead', false])
  const ways = () => t.look((w) => reachable(w, mira, 30))
  return { t, mira, brute, ways }
}

describe('bodies on the ground', () => {
  for (const lies of ['dying', 'dead'] as const) {
    it(`one walks over somebody ${lies}, and may stop there`, () => {
      const { t, mira, ways } = set(lies)
      expect(ways().get('3,0')).toMatchObject({ cost: 5, canStop: true })
      expect(ways().get('5,0')).toMatchObject({ cost: 15, canStop: true })
      t.do({ type: 'move', actor: mira, path: [{ x: 3, y: 0, layer: 0 }] })
      expect(t.state.encounter!.positions[mira]).toMatchObject({ x: 3, y: 0 })
    })
    it(`a creature whose body blocks is still in the way when it is ${lies}`, () => {
      expect([...set(lies, ['feature.mountain']).ways().keys()].sort()).toEqual(['0,0', '1,0', '2,0'])
    })
  }
  it('whoever gets up under somebody rolls aside', () => {
    const { t, mira, brute } = set('dying')
    t.do({ type: 'move', actor: mira, path: [{ x: 3, y: 0, layer: 0 }] })
    t.edit((w) => w.heal(brute, 20, brute))
    expect(t.look((w) => w.isUp(brute))).toBe(true)
    expect(t.state.encounter!.positions[mira]).toMatchObject({ x: 3, y: 0 })
    expect(t.look((w) => squaresOf(w, brute).map(keyOf))).not.toContain('3,0')
  })
})
