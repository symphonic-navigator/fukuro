// The dice of sneaking as the player sees them: what fell, how it stands, and what a place is worth before anybody goes there.
import { expect, it } from 'vitest'
import type { EventOf, GameEvent } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { act, creptThrows, describe, groundOf, prepare, SceneSchema, sceneWorld, sneakingSquares, spotsFor, standings, type Order, type RunDeps, type RunEvent, type StoryWorld, type Throw } from '../src/index.ts'

const content = loadRules()
const open = (creatures: object[], { seed = 4, light = 'dim', walls = [] as object[] } = {}) => {
  const scene = SceneSchema.parse({ name: 'test', size: [30, 20], light, walls, creatures })
  const deps: RunDeps = { scene, content, ground: groundOf(scene, (asset) => ({ blocks: asset === 'wall' ? 'sight' : 'none', x: 0.5, y: 0.5 })) }
  const { ids, state } = prepare(scene, content, { seed })
  let world: StoryWorld = sceneWorld(deps, { ids, state } as never)
  const events: RunEvent[] = []
  const t = {
    deps, ids, get world() { return world }, set world(next) { world = next }, events,
    order(order: Order) { const done = act(world, order, deps); if (!done.ok) throw new Error(done.because); world = done.world; events.push(...done.events) },
    pass(beats: number) { for (let i = 0; i < beats; i++) t.order({ do: 'pass', beats: 1 }) },
    crept: () => events.flatMap((e) => (e.type === 'rules' && e.event.type === 'crept' ? [e.event as EventOf<'crept'> & GameEvent] : [])),
    here: (key = 'pell') => spotsFor(world, deps, ids[key]!, [world.places[ids[key]!]!])[0]!,
  }
  return t
}
const pell = (at: [number, number]) => ({ key: 'pell', hero: hero('rogue', 5), at })
const mira = (at: [number, number]) => ({ key: 'mira', hero: hero('fighter', 3), at })
const guard = (at: [number, number], more = {}) => ({ key: 'guard', hero: hero('fighter', 1), side: 'monsters', at, ...more })
const corner = [pell([14, 4]), guard([18, 6])]

it('a roll on tiptoe is told once, with everything it is made of, and the outcome is what the numbers say', () => {
  const outcomes = new Set<string>()
  for (let seed = 1; seed <= 20; seed++) {
    const t = open(corner, { seed })
    t.order({ do: 'sneak', on: true })
    t.pass(10)
    const [first, ...more] = t.crept()
    expect(first).toMatchObject({ who: t.ids['pell'], by: t.ids['guard'], thrown: ['stealth', 'perception'], seen: true })
    const { stealth, perception, far, feet, outcome } = first!
    for (const it of [stealth, perception]) expect(it.natural + it.parts.filter((p) => p.counts).reduce((sum, p) => sum + p.value, 0)).toBe(it.total)
    // Core Rulebook p. 102: 1 less for every 10 feet, and whoever listens wins a tie.
    expect(far).toBe(Math.floor(feet / 10))
    expect(outcome === 'unnoticed').toBe(stealth.total > perception.total - far)
    expect(more.every((e) => e.thrown.length === 0)).toBe(true)
    outcomes.add(outcome)
    expect(describe(first!, t.world.game, content)!.text).toMatch(/sneaks.*Stealth \d+ .\d+ = \d+ vs Perception/)
  }
  expect(outcomes.size).toBeGreaterThan(1)
})
it('the dice are thrown anew after a minute, and not before', () => {
  const t = open([pell([14, 4]), guard([18, 6])], { seed: 2 })
  t.order({ do: 'sneak', on: true })
  t.pass(5)
  const rolls = () => t.crept().filter((e) => e.thrown.includes('stealth')).length
  expect(rolls()).toBe(1)
  expect(standings(t.world, t.deps)[0]!.dice!.left).toBe(60)
  t.pass(300)
  expect(standings(t.world, t.deps)[0]!.dice!.left).toBe(30)
  expect(rolls()).toBe(1)
  t.pass(310)
  expect(rolls()).toBe(2)
})
it('whoever lies in wait is not given away by their dice', () => {
  const t = open([mira([14, 4]), guard([18, 6], { hero: hero('rogue', 10), hides: true })])
  t.order({ do: 'sneak', on: true })
  expect(t.here('mira').is).toBe('free')
  t.pass(5)
  expect(t.world.spotted).toEqual([])
  expect(Object.keys(t.world.rolls).length).toBeGreaterThan(0)
  expect(t.crept()).toEqual([])
  expect(standings(t.world, t.deps)).toEqual([])
})
it('the worst of several heroes falls as a die, the others stand in the note, and the paint never lies', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const t = open([pell([14, 4]), mira([14, 5]), guard([18, 6])], { seed })
    t.order({ do: 'sneak', on: true })
    t.pass(5)
    const all = t.crept()
    const [theirs, ours] = creptThrows(all, t.world.game) as [Throw, Throw]
    const worst = all.reduce((a, b) => (a.stealth.total - a.perception.total + a.far <= b.stealth.total - b.perception.total + b.far ? a : b))
    expect(ours).toMatchObject({ who: worst.who, title: 'Stealth', total: worst.stealth.total, good: worst.outcome === 'unnoticed' })
    expect(ours.faces[ours.natural - 1] !== 'm').toBe(ours.good)
    // The first die only says what to beat.
    expect(theirs).toMatchObject({ who: worst.by, title: 'Perception', total: worst.perception.total, goal: null, plain: true, word: `${ours.goal! - 1} to beat` })
    // Falling alone it is painted like any other, and wins where the hero loses.
    const [alone] = creptThrows([{ ...worst, thrown: ['perception'] }], t.world.game)
    expect(alone!.good).toBe(!ours.good)
    expect(alone!.faces[alone!.natural - 1] !== 'm').toBe(alone!.good)
    if (all.length > 1) expect(ours.note).toMatch(/Also: /)
  }
})
it('in full view no roll helps, in dim light the dice decide, and behind a wall nobody is seen', () => {
  const day = open(corner, { light: 'normal' })
  day.order({ do: 'sneak', on: true })
  expect(day.here()).toMatchObject({ is: 'seen', chance: 0, by: day.ids['guard'] })
  expect(standings(day.world, day.deps)).toMatchObject([{ view: 'plain', dice: null }])
  const night = open(corner)
  night.order({ do: 'sneak', on: true })
  expect(night.here()).toMatchObject({ is: 'risky', how: 'light', stealth: null, perception: null })
  const far = open([pell([2, 2]), guard([26, 18])], { walls: [{ asset: 'wall', from: [14, 0], to: [14, 20] }] })
  far.order({ do: 'sneak', on: true })
  expect(far.here().is).toBe('free')
})
it('the chance before the roll is what the dice then do', () => {
  const t = open(corner)
  t.order({ do: 'sneak', on: true })
  const { chance } = t.here()
  t.pass(5)
  const { stealth, perception, far } = t.crept()[0]!
  const faces = Array.from({ length: 20 }, (_, i) => i + 1)
  const good = faces.flatMap((ours) => faces.filter((theirs) => ours + stealth.bonus > theirs + perception.bonus - far)).length
  expect(chance).toBe(Math.round(good / 4))
})
it('once the dice lie a place is safe or lost, and the squares say the same', () => {
  const seen = new Set<string>()
  for (let seed = 1; seed <= 24; seed++) {
    const t = open([mira([14, 4]), guard([18, 6])], { seed })
    t.order({ do: 'sneak', on: true })
    t.pass(5)
    if (t.crept()[0]!.outcome === 'aware') continue
    const good = t.crept()[0]!.outcome === 'unnoticed'
    expect(t.here('mira').is).toBe(good ? 'safe' : 'lost')
    const squares = sneakingSquares(t.world, t.deps, t.ids['mira']!)
    expect(squares[good ? 'hidden' : 'watched']).toContain('14,4')
    expect(squares.glimpsed).toEqual([])
    seen.add(t.here('mira').is)
  }
  expect(seen.size).toBe(2)
})
it('asking what a place is worth throws nothing', () => {
  const t = open(corner)
  t.order({ do: 'sneak', on: true })
  const before = JSON.stringify(t.world)
  sneakingSquares(t.world, t.deps, t.ids['pell']!)
  standings(t.world, t.deps)
  expect(JSON.stringify(t.world)).toBe(before)
})
