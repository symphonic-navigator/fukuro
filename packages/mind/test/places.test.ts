// Places, posts, things to use, and the orders of a script.
import { describe, expect, it } from 'vitest'
import { openField } from '@fukuro/rules/testing'
import type { PlaceSeen } from '../src/index.ts'
import { arena, type Fighter } from './help.ts'

const barrel = (at: string) => ({ name: 'Barrel', squares: [at], breaks: { ac: 3, hp: 3, hardness: 0, weak: ['fire'], action: 'action.barrel-of-fire-oil' } })
const archer = (at: [number, number], like: object = {}): Fighter => ({ is: 'fighter:3', at, side: 'monsters', like: { kind: 'kind.humanoid', traits: ['trait.archer'], ...like } })
const steady = { values: { temperature: 0 } }

describe('14. an enemy uses a pillar, a barrel and a lever because it is worth it, not because it was told to', () => {
  const withBow = (g: ReturnType<typeof arena>, name: string) => {
    const id = g.ids[name]!
    g.board.edit((w) => { for (const i of Object.values(w.state.items)) if (i.where.at === 'worn' && i.where.creature === id && ['main-hand', 'off-hand'].includes(i.where.slot)) i.where = { at: 'carried', creature: id } })
    g.board.edit((w) => { const bow = Object.values(w.state.items).find((i) => i.where.at === 'carried' && i.where.creature === id && w.content.item(i.base).weapon?.melee === false); if (!bow) throw new Error('no bow'); bow.where = { at: 'worn', creature: id, slot: 'main-hand' } })
    g.plan()
    return g
  }
  it('the barrel: two heroes stand beside it, so the arrow goes there', () => {
    const near = withBow(arena({ foe: archer([3, 10], steady), a: { is: 'fighter:3', at: [14, 10] }, b: { is: 'cleric:3', at: [14, 11] } }, { things: { oil: barrel('15,10') }, map: { ...openField(24, 20), obstacles: ['15,10'] } }), 'foe').turnOf('foe').ask('foe')
    expect(near.intention!.what).toMatchObject({ kind: 'smash', thing: 'oil' })
    // Nobody is there: then it is only a barrel.
    const far = withBow(arena({ foe: archer([3, 10], steady), a: { is: 'fighter:3', at: [14, 2] }, b: { is: 'cleric:3', at: [14, 3] } }, { things: { oil: barrel('15,14') }, map: { ...openField(24, 20), obstacles: ['15,14'] } }), 'foe').turnOf('foe').ask('foe')
    expect(far.intention!.what.kind).not.toBe('smash')
  })
  it('and not if its own friends stand there', () => {
    const g = withBow(arena({ foe: archer([3, 10], steady), a: { is: 'fighter:3', at: [14, 10] }, f1: { is: 'creature.orc', at: [14, 11] }, f2: { is: 'creature.orc', at: [16, 10] }, f3: { is: 'creature.orc', at: [16, 11] } }, { things: { oil: barrel('15,10') }, map: { ...openField(24, 20), obstacles: ['15,10'] } }), 'foe')
    expect(g.turnOf('foe').ask('foe').intention!.what.kind).not.toBe('smash')
  })
  const lever = { name: 'Lever', squares: ['5,10'], state: 'up', use: { cost: 'move', next: { up: 'down' }, drops: { down: { '14,10': 20, '15,10': 20, '14,11': 20, '15,11': 20 } } } }
  it('the lever: it drops the bridge with two heroes on it, and leaves it alone with nobody there', () => {
    const on = arena({ foe: { is: 'creature.goblin', at: [6, 10], like: steady }, a: { is: 'fighter:3', at: [14, 10] }, b: { is: 'cleric:3', at: [15, 10] } }, { things: { lever } })
    expect(on.turnOf('foe').ask('foe').intention!.what).toMatchObject({ kind: 'operate', thing: 'lever' })
    on.play(1)
    expect(on.state.encounter!.fixtures['lever']!.state).toBe('down')
    const off = arena({ foe: { is: 'creature.goblin', at: [6, 10], like: steady }, a: { is: 'fighter:3', at: [14, 4] }, b: { is: 'cleric:3', at: [15, 4] } }, { things: { lever } })
    expect(off.turnOf('foe').ask('foe').intention!.what.kind).not.toBe('operate')
  })
  it('a wolf has no hands for it', () => {
    const g = arena({ foe: { is: 'creature.wolf', at: [6, 10], like: steady }, a: { is: 'fighter:3', at: [14, 10] }, b: { is: 'cleric:3', at: [15, 10] } }, { things: { lever } })
    expect(g.turnOf('foe').ask('foe').command.type).not.toBe('operate')
  })
  it('the pillar: an archer who shoots back looks for cover', () => {
    const map = { ...openField(24, 20), walls: ['6,9', '6,11'] }
    const g = withBow(withBow(arena({ foe: archer([4, 5], { values: { temperature: 0, tactics: 1 } }), a: { is: 'fighter:3', at: [13, 10] } }, { map }), 'a'), 'foe').turnOf('foe')
    const { command, considered } = g.ask('foe')
    expect(command.type).toBe('move')
    expect(considered[0]!.because.map((r) => r.why)).toContain('cover')
  })
})

describe('places', () => {
  const loft: PlaceSeen = { key: 'loft', means: ['meaning.shoot'], squares: ['7,14'], room: 1 }
  it('somebody who shoots goes to a good place to shoot, and only if there is room', () => {
    const go = (friend: [number, number]) => {
      const g = arena({ foe: { is: 'wizard:3', at: [5, 10], side: 'monsters', like: steady }, a: { is: 'fighter:3', at: [15, 10] }, f: { is: 'creature.orc', at: friend } }, { more: { places: () => [loft] } })
      return g.turnOf('foe').ask('foe')
    }
    const free = go([2, 2])
    expect(free.considered[0]).toMatchObject({ from: { x: 7, y: 14 } })
    expect(free.considered[0]!.because).toContainEqual(expect.objectContaining({ why: 'good-place', about: 'meaning.shoot' }))
    expect(go([7, 14]).considered.every((c) => c.because.every((r) => r.why !== 'good-place'))).toBe(true)
  })
  it('whoever has a post goes there, stays there, and does not run', () => {
    const post = () => ({ squares: ['2,2'], reach: 5 })
    let crew = ''
    const g = arena({ crew: { is: 'creature.goblin', at: [8, 10], like: { traits: ['trait.coward'], ...steady } }, a: { is: 'fighter:5', at: [12, 10] } }, { more: { postOf: (_w, id) => (id === crew ? post() : null) } })
    crew = g.ids['crew']!
    g.hurt('crew', 4)
    for (let i = 0; i < 4; i++) {
      g.turnOf('crew')
      while (g.state.encounter!.order[g.state.encounter!.current]!.creature === g.ids['crew']) g.next()
    }
    const at = g.state.encounter!.positions[g.ids['crew']!]!
    expect(Math.max(Math.abs(at.x - 2), Math.abs(at.y - 2))).toBeLessThanOrEqual(1)
    expect(g.said.some((s) => s.what === 'flees')).toBe(false)
  })
  it('nobody who thinks stays where a stone is about to come down', () => {
    const g = arena({ foe: { is: 'creature.goblin', at: [10, 10], like: { values: { temperature: 0, tactics: 1 } } }, a: { is: 'fighter:5', at: [1, 1] } }, { things: { c: { name: 'Catapult', squares: ['1,2'], use: { cost: '1-round', action: 'action.catapult-stone' } } } })
    g.board.turnOf(g.ids['a']!).do({ type: 'operate', actor: g.ids['a']!, thing: 'c', at: { x: 10, y: 10, layer: 0 } })
    const { command, considered } = g.turnOf('foe').ask('foe')
    expect(['move', 'step', 'charge']).toContain(command.type)
    expect(considered[0]!.because.map((r) => r.why)).not.toContain('about-to-strike-here')
  })
})

describe('the orders of a script', () => {
  const foes = { foe: { is: 'creature.goblin', at: [6, 10], like: steady }, a: { is: 'fighter:3', at: [8, 10] }, b: { is: 'cleric:3', at: [8, 11] } } satisfies Record<string, Fighter>
  it('21. a script that tries to walk through a wall fails without harm', () => {
    const map = { ...openField(24, 20), walls: ['5,10'] }
    let me = ''
    const g = arena(foes, { map, more: { orders: (_w, id) => (id === me ? { command: { type: 'move', actor: id, path: [{ x: 5, y: 10, layer: 0 }, { x: 4, y: 10, layer: 0 }] } } : null) } })
    me = g.ids['foe']!
    const before = g.state
    const thought = g.turnOf('foe').ask('foe')
    expect(thought.said).toContainEqual({ who: me, what: 'order-refused', about: 'the path is blocked' })
    // It thinks for itself, and does something sensible.
    expect(thought.command).not.toMatchObject({ path: [{ x: 5 }, { x: 4 }] })
    expect(thought.considered.length).toBeGreaterThan(1)
    expect(before.encounter!.positions[me]).toEqual({ x: 6, y: 10, layer: 0 })
  })
  it('an order that is possible is carried out, but not without end', () => {
    let me = ''
    const g = arena(foes, { more: { orders: (_w, id) => (id === me ? { command: { type: 'total-defense', actor: id } } : null) } })
    me = g.ids['foe']!
    expect(g.turnOf('foe').ask('foe').command.type).toBe('total-defense')
    // Its standard action is gone then, and the script has to accept that.
    g.next()
    expect(g.ask('foe').command.type).not.toBe('total-defense')
  })
  it('it cannot give orders in the turn of somebody else', () => {
    const g = arena(foes, { more: { orders: (w) => ({ command: { type: 'end-turn', actor: w.present().find((x) => w.creature(x).side === 'heroes')! } }) } })
    expect(g.turnOf('foe').ask('foe').said[0]).toMatchObject({ what: 'order-refused' })
  })
  it('points move the choice', () => {
    const choose = (points: Record<string, number>) => arena(foes, { more: { orders: () => ({ points }) } }).turnOf('foe').ask('foe')
    const g = arena(foes)
    const [a, b] = [g.ids['a']!, g.ids['b']!]
    expect(choose({ [a]: 3 }).intention!.what.target).toBe(a)
    expect(choose({ [b]: 3 }).intention!.what.target).toBe(b)
  })
})
