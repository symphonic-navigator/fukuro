// Hidden things: noticed in passing, found by searching, shown by a story.
import { describe, expect, it } from 'vitest'
import { defineHandler, hide, loadGame, notice, reveal, saveGame, setNoticing, type BattleMap, type Secret } from '../src/index.ts'
import { contentOf, openField, pack, Table } from '../src/testing.ts'
import { content, definitions, handlers, soldier, table } from './fixtures.ts'

const door = (x: number, y: number, more: Partial<Secret> = {}) => ({ id: 'door', name: 'Secret door', text: 'It smells of cheese.', at: { x, y, layer: 0 }, side: 'heroes', skill: 'spot', dc: 15, range: 30, ...more })
/** A hero at (2,2) whose bonus is 0, an enemy far away, and a hidden door. */
function scene(secret: ReturnType<typeof door>, options: { map?: BattleMap; hero?: object; t?: Table; dice?: number[] } = {}) {
  const { t = table(), map = openField(40, 20) } = options
  const a = t.hero(soldier('A', options.hero))
  const b = t.monster('creature.brute')
  t.edit((w) => hide(w, secret))
  t.dice(20, 1, ...(options.dice ?? []))
  t.do({ type: 'start-combat', map, unaware: [], positions: { [a]: { x: 2, y: 2, layer: 0 }, [b]: { x: 35, y: 18, layer: 0 } } })
  return { t, a, b, found: () => t.state.secrets['door']!.found, step: (...xs: number[]) => t.do({ type: 'move', actor: a, path: xs.map((x) => ({ x, y: 2, layer: 0 })) }) }
}

describe('noticing something in passing', () => {
  it('rolls when it comes into range; every 10 feet make it harder by 1', () => {
    // 30 feet away: DC 15 + 3.
    const { t, a, found } = scene(door(8, 2), { dice: [18] })
    expect(found()).toBe(a)
    expect(t.happened('found')).toEqual([expect.objectContaining({ who: a, secret: 'door', name: 'Secret door', at: { x: 8, y: 2, layer: 0 }, check: expect.objectContaining({ skill: 'skill.spot', natural: 18, total: 18, dc: 18 }) })])
    expect(scene(door(8, 2), { dice: [17] }).found()).toBeNull()
  })
  it('shows that somebody looked in vain, but not what was there or how near they came', () => {
    const { t, a } = scene(door(8, 2), { dice: [2] })
    expect(t.happened('noticed-nothing')).toEqual([{ type: 'noticed-nothing', seq: expect.any(Number), who: a, skill: 'skill.spot', natural: 2, bonus: 0, total: 2, parts: expect.any(Array) }])
    expect([...t.happened('found'), ...t.happened('check'), ...t.happened('roll')]).toEqual([])
  })
  it('keeps the roll to itself if the skill says so, and one thing can decide otherwise', () => {
    const quiet = () => new Table(contentOf(pack('test', definitions, handlers), pack('x', [{ id: 'skill.spot', name: 'Spot', ability: 'wis', tags: ['senses'], passive: 'hidden' }], [], { without: ['skill.spot'] })))
    expect(scene(door(8, 2), { dice: [2], t: quiet() }).t.happened('noticed-nothing')).toEqual([])
    expect(scene(door(8, 2), { dice: [18], t: quiet() }).t.happened('found')).toMatchObject([{ secret: 'door', check: null }])
    expect(scene(door(8, 2, { passive: 'shown' }), { dice: [2], t: quiet() }).t.happened('noticed-nothing')).toHaveLength(1)
    expect(scene(door(8, 2, { passive: 'hidden' }), { dice: [2] }).t.happened('noticed-nothing')).toEqual([])
  })
  it('rolls again each time 10 feet are gained, and not in between or on the way back', () => {
    const { t, a, step, found } = scene(door(8, 2), { dice: [1, 2, 3, 4] })
    const tried = () => t.state.secrets['door']!.tried[a]
    expect(tried()).toBe(3)
    step(3)
    expect(tried()).toBe(2)
    const dice = JSON.stringify(t.state.dice)
    step(4)
    expect([tried(), JSON.stringify(t.state.dice)]).toEqual([2, dice])
    t.turnOf(a)
    step(3, 2)
    expect(JSON.stringify(t.state.dice)).toBe(dice)
    t.turnOf(a).dice(16)
    step(3, 4, 5)
    // 15 feet away: DC 16.
    expect(found()).toBe(a)
  })
  it('needs range, a free line of sight and open eyes', () => {
    const wall = { ...openField(40, 20), walls: Array.from({ length: 20 }, (_, y) => `5,${y}`) }
    expect(scene(door(9, 2), { dice: [20] }).found()).toBeNull()
    expect(scene(door(8, 2), { dice: [20], map: wall }).found()).toBeNull()
    expect(scene(door(8, 2, { range: 0 }), { dice: [20] }).found()).toBeNull()
    const blind = new Table(contentOf(pack('test', definitions, handlers), pack('x', [{ id: 'feature.dark', name: 'Dark', kind: 'feat', rules: [{ rule: 'blind', set: true }] }])))
    expect(scene(door(3, 2), { dice: [20], t: blind, hero: { feats: ['feature.dark'] } }).found()).toBeNull()
  })
  it('is only for the side that does not know of it', () => {
    const { t, found } = scene(door(35, 17), { dice: [20, 20] })
    expect(found()).toBeNull()
    expect(t.state.secrets['door']!.tried).toEqual({})
  })
  it('never asks a question, which would give the secret away', () => {
    const { t, found } = scene(door(8, 2), { dice: [2], hero: { feats: ['feature.reroll'] }, t: new Table(contentOf(pack('test', definitions, [
      ...handlers.filter((h) => h.name !== 'offer-reroll'),
      defineHandler({ name: 'offer-reroll', on: 'roll.after', doc: 'x', run(ctx, event) { if (event.purpose !== 'initiative' && ctx.askYesNo('reroll', ctx.self, 'Again?')) event.countsAs = 20 } }),
    ]))) })
    expect(t.last?.status).toBe('done')
    expect(found()).toBeNull()
  })
  it('happens in games without the skill too: then only a story can show it', () => {
    const t = new Table(contentOf(pack('test', definitions, handlers), pack('x', [], [], { without: ['skill.spot'] })))
    const { a, found } = scene(door(8, 2), { dice: [20], t })
    expect(found()).toBeNull()
    t.edit((w) => reveal(w, 'door', a))
    expect(t.happened('found')).toMatchObject([{ secret: 'door', check: null }])
    t.edit((w) => reveal(w, 'door', a))
    expect(t.happened('found')).toEqual([])
  })
  it('is remembered in a saved game', () => {
    const { t } = scene(door(8, 2), { dice: [2] })
    const loaded = loadGame(saveGame(t.state), content)
    expect(loaded.ok && loaded.state.secrets).toEqual(t.state.secrets)
  })
})

describe('searching', () => {
  it('is a move action, reaches 10 feet, and can be repeated', () => {
    const { t, a, found } = scene(door(4, 2, { range: 0 }))
    t.dice(15).do({ type: 'search', actor: a })
    expect(t.happened('searched')).toEqual([expect.objectContaining({ who: a, found: [] })])
    expect(t.happened('noticed-nothing')).toEqual([])
    expect(t.state.encounter!.turns[a]).toMatchObject({ standard: 1, move: 0 })
    // 10 feet away: DC 16.
    t.dice(16).do({ type: 'search', actor: a })
    expect(found()).toBe(a)
    expect(t.refused({ type: 'search', actor: a })).toBe('no move action left')
  })
  it('does not reach farther', () => {
    const { t, a, found } = scene(door(5, 2, { range: 0 }))
    t.dice(20).do({ type: 'search', actor: a })
    expect(found()).toBeNull()
  })
  it('tells features and stories', () => {
    const t = new Table(contentOf(pack('test', definitions, handlers), pack('x', [{ id: 'feature.curious', name: 'Curious', kind: 'feat', on: { 'secret.found': { handler: 'rejoice' } } }],
      [defineHandler({ name: 'rejoice', on: 'secret.found', doc: 'x', run(ctx) { ctx.note('knew it') } })])))
    const { a } = scene(door(3, 2, { range: 0 }), { t, hero: { feats: ['feature.curious'] } })
    t.dice(15).do({ type: 'search', actor: a })
    expect(t.happened('note')).toMatchObject([{ who: a, text: 'knew it' }])
  })
})

describe('one try for everybody at each level', () => {
  /** Two heroes side by side, the hidden door 30 feet from the first one and out of range for the second. */
  const company = (dice: number[], secret: Partial<Secret> = {}, hero: object = {}, t = table()) => {
    const [a, b] = [t.hero(soldier('A')), t.hero(soldier('B', hero))]
    const foe = t.monster('creature.brute')
    t.edit((w) => { hide(w, door(8, 2, { dc: 5, ...secret })); setNoticing(w, 'once-a-level') })
    t.dice(20, 19, 1, ...dice)
    t.do({ type: 'start-combat', map: openField(40, 20), unaware: [], positions: { [a]: { x: 2, y: 2, layer: 0 }, [b]: { x: 1, y: 2, layer: 0 }, [foe]: { x: 35, y: 18, layer: 0 } } })
    const secretNow = () => t.state.secrets['door']!
    return { t, a, b, secretNow, step: (...xs: number[]) => t.do({ type: 'move', actor: a, path: xs.map((x) => ({ x, y: 2, layer: 0 })) }) }
  }
  it('all of them roll as soon as one sees the place, and the distance does not count', () => {
    // 30 feet away it would be DC 8 otherwise.
    const { t, a, b, secretNow } = company([3, 5])
    expect(secretNow().found).toBe(b)
    expect(t.happened('found')).toMatchObject([{ who: b, check: { natural: 5, dc: 5 }, others: [{ who: a, natural: 3, success: false }] }])
    expect(t.happened('noticed-nothing')).toEqual([])
  })
  it('whoever has the best total has found it', () => {
    const { t, a, b } = company([12, 7])
    expect(t.happened('found')).toMatchObject([{ who: a, check: { natural: 12 }, others: [{ who: b, natural: 7, success: true }] }])
  })
  it('nobody rolls again before the next level, however near they come', () => {
    const { t, a, b, step, secretNow } = company([4, 4])
    expect(secretNow()).toMatchObject({ found: null, rolled: { [a]: 1, [b]: 1 }, tried: {} })
    expect(t.happened('noticed-nothing').map((e) => e.who)).toEqual([a, b])
    const dice = JSON.stringify(t.state.dice)
    step(3, 4, 5)
    expect(JSON.stringify(t.state.dice)).toBe(dice)
    // Only one of them has learned something, so only this one looks again.
    t.edit((w) => { w.creature(b).progressions[0]!.level = 2 })
    t.dice(5).edit((w) => notice(w, a))
    expect(secretNow()).toMatchObject({ found: b, rolled: { [a]: 1, [b]: 2 } })
  })
  it('is remembered in a saved game, and an older one simply has a new try', () => {
    const { t, a } = company([4, 4])
    const loaded = loadGame(saveGame(t.state), content)
    expect(loaded.ok && [loaded.state.secrets, loaded.state.noticing]).toEqual([t.state.secrets, 'once-a-level'])
    t.edit((w) => { delete w.state.secrets['door']!.rolled })
    t.dice(5, 1).edit((w) => notice(w, a))
    expect(t.state.secrets['door']!.found).toBe(a)
  })
  it('keeps the rolls to itself if the thing says so', () => {
    const { t } = company([4, 5], { passive: 'hidden' })
    expect(t.happened('found')).toMatchObject([{ check: null }])
    expect(t.happened('found')[0]).not.toHaveProperty('others')
  })
  it('goes back to the rulebook at once', () => {
    const { t, a, secretNow } = company([4, 4])
    t.edit((w) => setNoticing(w, null))
    // 30 feet away: DC 5 + 3.
    t.dice(8).edit((w) => notice(w, a))
    expect(secretNow().found).toBe(a)
  })
})
