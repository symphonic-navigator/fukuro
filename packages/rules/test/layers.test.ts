// Floors above each other, thin walls, gaps and ladders.
import { describe, expect, it } from 'vitest'
import { loadGame, previewAttack, saveGame, space, type BattleMap, type Point } from '../src/index.ts'
import { openField } from '../src/testing.ts'
import { content, soldier, table } from './fixtures.ts'

const at = (x: number, y: number, layer = 0): Point => ({ x, y, layer })
/** A bridge 10 feet up, from 2,3 to 7,3, with a stair at its west end: 0,3 is ground, 1,3 is 5 feet up. */
const bridge = (): BattleMap => ({
  ...openField(10, 8),
  heights: { '1,3': 5, ...Object.fromEntries([2, 3, 4, 5, 6, 7].map((x) => [`${x},3,1`, 10])) },
  links: [{ from: '1,3', to: '2,3,1', kind: 'step', cost: 5 }],
  ledges: ['1,3|2,3', '1,2|1,3', '1,3|1,4'],
})
const placed = (map: BattleMap, hero: Point, enemy: Point) => {
  const t = table()
  const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
  t.fight({ [mira]: [hero.x, hero.y], [brute]: [enemy.x, enemy.y] }, map).turnOf(mira)
  t.edit((w) => { Object.assign(w.state.encounter!.positions, { [mira]: hero, [brute]: enemy }) })
  return { t, mira, brute }
}

describe('a bridge in a fight', () => {
  it('is reached over the stair, not from below', () => {
    const { t, mira } = placed(bridge(), at(0, 3), at(9, 7))
    const reached = t.look((w) => space.reachable(w, mira, 30))
    // 0,3 → 1,3 → 2,3 above → 3,3 above: three steps of 5 feet.
    expect(reached.get('3,3,1')).toMatchObject({ cost: 15, path: [at(1, 3), at(2, 3, 1), at(3, 3, 1)] })
    expect(reached.get('3,3')!.path.every((p) => p.layer === 0)).toBe(true)
    // Under the bridge nobody comes up.
    expect(t.refused({ type: 'move', actor: mira, path: [at(1, 3), at(2, 3)] })).toBe('the path is blocked')
    t.do({ type: 'move', actor: mira, path: [at(1, 3), at(2, 3, 1), at(3, 3, 1)] })
    expect(t.state.encounter!.positions[mira]).toEqual(at(3, 3, 1))
  })
  it('lets two stand above each other without touching', () => {
    const { t, mira, brute } = placed(bridge(), at(4, 3, 1), at(4, 3))
    expect(t.look((w) => w.distance(mira, brute))).toBe(10)
    expect(t.refused({ type: 'attack', actor: mira, target: brute })).toBe('out of reach')
    expect(t.look((w) => space.hasLine(space.map(w), [at(4, 3, 1)], [at(4, 3)]))).toBe(false)
  })
  it('lets somebody look down from its edge', () => {
    const m = bridge()
    expect(space.hasLine(m, [at(4, 3, 1)], [at(4, 5)])).toBe(true)
    // One more direction: 10 feet on the map and 10 feet down are two diagonals.
    expect(space.distanceOf(m, [at(4, 3, 1)], [at(4, 5)])).toBe(15)
  })
  it('keeps a fireball on its own floor if the floor is in between', () => {
    const wide: BattleMap = { ...openField(8, 8), heights: Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`${i % 8},${Math.floor(i / 8)},1`, 10])) }
    const hit = space.burst(wide, at(4, 4), 20)
    expect(hit.length).toBeGreaterThan(40)
    expect(hit.every((p) => p.layer === 0)).toBe(true)
    expect(space.burst(wide, at(4, 4, 1), 20).every((p) => p.layer === 1)).toBe(true)
  })
})

describe('thin walls', () => {
  const wall = (kind: 'edges' | 'ledges'): BattleMap => ({ ...openField(6, 3), [kind]: ['2,0|3,0', '2,1|3,1', '2,2|3,2'] })
  it('stop steps, looks and blows', () => {
    const { t, mira, brute } = placed(wall('edges'), at(2, 1), at(3, 1))
    expect(t.look((w) => space.reachable(w, mira, 100).has('4,1'))).toBe(false)
    expect(t.look((w) => space.hasLine(space.map(w), [at(2, 1)], [at(3, 1)]))).toBe(false)
    expect(t.refused({ type: 'attack', actor: mira, target: brute })).toBe('no line of effect')
  })
  it('of which only a railing is left can be looked over', () => {
    const { t, mira } = placed(wall('ledges'), at(2, 1), at(3, 1))
    expect(t.look((w) => space.reachable(w, mira, 100).has('4,1'))).toBe(false)
    expect(t.look((w) => space.hasLine(space.map(w), [at(2, 1)], [at(3, 1)]))).toBe(true)
  })
})

describe('gaps and ladders', () => {
  it('squeezing costs double, and 4 on attacks and AC', () => {
    const map: BattleMap = { ...openField(6, 3), walls: ['2,0', '2,2'], tight: ['2,1'] }
    const { t, mira, brute } = placed(map, at(1, 1), at(3, 1))
    expect(t.look((w) => space.pathCost(w, mira, [at(2, 1)]))).toBe(10)
    const slot = { weapon: 'unarmed', label: '', penalty: 0, offHand: false }
    const view = () => t.look((w) => [previewAttack(w, { attacker: mira, target: brute, slot }).bonus, previewAttack(w, { attacker: brute, target: mira, slot }).ac])
    const [bonus, ac] = view()
    t.edit((w) => { w.state.encounter!.positions[mira] = at(2, 1) })
    expect(view()).toEqual([bonus! - 4, ac! - 4])
  })
  it('a ladder costs what the map says, and leads both ways unless it does not', () => {
    const upstairs = { ...openField(5, 5), heights: { '3,2,1': 10, '4,2,1': 10 } }
    const { t, mira } = placed({ ...upstairs, links: [{ from: '2,2', to: '3,2,1', kind: 'ladder', cost: 40 }] }, at(2, 2), at(0, 0))
    expect(t.look((w) => space.reachable(w, mira, 60)).get('4,2,1')).toMatchObject({ cost: 45 })
    t.do({ type: 'move', actor: mira, path: [at(3, 2, 1)] })
    expect(t.state.encounter!.positions[mira]).toEqual(at(3, 2, 1))
    expect(t.look((w) => space.reachable(w, mira, 40)).has('2,2')).toBe(true)
  })
})

describe('a window into a larger place', () => {
  it('keeps the numbers of the place', () => {
    const { t, mira } = placed({ ...openField(5, 5), origin: [20, 30] }, at(22, 32), at(24, 34))
    const reached = t.look((w) => space.reachable(w, mira, 100))
    expect(reached.has('20,30')).toBe(true)
    expect([...reached.keys()].every((k) => { const { x, y } = space.fromKey(k); return x >= 20 && x < 25 && y >= 30 && y < 35 })).toBe(true)
  })
})

describe('older saves', () => {
  it('get layers instead of elevations, everywhere', () => {
    const { t, mira } = placed(openField(), at(3, 3), at(9, 7))
    const old = JSON.parse(saveGame(t.state).replaceAll('"layer":0', '"elevation":0'))
    old.version = 2
    old.state.formatVersion = 2
    const loaded = loadGame(JSON.stringify(old), content)
    expect(loaded).toMatchObject({ ok: true })
    expect(loaded.ok && loaded.state.encounter!.positions[mira]).toEqual(at(3, 3))
  })
})

describe('falling', () => {
  const drop = (feet: number, dice: number[]) => {
    const t = table()
    const mira = t.hero(soldier('Mira'))
    const before = t.hp(mira)
    t.dice(...dice).do({ type: 'fall', actor: mira, feet })
    return { lost: before - t.hp(mira), prone: t.has(mira, 'feature.prone') }
  }
  it('costs 1d6 for each full 10 feet, and throws to the ground', () => {
    expect(drop(9, [6])).toEqual({ lost: 0, prone: false })
    expect(drop(10, [4])).toEqual({ lost: 4, prone: true })
    expect(drop(25, [2, 3])).toEqual({ lost: 5, prone: true })
  })
})

describe('little light', () => {
  const lit = (extra: Partial<BattleMap>) => {
    const { t, mira, brute } = placed({ ...openField(10, 5), ...extra }, at(1, 1), at(2, 1))
    const chance = () => t.look((w) => previewAttack(w, { attacker: mira, target: brute, slot: { weapon: Object.keys(w.state.items).find((i) => { const { where } = w.state.items[i]!; return where.at === 'worn' && where.creature === mira })!, label: 'attack', penalty: 0, offHand: false } }).veil)
    return { t, mira, chance }
  }
  it('hides: 20 percent when it is dim, 50 in the dark', () => {
    expect(lit({}).chance()).toBeNull()
    expect(lit({ dim: ['2,1'] }).chance()).toEqual({ chance: 20, why: 'dim' })
    expect(lit({ dark: ['2,1'] }).chance()).toEqual({ chance: 50, why: 'dark' })
    // The own place does not matter.
    expect(lit({ dark: ['1,1'] }).chance()).toBeNull()
  })
  it('does not hide from eyes that are made for it', () => {
    const { t, mira, chance } = lit({ dark: ['2,1'] })
    t.edit((w) => w.applyFeature(mira, 'feature.night-eyes', { source: mira }))
    expect(chance()).toBeNull()
  })
})
