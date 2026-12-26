import { describe, expect, it } from 'vitest'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { change, execute, reveal } from '@fukuro/rules'
import { activeParty, battleMap, begin, describeAll, joinParty, playOut, prepare, partsNow, prepareNext, SceneSchema, type FootprintOf } from '../src/index.ts'

const content = loadRules()
const footprint: FootprintOf = (asset) => ({ blocks: asset === 'table' ? 'movement' : asset === 'rug' ? 'none' : 'sight', x: 0.5, y: 0.5 })
const scene = (more: object) => SceneSchema.parse({ name: 'test', size: [10, 10], ...more })

describe('the grid of a scene', () => {
  it('a straight wall closes its squares, a slanted one only those nobody could stand in', () => {
    expect(battleMap(scene({ walls: [{ asset: 'wall', from: [2.5, 2.5], to: [4.5, 2.5] }] }), footprint).walls).toEqual(['2,2', '3,2', '4,2'])
    const slanted = battleMap(scene({ walls: [{ asset: 'wall', from: [1.5, 1.5], to: [6.5, 3.5], thickness: 0.6 }] }), footprint).walls
    expect(slanted).toEqual(expect.arrayContaining(['3,2', '4,2']))
    // Its ends only reach a little into their squares: there is room beside them.
    expect(slanted).not.toContain('1,1')
    expect(slanted).not.toContain('1,3')
  })
  it('a prop that takes less than half a square leaves it open', () => {
    expect(battleMap(scene({ props: [{ asset: 'table', at: [3, 3] }] }), footprint).obstacles).toEqual([])
    expect(battleMap(scene({ props: [{ asset: 'table', at: [3.5, 3.5] }, { asset: 'rug', at: [5.5, 5.5] }] }), footprint).obstacles).toEqual(['3,3'])
  })
  it('a landscape closes squares by the same rule, and its rough ground is slow', () => {
    // Water left of x = 2.4, a cliff right of x = 6.6, mud between y = 5 and 6.
    const land = { blocks: (x: number) => (x < 2.4 ? 'movement' as const : x > 6.6 ? 'sight' as const : 'none' as const), rough: (_x: number, y: number) => y > 5 && y < 6 }
    const map = battleMap(scene({ size: [9, 8], land: 'hill' }), footprint, (id) => (id === 'hill' ? land : undefined))
    expect(map.obstacles.filter((key) => key.endsWith(',3'))).toEqual(['0,3', '1,3'])
    expect(map.walls.filter((key) => key.endsWith(',3'))).toEqual(['7,3', '8,3'])
    expect(map.difficult).toEqual(expect.arrayContaining(['3,5', '4,5']))
    expect(map.difficult).not.toContain('3,4')
  })
  it('an unknown landscape is open ground', () => {
    expect(battleMap(scene({ land: 'nowhere' }), footprint, () => undefined).obstacles).toEqual([])
  })
})
describe('parts of the landscape', () => {
  it('follow the story: the first rule that holds wins, and without one the part stays as it is', () => {
    const s = scene({ parts: { door: [{ state: 'state.broken', shows: 'broken' }, { state: 'state.open', shows: 'open' }], lamp: [{ state: 'state.oil', is: 0, shows: 'dark' }] } })
    const now = (values: Record<string, unknown>) => partsNow(s, (state) => values[state])
    expect(now({})).toEqual({})
    expect(now({ 'state.open': true })).toEqual({ door: 'open' })
    expect(now({ 'state.open': true, 'state.broken': true, 'state.oil': 0 })).toEqual({ door: 'broken', lamp: 'dark' })
  })
})
describe('starting a scene', () => {
  it('numbers creatures of the same name, links pets, and lets everyone walk to a free square', () => {
    const s = scene({
      walls: [{ asset: 'wall', from: [2.5, 2.5], to: [2.5, 2.5] }],
      creatures: [
        { key: 'a', hero: hero('fighter', 1), at: [2.5, 2.5] }, { key: 'pet', monster: 'creature.wolf', at: [2.2, 2.9], belongsTo: 'a' },
        { key: 'g1', monster: 'creature.goblin', at: [7, 7] }, { key: 'g2', monster: 'creature.goblin', at: [7, 7], unaware: true },
      ],
    })
    const prepared = prepare(s, content, { seed: 3 })
    const begun = begin(s, prepared, content, footprint)
    if (!begun.ok) throw new Error(begun.reason)
    const at = Object.values(begun.state.encounter!.positions).map((p) => `${p.x},${p.y}`)
    expect(new Set(at).size).toBe(4)
    expect(at).not.toContain('2,2')
    expect(Object.values(begun.state.creatures).map((c) => c.name)).toEqual(['Brana', 'Wolf', 'Goblin 1', 'Goblin 2'])
    expect(begun.state.creatures[prepared.ids['pet']!]!.side).toBe('heroes')
    expect(activeParty(begun.state)).toEqual([prepared.ids['a'], prepared.ids['pet']])
  })
  it('says why there is no fight', () => {
    const s = scene({ creatures: [{ key: 'a', hero: hero('fighter', 1), at: [2, 2] }] })
    expect(begin(s, prepare(s, content), content, footprint)).toEqual({ ok: false, reason: 'a fight needs two sides' })
  })
  it('the reserve stays at home', () => {
    const { state } = prepare(scene({ creatures: [{ key: 'a', hero: hero('fighter', 1), at: [2, 2] }, { key: 'b', hero: hero('wizard', 1), at: [3, 2] }] }), content)
    const later = change(state, content, (w) => joinParty(w, 'iselin', 'reserve')).state
    expect(activeParty(later)).toEqual(['brana'])
  })
})

describe('the next fight', () => {
  const s = scene({ size: [14, 12], creatures: [
    { key: 'a', hero: hero('fighter', 5), at: [2, 4], controller: 'ai' }, { key: 'b', hero: hero('cleric', 5), at: [2, 6], controller: 'ai' },
    { key: 'c', monster: 'creature.orc', at: [9, 4] }, { key: 'd', monster: 'creature.orc', at: [9, 7] },
  ] })
  const fought = () => {
    const prepared = prepare(s, content, { seed: 5 })
    const begun = begin(s, prepared, content, footprint)
    if (!begun.ok) throw new Error(begun.reason)
    return { ids: prepared.ids, state: playOut(begun.state, content).state }
  }
  it('heroes keep their wounds, or lose them in a rest; monsters are new', () => {
    const { ids, state } = fought()
    const next = prepareNext(s, state, ids, content)
    expect(next.ids['a']).toBe(ids['a'])
    expect(next.state.creatures[ids['a']!]!.damage).toBe(state.creatures[ids['a']!]!.damage)
    const orcs = Object.values(next.state.creatures).filter((c) => c.definition === 'creature.orc')
    expect(orcs.map((c) => [c.dead, c.damage])).toEqual([[false, 0], [false, 0]])
    // Nothing is left of the old ones.
    const owners = new Set(Object.keys(next.state.creatures))
    for (const item of Object.values(next.state.items)) expect(item.where.at === 'in' ? item.where.container === 'bag' : item.where.at !== 'ground' && owners.has(item.where.creature)).toBe(true)
    for (const { bearer } of Object.values(next.state.instances)) expect(bearer.kind === 'item' ? bearer.id in next.state.items : owners.has(bearer.id)).toBe(true)

    const hurt = change(state, content, (w) => { w.creature(ids['a']!).damage = 20 }).state
    expect(prepareNext(s, hurt, ids, content, { rest: true }).state.creatures[ids['a']!]!.damage).toBe(15)
    const again = begin(s, next, content, footprint)
    expect(again.ok).toBe(true)
  })
})
describe('hidden things in a scene', () => {
  const s = scene({
    size: [14, 10],
    creatures: [{ key: 'a', hero: hero('rogue', 3), at: [2, 2] }, { key: 'g', monster: 'creature.goblin', at: [12, 8] }],
    secrets: [{ key: 'door', name: 'Secret door', at: [4.5, 2.5], dc: 60 }, { key: 'coin', name: 'Coin', text: 'Not much.', at: [3, 2], dc: -20, range: 0 }],
  })
  const start = () => {
    const prepared = prepare(s, content, { seed: 3 })
    const begun = begin(s, prepared, content, footprint)
    if (!begun.ok) throw new Error(begun.reason)
    return { ...begun, ids: prepared.ids }
  }
  it('wait for the heroes', () => {
    const { state, ids } = start()
    expect(state.secrets['door']).toEqual({ id: 'door', name: 'Secret door', text: '', at: { x: 4, y: 2, layer: 0 }, side: 'heroes', skill: 'perception', dc: 60, range: 30, found: null, tried: { [ids['a']!]: 1 } })
    expect(state.secrets['coin']).toMatchObject({ found: null, tried: {} })
  })
  it('are told in words once they are found', () => {
    const { state, ids } = start()
    const ready = change(state, content, (w) => { w.state.encounter!.current = w.state.encounter!.order.findIndex((e) => e.creature === ids['a']); w.state.encounter!.turns[ids['a']!] = { standard: 1, move: 1, swift: 1, moved: false, stepped: false, attacks: [], hits: [], started: true } }).state
    const done = execute(ready, { type: 'search', actor: ids['a']! }, content)
    if (done.status !== 'done') throw new Error(JSON.stringify(done))
    const lines = describeAll(done.events, done.state, content).map((l) => l.text)
    expect(lines[0]).toMatch(/^Pell finds something: Coin \(Perception: \d+ \+8 = \d+ vs -20\)\.$/)
    expect(lines[1]).toBe('Pell searches the surroundings.')
  })
  it('tell that a hero noticed nothing, but not what', () => {
    const { state, ids } = start()
    const told = (who: string) => describeAll([{ seq: 1, type: 'noticed-nothing', who, skill: 'skill.perception', natural: 4, bonus: 8, total: 12, parts: [] }], state, content).map((l) => l.text)
    expect(told(ids['a']!)).toEqual(['Pell looks around and notices nothing (Perception: 4 +8 = 12).'])
    expect(told('nobody')).toEqual([])
  })
  it('stay found in the next fight, and the others get a new chance', () => {
    const { state, ids } = start()
    const known = change(state, content, (w) => reveal(w, 'coin', ids['a']!)).state
    const next = prepareNext(s, known, ids, content).state
    expect(next.secrets['coin']!.found).toBe(ids['a'])
    expect(next.secrets['door']).toMatchObject({ found: null, tried: {} })
  })
})
