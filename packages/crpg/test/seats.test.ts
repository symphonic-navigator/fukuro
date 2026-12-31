// Chairs, benches and who sits on them.
import { describe, expect, it } from 'vitest'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { beginFight, endFight, groundOf, prepare, sceneFaults, SceneSchema, sceneWorld, seatFor, restsHere, seatOf, seatsOf, type Footprint, type Land } from '../src/index.ts'

const content = loadRules()
const bench: Footprint = { blocks: 'none', x: 0.9, y: 0.2, seats: [{ at: [-0.6, 0.1], height: 2, facing: 0 }, { at: [0.6, 0.1], height: 2, facing: 0 }] }
const footprint = (id: string): Footprint => (id === 'bench' ? bench : { blocks: 'none', x: 0, y: 0 })
const inn = (props: object[], sits: object, more: object[] = [], land?: string) => SceneSchema.parse({
  name: 'inn', story: 'inn', size: [12, 10], props, ...(land ? { land } : {}),
  creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 5] }, { key: 'host', hero: hero('cleric', 1), character: 'character.host', at: [6, 2], sits }, ...more],
})
const near = (seat: { at: readonly number[] } | undefined, x: number, y: number) => { expect(seat!.at[0]).toBeCloseTo(x, 5); expect(seat!.at[1]).toBeCloseTo(y, 5) }

describe('seats', () => {
  it('turn, move and grow with their thing', () => {
    const seats = (more: object) => seatsOf(groundOf(inn([{ key: 'b', asset: 'bench', at: [5, 5], ...more }], { on: 'b' }), footprint))
    near(seats({})[1], 5.6, 5.1)
    expect(seats({})[1]).toMatchObject({ on: 'b', number: 2, facing: 0, height: 2 })
    // A quarter turn: what lay toward greater x lies toward greater y, and whoever looked there looks toward smaller x.
    near(seats({ turn: 90 })[1], 4.9, 5.6)
    expect(seats({ turn: 90 })[1]!.facing).toBe(-90)
    near(seats({ scale: 2 })[1], 6.2, 5.2)
    expect(seats({ scale: 2 })[1]!.height).toBe(4)
  })
  it('of a landscape have names of their own, and the closer one counts', () => {
    const land: Land = { blocks: () => 'none', rough: () => false, seats: { bench: [{ at: [3, 3], height: 2, facing: 45 }] } }
    const ground = groundOf(inn([{ key: 'bench', asset: 'bench', at: [7, 2.5] }], { on: 'bench' }, [], 'land.inn'), footprint, () => land)
    near(seatFor(seatsOf(ground), { at: [3, 3], sits: { on: 'bench', seat: 1 } }), 3, 3)
    near(seatFor(seatsOf(ground), { at: [6, 2], sits: { on: 'bench', seat: 1 } }), 6.4, 2.6)
  })
  it('are left by whoever walks, joins the party, dies or has gone away', () => {
    const scene = inn([{ key: 'b', asset: 'bench', at: [7, 2.4] }], { on: 'b' })
    const deps = { scene, content, ground: groundOf(scene, footprint) }
    const prepared = prepare(scene, content, { seed: 4 })
    const world = sceneWorld(deps, prepared)
    const id = prepared.ids['host']!
    const of = (change: (w: typeof world) => void) => { const copy = structuredClone(world); change(copy); return seatOf(copy, scene, deps.ground, id) }
    near(of(() => {})!, 6.4, 2.5)
    expect(seatOf(world, scene, deps.ground, prepared.ids['brana']!)).toBeNull()
    expect(of((w) => { w.places[id]!.x += 3 })).toBeNull()
    expect(of((w) => { w.game.creatures[id]!.dead = true })).toBeNull()
    expect(of((w) => { w.game.party.push({ ...w.game.party[0]!, creature: id }) })).toBeNull()
  })
  it('are kept during and after a fight by whoever takes no part in it', () => {
    const scene = inn([{ key: 'b', asset: 'bench', at: [7, 2.4] }], { on: 'b' }, [{ key: 'thug', monster: 'creature.goblin', at: [3, 7] }])
    const deps = { scene, content, ground: groundOf(scene, footprint) }
    const prepared = prepare(scene, content, { seed: 4 })
    const before = sceneWorld(deps, prepared)
    const [host, thug] = [prepared.ids['host']!, prepared.ids['thug']!]
    const begun = beginFight(before, [thug], deps)
    if (!begun.ok) throw new Error(begun.reason)
    expect(begun.state.encounter!.positions[host]).toBeUndefined()
    near(seatOf(begun.world, scene, deps.ground, host)!, 6.4, 2.5)
    expect(seatOf({ ...begun.world, brawl: { ...begun.world.brawl!, sides: { ...begun.world.brawl!.sides, [host]: 'bystanders' } } }, scene, deps.ground, host)).toBeNull()
    const over = structuredClone(begun.state)
    Object.assign(over.encounter!, { winner: 'heroes', outcome: 'won' })
    near(seatOf(endFight(begun.world, over, deps), scene, deps.ground, host)!, 6.4, 2.5)
  })
  it('are not needed by whoever rests on the ground, until they go along or walk away', () => {
    const plain = inn([], { on: 'b' })
    const scene = { ...plain, creatures: plain.creatures.map((c) => (c.key === 'host' ? { ...c, sits: undefined, rests: true } : c)) }
    const prepared = prepare(scene, content, { seed: 4 })
    const world = sceneWorld({ scene, content, ground: groundOf(scene, footprint) }, prepared)
    const id = prepared.ids['host']!
    const of = (change: (w: typeof world) => void) => { const copy = structuredClone(world); change(copy); return restsHere(copy, scene, id) }
    expect(of(() => {})).toBe(true)
    expect(restsHere(world, scene, prepared.ids['brana']!)).toBe(false)
    expect(of((w) => { w.places[id]!.x += 3 })).toBe(false)
    expect(of((w) => { w.game.party.push({ ...w.game.party[0]!, creature: id }) })).toBe(false)
  })
  it('that do not exist, are taken or too far away are faults', () => {
    const faults = (props: object[], sits: object, more: object[] = []) => { const scene = inn(props, sits, more); return sceneFaults(scene, groundOf(scene, footprint)).filter((it) => /sits|seat/.test(it)) }
    const b = { key: 'b', asset: 'bench', at: [7, 2.4] }
    expect(faults([b], { on: 'b' })).toEqual([])
    expect(faults([b], { on: 'c' })[0]).toContain('nothing here with that name has a seat. There are: b.')
    expect(faults([b], { on: 'b', seat: 3 })[0]).toContain('sits on seat 3 of "b", which has 2')
    expect(faults([b], { on: 'b' }, [{ key: 'thug', monster: 'creature.goblin', character: 'character.thug', at: [6, 3], sits: { on: 'b' } }])[0]).toContain('but so does "host"')
    expect(faults([{ ...b, at: [2, 8] }], { on: 'b' })[0]).toContain('too far from its seat')
  })
})
