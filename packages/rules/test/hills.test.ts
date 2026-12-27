// The higher ground: numbers from the rulebook, "Attack Roll Modifiers" and "Hills Terrain".
import { expect, it } from 'vitest'
import { previewAttack, space, type BattleMap, type Point } from '../src/index.ts'
import { openField } from '../src/testing.ts'
import { soldier, table } from './fixtures.ts'

const at = (x: number, y: number): Point => ({ x, y, layer: 0 })
/** Rises to the right: 5 feet for each square from 2 to 4, then flat at 15 feet up to 6, and down over a cliff. */
const slope = (steep: boolean): BattleMap => {
  const squares = [2, 3, 4, 5, 6].flatMap((x) => Array.from({ length: 5 }, (_, y) => [`${x},${y}`, Math.min(15, (x - 1) * 5)] as const))
  return { ...openField(12, 5), heights: Object.fromEntries(squares), solid: squares.map(([key]) => key), ...(steep ? { steep: squares.filter(([, h]) => h < 15).map(([key]) => key) } : {}), ledges: [0, 1, 2, 3, 4].map((y) => `6,${y}|7,${y}`) }
}
const placed = (map: BattleMap, hero: [number, number], enemy: [number, number]) => {
  const t = table()
  const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
  t.fight({ [mira]: hero, [brute]: enemy }, map).turnOf(mira)
  return { t, mira, brute }
}
it('going up a steep slope costs double, going down and along does not', () => {
  const up = placed(slope(true), [1, 2], [11, 0])
  const reached = up.t.look((w) => space.reachable(w, up.mira, 100))
  // Three steps onto the slope and off it at 10 feet each, then one of 5.
  expect(reached.get('4,2')!.cost).toBe(30)
  expect(reached.get('5,2')!.cost).toBe(35)
  expect(up.t.look((w) => space.pathCost(w, up.mira, [at(2, 2), at(3, 2)]))).toBe(20)
  const down = placed(slope(true), [5, 2], [11, 0])
  expect(down.t.look((w) => space.reachable(w, down.mira, 100)).get('1,2')!.cost).toBe(20)
  const along = placed(slope(true), [3, 0], [11, 0])
  expect(along.t.look((w) => space.reachable(w, along.mira, 100)).get('3,2')!.cost).toBe(10)
  const gentle = placed(slope(false), [1, 2], [11, 0])
  expect(gentle.t.look((w) => space.reachable(w, gentle.mira, 100)).get('4,2')!.cost).toBe(15)
})
it('whoever strikes down gets +1 in melee, whoever strikes up gets nothing', () => {
  const bonus = (hero: [number, number], enemy: [number, number]) => {
    const { t, mira, brute } = placed(slope(true), hero, enemy)
    return t.look((w) => previewAttack(w, { attacker: mira, target: brute, slot: { weapon: 'unarmed', label: '', penalty: 0, offHand: false } })).parts.find((p) => p.label === 'higher ground')?.value
  }
  expect([bonus([3, 2], [2, 2]), bonus([2, 2], [3, 2]), bonus([5, 2], [6, 2])]).toEqual([1, undefined, undefined])
})
it('nobody shoots through a hill', () => {
  const map = slope(true)
  expect(space.hasLine(map, [at(0, 2)], [at(9, 2)])).toBe(false)
  expect(space.hasLine(map, [at(0, 2)], [at(5, 2)])).toBe(true)
  expect(space.hasLine(map, [at(6, 2)], [at(9, 2)])).toBe(true)
  // Without the ground below it would be a bridge.
  const { solid: _, ...bridge } = { ...map, heights: Object.fromEntries(Object.entries(map.heights!).map(([key]) => [key, 15])) }
  expect(space.hasLine(bridge, [at(0, 2)], [at(9, 2)])).toBe(true)
})
