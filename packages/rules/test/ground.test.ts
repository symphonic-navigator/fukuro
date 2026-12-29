// Ground of a made-up game: what lies there, who feels it, and what becomes of it.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { buildContent, CORE, defineHandler, execute, type AnyHandler, type GameState } from '../src/index.ts'
import { contentOf, openField, pack, Table } from '../src/testing.ts'
import { sortOut } from '../src/aside.ts'
import { definitions, handlers } from './fixtures.ts'

const grounds: object[] = [
  { id: 'ground.mud', name: 'Mud', difficult: true, touches: 'wet', touched: { fire: { becomes: 'ground.clay' }, electricity: { runs: true, hurts: 'half' } }, on: { 'ground.felt': { handler: 'tell' }, 'ground.left': { handler: 'tell' }, 'ground.gone': { handler: 'tell' } } },
  { id: 'ground.clay', name: 'Clay', lasts: 2, then: 'ground.mud' },
  { id: 'ground.straw', name: 'Straw', touched: { fire: { becomes: 'ground.blaze' } } },
  { id: 'ground.blaze', name: 'Blaze', lasts: 3, touches: 'fire', spreads: true, touched: { wet: { becomes: 'ground.fog' } }, on: { 'ground.felt': { handler: 'sear', params: { amount: 2 } } } },
  { id: 'ground.small-blaze', like: 'ground.blaze', name: 'Small Blaze', on: { 'ground.felt': { handler: 'sear', params: { amount: 1 } } }, touched: { wet: null } },
  { id: 'ground.odd-mud', name: 'Odd Mud', like: 'ground.mud', variant: 'odd' },
  { id: 'ground.odd-clay', name: 'Odd Clay', like: 'ground.clay', variant: 'odd', free: true },
  { id: 'ground.odd-blaze', name: 'Odd Blaze', like: 'ground.blaze', variant: 'odd', lasts: null },
  { id: 'ground.fog', name: 'Fog', in: 'air', lasts: 2, gives: 'feature.in-fog', touched: { cold: { becomes: 'ground.mud' } } },
  { id: 'ground.moss', name: 'Moss', state: { all: 0 }, each: { times: 0 }, on: { 'ground.felt': { handler: 'tally' } } },
  { id: 'ground.pillow', name: 'Pillow', on: { 'damage.taking': { handler: 'soften' } } },
  { id: 'ground.glue', name: 'Glue', on: { 'movement.entered-square': { handler: 'hold' } } },
  { id: 'feature.in-fog', name: 'In Fog', kind: 'condition', modifiers: [{ stat: 'ac', value: 3 }] },
  { id: 'feature.wings', name: 'Wings', kind: 'monster-ability', rules: [{ rule: 'flies', set: true }] },
  { id: 'creature.walker', name: 'Walker', cr: 1, type: 'humanoid', alignment: 'N', size: 'medium', speed: 40, scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, hitDice: 5, hitDie: 8, bab: 3, saves: { fort: 0, ref: 0, will: 0 } },
  { id: 'feature.tools', name: 'Tools', kind: 'monster-ability', actions: ['action.spill', 'action.soak', 'action.flare', 'action.dart', 'action.jolt'] },
  { id: 'action.spill', name: 'Spill', target: { kind: 'burst', range: 100, size: 5 }, pours: 'ground.mud' },
  { id: 'action.soak', name: 'Soak', target: { kind: 'burst', range: 100, size: 5 }, pours: { ground: 'ground.mud', duration: { rounds: 1 } } },
  { id: 'action.flare', name: 'Flare', target: { kind: 'burst', range: 100, size: 5 }, damage: [{ dice: '1d4', type: 'fire' }] },
  { id: 'action.dart', name: 'Dart', target: { kind: 'creature', range: 100 }, damage: [{ dice: '1d4', type: 'fire' }] },
  { id: 'action.jolt', name: 'Jolt', target: { kind: 'burst', range: 100, size: 5 }, damage: [{ dice: '1d8', type: 'electricity' }] },
]
const scripts: AnyHandler[] = [
  defineHandler({ name: 'tell', on: ['ground.felt', 'ground.left', 'ground.gone'], doc: 'Says it.', run(ctx, event, moment) { ctx.note(`${moment.slice(7)}${'how' in event ? ` ${event.how}` : ''}`) } }),
  defineHandler({ name: 'sear', on: 'ground.felt', doc: 'Hurts.', params: z.strictObject({ amount: z.number() }), run(ctx) { ctx.damage({ target: ctx.self, source: ctx.self, parts: [{ amount: ctx.params.amount, type: 'fire', label: 'Blaze' }], tags: ['ground'] }) } }),
  defineHandler({ name: 'tally', on: 'ground.felt', doc: 'Counts, for each and for all.', run(ctx) { ctx.each()['times'] = Number(ctx.each()['times']) + 1; ctx.instance.state['all'] = Number(ctx.instance.state['all']) + 1 } }),
  defineHandler({ name: 'soften', on: 'damage.taking', doc: 'Takes half away.', run(_, event) { event.amount /= 2 } }),
  defineHandler({ name: 'hold', on: 'movement.entered-square', doc: 'Ends the walk.', run(_, event) { event.stops = true } }),
]
const content = contentOf(pack('test', [...definitions, ...grounds], [...handlers, ...scripts]))
const at = (x: number, y: number) => ({ x, y, layer: 0 })
const k = (x: number, y: number) => `${x},${y}`
const row = (y: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => k(from + i, y))
function setup(places: [number, number][] = [[5, 5], [15, 15]], map = openField()) {
  const t = new Table(content)
  const ids = places.map((_, i) => t.monster('creature.walker', { side: i % 2 ? 'b' : 'a' }))
  t.edit((w) => { for (const id of ids) { w.applyFeature(id, 'feature.tools', { source: id }) } })
  t.fight(Object.fromEntries(ids.map((id, i) => [id, places[i]!])), map).turnOf(ids[0]!)
  const lay = (ground: string, squares: string[], options = {}) => t.edit((w) => w.ground.lay(ground, squares, options))
  const lying = (square: string) => t.look((w) => w.ground.at(square).map((p) => p.ground.id.slice(7)))
  const told = () => t.happened('note').map((n) => n.text)
  const walk = (id: string, ...way: [number, number][]) => t.do({ type: 'move', actor: id, path: way.map(([x, y]) => at(x, y)) })
  const use = (action: string, target: object) => t.do({ type: 'use', actor: ids[0]!, action, ...target } as never)
  return { t, ids, a: ids[0]!, b: ids[1]!, lay, lying, told, walk, use }
}

describe('what lies where', () => {
  it('a square has one floor and one air, and the newest wins', () => {
    const { t, lay, lying } = setup()
    lay('ground.mud', row(3, 0, 3))
    lay('ground.fog', row(3, 2, 4))
    expect([lying('1,3'), lying('2,3'), lying('4,3')]).toEqual([['mud'], ['mud', 'fog'], ['fog']])
    lay('ground.straw', row(3, 0, 2))
    expect([lying('2,3'), lying('3,3')]).toEqual([['straw', 'fog'], ['mud', 'fog']])
    lay('ground.straw', row(3, 0, 9))
    // Nothing is left of the mud, not even an empty entry.
    expect(Object.values(t.state.zones).map((z) => z.name).sort()).toEqual(['Fog', 'Straw'])
    expect(Object.values(t.state.instances).filter((i) => i.bearer.kind === 'zone')).toHaveLength(2)
  })
  it('lies on floors only', () => {
    const { lay, lying } = setup(undefined, { ...openField(), walls: ['4,4'] })
    lay('ground.mud', ['3,4', '4,4', '99,4'])
    expect([lying('3,4'), lying('4,4'), lying('99,4')]).toEqual([['mud'], [], []])
  })
  it('is slow to walk through if it says so', () => {
    const { t, a, lay } = setup()
    const far = row(5, 6, 14).map((_, i) => at(6 + i, 5))
    // 45 feet are fine with 40 feet a move, 90 are too many.
    expect(t.look((w) => execute(w.state, { type: 'move', actor: a, path: far }, content).status)).toBe('done')
    lay('ground.mud', row(5, 6, 14))
    expect(t.refused({ type: 'move', actor: a, path: far })).toMatch(/far/)
  })
  it('is saved, and read back as it was', () => {
    const { t, lay, lying } = setup()
    lay('ground.moss', ['5,5'])
    t.state = JSON.parse(JSON.stringify(t.state)) as GameState
    expect(lying('5,5')).toEqual(['moss'])
    expect(t.look((w) => w.ground.at('5,5')[0]!.instance.state)).toMatchObject({ all: 1 })
  })
})

describe('who feels it', () => {
  it('whoever has it come under them, walks onto it, or begins a turn there', () => {
    const { t, a, b, lay, told, walk } = setup()
    lay('ground.mud', ['5,5', '6,5'])
    expect(told()).toEqual(['felt laid'])
    // One round: once is enough.
    walk(a, [6, 5])
    expect(told()).toEqual([])
    t.do({ type: 'end-turn', actor: a })
    t.do({ type: 'end-turn', actor: b })
    expect(told()).toEqual(['felt began'])
    walk(a, [7, 5])
    expect(told()).toEqual(['left'])
    walk(a, [6, 5])
    expect(told()).toEqual([])
  })
  it('nobody is told of ground that others stand on', () => {
    const { t, b, lay, told } = setup()
    lay('ground.mud', ['5,5'])
    lay('ground.moss', ['15,15'])
    expect(told()).toEqual([])
    expect(t.look((w) => Object.keys(w.ground.under(b)[0]!.instance.state['$each'] as object))).toEqual([b])
  })
  it('remembers for each and for all, and the memory of somebody goes along to the next patch', () => {
    const { t, a, b, lay, walk } = setup([[5, 5], [6, 6]])
    lay('ground.moss', ['5,5', '6,6'])
    lay('ground.moss', ['7,5'])
    lay('ground.straw', ['6,5'])
    const memory = (square: string, id: string) => t.look((w) => (w.ground.at(square)[0]!.instance.state['$each'] as Record<string, object> | undefined)?.[id])
    expect([memory('5,5', a), memory('5,5', b)]).toEqual([{ times: 1 }, { times: 1 }])
    expect(t.look((w) => w.ground.at('5,5')[0]!.instance.state['all'])).toBe(2)
    lay('ground.moss', ['6,5'])
    walk(a, [6, 5])
    expect(memory('6,5', a)).toEqual({ times: 1 })
  })
  it('whoever flies feels only the air', () => {
    const { t, a, lay, told } = setup()
    t.edit((w) => w.applyFeature(a, 'feature.wings', { source: a }))
    const ac = t.stat(a, 'ac')
    lay('ground.mud', ['5,5'])
    expect(told()).toEqual([])
    lay('ground.fog', ['5,5'])
    expect(t.stat(a, 'ac')).toBe(ac + 3)
  })
  it('gives something only as long as somebody is on it', () => {
    const { t, a, b, lay, walk } = setup()
    const [here, there] = [t.stat(a, 'ac'), t.stat(b, 'ac')]
    lay('ground.fog', ['5,5'])
    expect([t.stat(a, 'ac'), t.stat(b, 'ac')]).toEqual([here + 3, there])
    walk(a, [6, 5])
    expect(t.stat(a, 'ac')).toBe(here)
    expect(t.has(a, 'feature.in-fog')).toBe(false)
  })
  it('can change the damage that is taken on it', () => {
    const { t, a, b, lay } = setup()
    lay('ground.pillow', ['5,5'])
    const hit = (target: string) => t.edit((w) => w.damage({ target, source: b, parts: [{ amount: 5, type: 'force', label: 'x' }] }))
    expect([hit(a), hit(b)]).toEqual([2, 5])
  })
  it('can end a walk', () => {
    const { t, a, lay, walk } = setup()
    lay('ground.glue', ['7,5'])
    walk(a, [6, 5], [7, 5], [8, 5])
    expect(t.state.encounter!.positions[a]).toEqual(at(7, 5))
  })
  it('says goodbye before it is gone', () => {
    const { t, a, lay, told } = setup()
    lay('ground.mud', ['5,5'])
    t.edit((w) => w.ground.clear(['5,5']))
    expect(told()).toEqual(['gone'])
    expect(t.happened('zone')).toMatchObject([{ name: 'Mud', gone: true }])
    expect(t.look((w) => w.ground.under(a))).toEqual([])
  })
})

describe('what touches it', () => {
  const touch = (t: Table, type: string, squares: string[], more = {}) => t.edit((w) => w.ground.touch({ type, squares, ...more }))
  it('the ground that is touched decides', () => {
    const { t, lay, lying } = setup()
    lay('ground.mud', row(3, 0, 3))
    lay('ground.straw', row(4, 0, 3))
    touch(t, 'fire', ['1,3', '1,4', '1,5'])
    expect(['0,3', '1,3', '1,4', '1,5'].map(lying)).toEqual([['mud'], ['clay'], ['blaze'], []])
    touch(t, 'cold', ['1,3'])
    expect(lying('1,3')).toEqual(['clay'])
  })
  it('runs through everything that hangs together and hurts whoever stands there, once, for half', () => {
    const { t, a, b, lay } = setup([[5, 5], [8, 5]])
    lay('ground.mud', row(5, 4, 6))
    lay('ground.mud', row(5, 7, 9))
    touch(t, 'electricity', ['4,5'], { amount: 9, by: a, spared: [a] })
    expect(t.happened('damage')).toMatchObject([{ target: b, amount: 4 }])
    lay('ground.straw', ['7,5'])
    touch(t, 'electricity', ['4,5'], { amount: 9 })
    expect(t.happened('damage')).toMatchObject([{ target: a, amount: 4 }])
  })
  it('turns to something in the air, and back', () => {
    const { t, lay, lying } = setup()
    lay('ground.blaze', ['3,3', '4,3'])
    touch(t, 'wet', ['3,3'])
    expect([lying('3,3'), lying('4,3')]).toEqual([['fog'], ['blaze']])
    lay('ground.straw', ['3,3'])
    // The straw is nearer.
    touch(t, 'cold', ['3,3'])
    expect(lying('3,3')).toEqual(['straw', 'fog'])
    t.edit((w) => w.ground.clear(['3,3']))
    touch(t, 'cold', ['3,3'])
    expect(lying('3,3')).toEqual(['mud'])
  })
  it('whoever pours onto something gets what the two make of each other', () => {
    const { t, lay, lying } = setup()
    lay('ground.blaze', ['3,3'])
    lay('ground.straw', ['4,3'])
    lay('ground.clay', ['5,3'])
    t.edit((w) => w.ground.pour('ground.mud', row(3, 3, 6)))
    expect(row(3, 3, 6).map(lying)).toEqual([['fog'], ['mud'], ['mud'], ['mud']])
    lay('ground.blaze', ['8,3'])
    // Straw thrown on a fire burns, and so does the straw beside it.
    t.edit((w) => w.ground.pour('ground.straw', ['8,3', '9,3', '10,3']))
    expect(['8,3', '9,3', '10,3'].map(lying)).toEqual([['blaze'], ['blaze'], ['straw']])
  })
  it('fire in an area touches the ground, whether anybody is there or not', () => {
    const { t, lay, lying, use } = setup()
    lay('ground.straw', ['8,8', '9,9', '11,11'])
    use('action.flare', { at: at(9, 9) })
    expect(['8,8', '9,9', '11,11'].map(lying)).toEqual([['blaze'], ['blaze'], ['straw']])
    expect(t.happened('zone')).toMatchObject([{ name: 'Blaze', squares: ['8,8', '9,9'] }])
  })
  it('lightning in an area hurts the others on the ground too, but nobody twice', () => {
    const { t, a, b, lay, use } = setup([[5, 5], [9, 9], [12, 9], [9, 12]])
    const [, , c, d] = Object.keys(t.state.encounter!.positions) as [string, string, string, string]
    lay('ground.mud', row(9, 9, 12))
    t.dice(7)
    use('action.jolt', { at: at(9, 9) })
    expect(t.happened('damage').map((e) => [e.target, e.amount])).toEqual([[b, 7], [c, 3]])
    void a; void d
  })
  it('what strikes one creature touches what it stands on', () => {
    const { b, lay, lying, use } = setup([[5, 5], [9, 9]])
    lay('ground.straw', ['9,9', '10,9'])
    use('action.dart', { targets: [b] })
    expect([lying('9,9'), lying('10,9')]).toEqual([['blaze'], ['straw']])
  })
  it('an action can pour something out, for as long as the ground lasts or as it says itself', () => {
    const { t, a, b, lying, use } = setup()
    use('action.spill', { at: at(9, 9) })
    expect(['8,8', '9,8', '8,9', '9,9', '10,9'].map(lying)).toEqual([['mud'], ['mud'], ['mud'], ['mud'], []])
    t.turnOf(a)
    use('action.soak', { at: at(3, 3) })
    t.do({ type: 'end-turn', actor: a })
    t.do({ type: 'end-turn', actor: b })
    expect([lying('9,9'), lying('3,3')]).toEqual([['mud'], []])
  })
})

describe('versions of a ground', () => {
  it('go along when it changes, as long as there is one', () => {
    const { t, lay, lying } = setup()
    const touch = (type: string, squares: string[]) => t.edit((w) => w.ground.touch({ type, squares, amount: 4 }))
    lay('ground.mud', row(3, 3, 6))
    expect(t.edit((w) => w.ground.vary(['3,3', '4,3', '9,9'], 'odd'))).toEqual(['3,3', '4,3'])
    expect(row(3, 3, 6).map(lying)).toEqual([['odd-mud'], ['odd-mud'], ['mud'], ['mud']])
    touch('fire', ['4,3', '5,3'])
    expect(row(3, 3, 6).map(lying)).toEqual([['odd-mud'], ['odd-clay'], ['clay'], ['mud']])
    // No straw and no fog is odd.
    lay('ground.straw', ['7,3'])
    expect(t.edit((w) => w.ground.vary(['7,3'], 'odd'))).toEqual([])
    expect(t.edit((w) => w.ground.vary(['3,3'], null))).toEqual(['3,3'])
    expect(lying('3,3')).toEqual(['mud'])
  })
  it('hang together with the plain one, and each answers for itself', () => {
    const { t, a, b, lay } = setup([[5, 5], [8, 5]])
    lay('ground.mud', row(5, 4, 6))
    lay('ground.odd-mud', row(5, 7, 9))
    t.edit((w) => w.ground.touch({ type: 'electricity', squares: ['4,5'], amount: 9 }))
    expect(t.happened('damage').map((e) => [e.target, e.amount])).toEqual([[a, 4], [b, 4]])
  })
  it('of something that is like something else is that of the other, if it has none', () => {
    const { t, lay, lying } = setup()
    lay('ground.small-blaze', ['3,3'])
    t.edit((w) => w.ground.vary(['3,3'], 'odd'))
    expect(lying('3,3')).toEqual(['odd-blaze'])
    // It lasts as long as its own file says: for good.
    expect(t.look((w) => w.ground.at('3,3')[0]!.instance.ends)).toEqual([])
  })
  it('steps can be free', () => {
    const { t, a, lay, walk } = setup()
    lay('ground.odd-clay', row(5, 6, 19))
    walk(a, ...Array.from({ length: 14 }, (_, i) => [6 + i, 5] as [number, number]))
    expect(t.state.encounter!.positions[a]).toEqual(at(19, 5))
    expect(t.state.encounter!.turns[a]!.standard).toBe(1)
  })
})

describe('time', () => {
  const round = (t: Table, a: string, b: string) => { t.do({ type: 'end-turn', actor: a }); t.do({ type: 'end-turn', actor: b }) }
  it('lasts so many rounds, and then something else is there', () => {
    const { t, a, b, lay, lying } = setup()
    lay('ground.clay', ['3,3'])
    round(t, a, b)
    expect(lying('3,3')).toEqual(['clay'])
    round(t, a, b)
    expect(lying('3,3')).toEqual(['mud'])
    round(t, a, b)
    expect(lying('3,3')).toEqual(['mud'])
  })
  it('spreads one square a round, only to what goes on burning', () => {
    const { t, a, b, lay, lying } = setup()
    lay('ground.straw', row(3, 4, 9))
    lay('ground.mud', ['3,2'])
    lay('ground.blaze', ['3,3'], { source: a })
    round(t, a, b)
    expect(row(3, 3, 6).map(lying)).toEqual([['blaze'], ['blaze'], ['straw'], ['straw']])
    expect(lying('3,2')).toEqual(['mud'])
    round(t, a, b)
    expect(row(3, 3, 6).map(lying)).toEqual([['blaze'], ['blaze'], ['blaze'], ['straw']])
    round(t, a, b)
    expect(row(3, 3, 6).map(lying)).toEqual([[], ['blaze'], ['blaze'], ['blaze']])
  })
  it('burns on when whoever made it is dead', () => {
    const { t, a, b, lay, lying } = setup([[5, 5], [15, 15], [10, 10]])
    lay('ground.blaze', ['3,3'], { source: b })
    t.edit((w) => w.damage({ target: b, source: a, parts: [{ amount: 500, type: 'force', label: 'x' }] }))
    lay('ground.blaze', ['5,5'], { source: b })
    expect(t.happened('damage')).toMatchObject([{ target: a, amount: 2 }])
    expect(lying('3,3')).toEqual(['blaze'])
  })
})

describe('the files', () => {
  const problems = (...more: object[]) => { try { contentOf(pack('test', [...definitions, ...grounds, ...more], [...handlers, ...scripts])); return '' } catch (e) { return String((e as Error).message) } }
  it('a ground like another says only what is different', () => {
    const small = content.ground('ground.small-blaze')
    expect(small).toMatchObject({ name: 'Small Blaze', lasts: 3, spreads: true, touched: {} })
    expect(small.on['ground.felt']).toMatchObject({ params: { amount: 1 } })
  })
  it('are checked', () => {
    expect(problems({ id: 'ground.x', name: 'X', touched: { fier: { becomes: 'nothing' } } })).toMatch(/did you mean "fire"/)
    expect(problems({ id: 'ground.x', name: 'X', touched: { fire: { becomes: 'ground.mudd' } } })).toMatch(/ground\.mudd/)
    expect(problems({ id: 'ground.x', name: 'X', spreads: true })).toMatch(/touches/)
    expect(problems({ id: 'ground.x', name: 'X', then: 'ground.mud' })).toMatch(/lasts/)
    expect(problems({ id: 'ground.x', name: 'X', like: 'ground.y' }, { id: 'ground.y', name: 'Y', like: 'ground.x' })).toMatch(/circle/)
    expect(problems({ id: 'ground.x', name: 'X', variant: 'odd' })).toMatch(/like/)
    expect(problems({ id: 'ground.x', name: 'X', like: 'ground.odd-mud', variant: 'even' })).toMatch(/version itself/)
    expect(problems({ id: 'ground.x', name: 'X', like: 'ground.mud', variant: 'odd' })).toMatch(/odd version of "ground.mud" already/)
    expect(problems({ id: 'ground.x', name: 'X', on: { 'ground.felt': { handler: 'tel' } } })).toMatch(/tel/)
  })
  it('a ground the game does not know any more goes, and leaves no empty square behind', () => {
    const { t, lay } = setup()
    lay('ground.mud', ['3,3'])
    const without = buildContent([CORE, pack('test', [...definitions, { id: 'ground.other', name: 'Other' }], [...handlers, ...scripts])])
    const state = structuredClone(t.state)
    expect(sortOut(state, without).gone).toContain('ground.mud')
    expect(state.zones).toEqual({})
  })
})

describe('what the party has met', () => {
  const heroes = (map = openField()) => { const all = setup([[5, 5], [15, 15]], map); all.t.edit((w) => { w.state.party = [{ creature: all.ids[0]!, as: 'active' }] }); return all }
  it('is noted once, in the order of meeting, also what comes of it', () => {
    const { t } = heroes()
    t.edit((w) => { w.ground.lay('ground.straw', [k(8, 8)]); w.ground.lay('ground.mud', [k(9, 9)]); w.ground.lay('ground.mud', [k(2, 2)]); w.ground.touch({ type: 'fire', squares: [k(8, 8)] }) })
    expect(t.state.groundsMet).toEqual(['ground.straw', 'ground.mud', 'ground.blaze'])
  })
  it('is nothing that lies behind a wall', () => {
    const { t } = heroes({ ...openField(), walls: Array.from({ length: 20 }, (_, y) => k(10, y)) })
    t.edit((w) => { w.ground.lay('ground.mud', [k(14, 5)]) })
    expect(t.state.groundsMet).toEqual([])
  })
})
