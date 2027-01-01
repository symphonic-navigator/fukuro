// What a scene plans for its fights, and the things that stand in it.
import { describe, expect, it } from 'vitest'
import { hero, loadRules } from '@fukuro/rules-data/node'
import type { AnyCommand } from '@fukuro/rules'
import { battleMap, SceneSchema, Stage, tableOf, type FightScript, type FootprintOf } from '../src/index.ts'
import { look } from '@fukuro/rules'

const content = loadRules()
const footprint: FootprintOf = (asset) => (asset.startsWith('wall') ? { blocks: 'sight', x: 0.5, y: 0.5 } : asset === 'prop.lever' ? { blocks: 'none', x: 0.2, y: 0.2 } : { blocks: 'movement', x: 0.45, y: 0.45 })
const party = (at: [number, number][]) => at.map((where, i) => ({ key: `h${i + 1}`, hero: hero(['fighter', 'cleric', 'rogue', 'wizard'][i]!, 5), at: where }))
const scene = (more: object) => SceneSchema.parse({ name: 'test', size: [24, 16], ...more })
const wait = (g: Stage) => (actor: string): AnyCommand | null => (g.state.creatures[actor]!.side === 'heroes' ? { type: 'end-turn', actor } : null)
const at = (g: Stage, key: string) => g.state.encounter!.positions[g.ids[key]!]

describe('20. enemies climb over the wall in round 3; the crew stays; a boss grows strong if his ritual completes, and not if it is broken', () => {
  const wall = () => scene({
    walls: [{ asset: 'wall', from: [0, 3], to: [24, 3] }],
    floors: [{ key: 'top', at: [12, 1.5], size: [24, 3], height: 10 }],
    stairs: [{ from: [20.5, 8], to: [20.5, 3], top: 10 }],
    creatures: [...party([[4.5, 13.5], [6.5, 13.5]]), { key: 'scout', monster: 'creature.orc', at: [12.5, 9.5] }, { key: 'crew-1', monster: 'creature.goblin', at: [20.5, 13.5] }, { key: 'crew-2', monster: 'creature.goblin', at: [22.5, 13.5] },
      { key: 'r1', monster: 'creature.orc', at: [10.5, 6.5], away: true }, { key: 'r2', monster: 'creature.orc', at: [11.5, 6.5], away: true }],
    objects: [{ kind: 'device', key: 'catapult', name: 'Catapult', asset: 'prop.crate', at: [21.5, 12.5], cost: '1-round', action: 'action.catapult-stone' }],
    places: [{ key: 'below-the-wall', means: ['work'], at: [10.5, 5.5], size: [3, 1] }, { key: 'engine', means: ['work'], at: [21.5, 13.5], size: [3, 2], 'room-for': 2, post: ['crew-1', 'crew-2'], object: 'catapult', reach: 5 }],
    fights: [{ key: 'wall', events: [{ when: { round: 3 }, do: [{ enter: ['r1', 'r2'], at: 'below-the-wall' }, { say: 'They come over the wall!' }] }], goals: [{ when: { after: 6 }, then: 'won', text: 'Hold out for six rounds' }] }],
  })
  it('those over the wall come in round 3, and not before', () => {
    const g = new Stage(wall(), content, footprint)
    expect(g.state.encounter!.coming).toHaveLength(2)
    g.play(1, wait(g))
    expect(at(g, 'r1')).toBeUndefined()
    g.play(2, wait(g))
    expect(g.state.encounter!.round).toBe(3)
    expect(at(g, 'r1')).toBeDefined()
    expect(g.steps.flatMap((s) => s.said)).toContainEqual({ who: null, text: 'They come over the wall!' })
    expect(Math.abs(at(g, 'r1')!.y - 5)).toBeLessThanOrEqual(2)
  })
  it('the fight is not over while somebody is still to come, and holding out wins it', () => {
    const g = new Stage(wall(), content, footprint)
    for (const key of ['scout', 'crew-1', 'crew-2']) while (!g.state.creatures[g.ids[key]!]!.dead) g.do({ type: 'fall', actor: g.ids[key]!, feet: 200 })
    expect(g.over).toBe(false)
    // Nobody hits anybody, so that only the goal can end it.
    while (!g.over) g.next({ type: 'end-turn', actor: g.actor! })
    expect(g.state.encounter).toMatchObject({ winner: 'heroes', outcome: 'victory', round: 7 })
    expect([...g.state.encounter!.gone].sort()).toEqual([g.ids['r1'], g.ids['r2']])
  })
  it('the crew loads and shoots, and stays beside its catapult', () => {
    const g = new Stage(wall(), content, footprint).play(5, wait0)
    const near = ['crew-1', 'crew-2'].filter((k) => at(g, k)).every((k) => Math.max(Math.abs(at(g, k)!.x - 21), Math.abs(at(g, k)!.y - 13)) <= 3)
    expect(near).toBe(true)
    expect(g.steps.some((s) => s.events.some((e) => e.type === 'operated' && e.thing === 'catapult'))).toBe(true)
  })
  const wait0 = (): AnyCommand | null => null

  const ritual = () => scene({
    creatures: [...party([[12.5, 8.5], [3.5, 13.5]]), { key: 'chief', monster: 'creature.orc', name: 'Chief', at: [18.5, 8.5] }, { key: 'guard', monster: 'creature.orc', at: [15.5, 8.5] }],
    objects: [{ kind: 'device', key: 'altar', name: 'Altar', asset: 'prop.crate', at: [19.5, 8.5], cost: '1-round', action: 'action.dark-ritual', uses: 1, worth: 40 }],
    places: [{ key: 'before-the-altar', means: ['work'], at: [18.5, 8.5], size: [2, 2], post: ['chief'], reach: 5 }],
    fights: [{ key: 'rite', phases: [{ key: 'ascended', of: 'chief', when: { done: { who: 'chief', what: 'altar' } }, traits: ['trait.brute'], values: { strike: 1.6 }, gains: ['feature.power-of-the-rite'], heals: 1, says: 'Now I am more than one of you!' }] }],
  })
  const strength = (g: Stage) => look(g.state, content, (w) => w.stat(g.ids['chief']!, 'attack').total)
  it('undisturbed, he finishes and is stronger', () => {
    const g = new Stage(ritual(), content, footprint)
    const before = strength(g)
    for (let i = 0; i < 80 && !g.world.brawl!.happened?.['rite:ascended']; i++) g.next(wait(g)(g.actor!) ?? undefined)
    expect(g.state.encounter!.finished).toContainEqual(expect.objectContaining({ who: g.ids['chief'], what: 'altar' }))
    expect(g.world.brawl!.happened).toHaveProperty('rite:ascended')
    expect(strength(g)).toBeGreaterThan(before)
    expect(look(g.state, content, (w) => g.table.explain(w, g.ids['chief']!)['strike']!.from.map((s) => s.from)).join()).toContain('phase ascended')
  })
  it('struck down in the middle of it, he is not', () => {
    const g = new Stage(ritual(), content, footprint)
    for (let i = 0; i < 40 && !g.state.encounter!.casting[g.ids['chief']!]; i++) { const { actor } = g; g.next(wait(g)(actor!) ?? undefined) }
    expect(g.state.encounter!.casting[g.ids['chief']!]).toBeDefined()
    // Whatever hurts him while he is at it can break it: a check for concentration, DC 10 plus the damage.
    const before = strength(g)
    for (let i = 0; i < 20 && g.state.encounter!.casting[g.ids['chief']!]; i++) g.do({ type: 'fall', actor: g.ids['chief']!, feet: 10 })
    expect(g.steps.flatMap((s) => s.events)).toContainEqual(expect.objectContaining({ type: 'work', change: 'lost' }))
    g.around()
    expect(g.world.brawl!.happened ?? {}).not.toHaveProperty('rite:ascended')
    expect(strength(g)).toBeLessThanOrEqual(before)
  })
})

describe('helpers who come by the clock, for somebody', () => {
  const lair = (more: object = {}) => scene({
    creatures: [...party([[4.5, 13.5]]), { key: 'boss', monster: 'creature.orc', at: [18.5, 4.5] },
      { key: 'early', monster: 'creature.goblin', at: [10.5, 6.5], away: true }, { key: 'late', monster: 'creature.goblin', at: [12.5, 6.5], away: true }],
    fights: [{ key: 'helpers', with: ['boss'], events: [{ when: { round: 2 }, do: [{ enter: ['early'] }] }, { when: { round: 4 }, do: [{ enter: ['late'] }] }], ...more }],
  })
  const begin = (it = lair(), against = ['boss']) => new Stage(it, content, footprint, { against })
  const fell = (g: Stage, key: string) => { while (!g.state.creatures[g.ids[key]!]!.dead) g.do({ type: 'fall', actor: g.ids[key]!, feet: 200 }); g.around() }
  const until = (g: Stage, round: number) => { while (!g.over && g.state.encounter!.round < round) g.next({ type: 'end-turn', actor: g.actor! }) }
  const WON = { winner: 'heroes', outcome: 'victory' }
  it('once he has fallen nobody waits for them', () => {
    const g = begin()
    expect(g.state.encounter!.coming).toHaveLength(2)
    fell(g, 'boss')
    expect(g.state.encounter).toMatchObject({ ...WON, round: 1, coming: [] })
  })
  it.each([[['boss', 'early']], [['early', 'boss']]])('in any order of deaths: %j', (order) => {
    const g = begin()
    until(g, 2)
    expect(at(g, 'early')).toBeDefined()
    fell(g, order[0]!)
    expect(g.over).toBe(false)
    fell(g, order[1]!)
    expect(g.state.encounter).toMatchObject({ ...WON, round: 2 })
  })
  it('as long as he stands the next one comes, and the fight goes on', () => {
    const g = begin()
    until(g, 2)
    fell(g, 'early')
    expect(g.state.encounter!.coming).toEqual([g.ids['late']])
    until(g, 4)
    expect(at(g, 'late')).toBeDefined()
  })
  it('a fight saved while it waited for nobody ends by itself', () => {
    const g = begin()
    until(g, 2)
    const { coming } = g.state.encounter!
    fell(g, 'boss')
    expect(g.over).toBe(false)
    g.state = structuredClone(g.state)
    g.state.encounter!.coming = coming
    g.state.creatures[g.ids['early']!]!.dead = true
    g.around()
    expect(g.state.encounter).toMatchObject(WON)
  })
  it('the fight begins although somebody in it has an aura for friends', () => {
    const it = lair()
    const walled = { ...hero('fighter', 5), feats: [...(hero('fighter', 5).feats ?? []), 'feature.shield-wall'] }
    const g = begin({ ...it, creatures: [...it.creatures.map((c) => (c.key === 'h1' ? { ...c, hero: walled } : c)), { ...it.creatures.find((c) => c.key === 'h1')!, key: 'h2', at: [6.5, 13.5] }] } as typeof it)
    expect(g.state.encounter!.coming).toHaveLength(2)
    fell(g, 'boss')
    expect(g.state.encounter).toMatchObject(WON)
  })
  it('a wave that asks for an empty field comes although he lies there', () => {
    const g = begin(lair({ events: [{ when: { cleared: true }, do: [{ enter: ['late'] }] }] }))
    fell(g, 'boss')
    expect(g.over).toBe(false)
    expect(at(g, 'late')).toBeDefined()
    fell(g, 'late')
    expect(g.state.encounter).toMatchObject(WON)
  })
  it('if the one it is all about only comes later, the others fall and he is waited for', () => {
    const g = begin(lair({ with: ['boss', 'late'] }))
    fell(g, 'boss')
    expect(g.over).toBe(false)
    until(g, 4)
    expect(at(g, 'late')).toBeDefined()
  })
})

describe('21. a script that tries to walk through a wall fails without harm', () => {
  const walls = { walls: [{ asset: 'wall', from: [12.5, 0], to: [12.5, 16] }], creatures: [...party([[14.5, 8.5]]), { key: 'foe', monster: 'creature.orc', at: [10.5, 8.5] }] }
  const through: FightScript = { name: 'through', doc: 'Through the wall.', params: {}, orders: ({ me }) => ({ command: { type: 'move', actor: me, path: [{ x: 11, y: 8, layer: 0 }, { x: 12, y: 8, layer: 0 }, { x: 13, y: 8, layer: 0 }] } }) }
  const play = (scripts: FightScript[]) => new Stage(scene({ ...walls, fights: [{ key: 'f', orders: scripts.map((s) => ({ who: 'foe', script: s.name })) }] }), content, footprint, { scripts, against: ['foe'] })
  it('it stays where it is, thinks for itself, and somebody hears of it', () => {
    const g = play([through])
    while (g.actor !== g.ids['foe']) g.next({ type: 'end-turn', actor: g.actor! })
    const { thought } = g.next()
    expect(thought!.said).toContainEqual(expect.objectContaining({ what: 'order-refused' }))
    expect(at(g, 'foe')!.x).toBeLessThan(12)
  })
  it('a script that breaks, or meddles with what it is shown, changes nothing', () => {
    const rogue: FightScript = { name: 'rogue', doc: 'Breaks.', params: {}, orders({ w, me }) { w.state.encounter!.positions[me] = { x: 20, y: 8, layer: 0 }; w.state.creatures = {}; throw new Error('oh no') } }
    const g = play([rogue])
    while (g.actor !== g.ids['foe']) g.next({ type: 'end-turn', actor: g.actor! })
    g.next()
    expect(Object.keys(g.state.creatures)).toHaveLength(2)
    expect(at(g, 'foe')!.x).toBeLessThan(12)
    expect(g.table.troubles()).toEqual(['The script "rogue" failed: oh no'])
  })
})

describe('things of the scene', () => {
  const bridge = scene({
    floors: [{ key: 'left', at: [5, 8], size: [10, 16], height: 20 }, { key: 'right', at: [19, 8], size: [10, 16], height: 20 }],
    objects: [
      { kind: 'trapdoor', key: 'bridge', at: [12, 8.5], size: [4, 3], height: 20 },
      { kind: 'lever', key: 'lever', at: [15.5, 5.5], height: 20, does: [{ set: 'bridge', to: 'open' }] },
    ],
    creatures: [...party([[12.5, 8.5], [12.5, 7.5]]).map((c) => ({ ...c, height: 20 })), { key: 'foe', monster: 'creature.goblin', at: [15.5, 6.5], height: 20, values: { temperature: 0 } }],
  })
  it('14. the lever drops the bridge under whoever stands on it, and an enemy sees that', () => {
    const g = new Stage(bridge, content, footprint, { against: ['foe'] })
    const { lever } = g.state.encounter!.fixtures
    expect(Object.values(lever!.use!.drops!['down']!)).toEqual(expect.arrayContaining([20]))
    for (let i = 0; i < 20 && g.world.objects['bridge'] === 'closed'; i++) g.next(wait(g)(g.actor!) ?? undefined)
    expect(g.world.objects).toMatchObject({ bridge: 'open', lever: 'down' })
    expect(look(g.state, content, (w) => ['h1', 'h2'].map((k) => w.stat(g.ids[k]!, 'hp').total - w.hp(g.ids[k]!))).every((lost) => lost >= 2)).toBe(true)
    expect(at(g, 'h1')!.layer).toBe(0)
  })
  it('a barrel is in the way until it is broken, and an engine too', () => {
    const it = scene({ objects: [{ kind: 'barrel', key: 'oil', at: [5.5, 5.5] }] })
    expect(battleMap(it, footprint).obstacles).toContain('5,5')
    const g = new Stage(scene({ objects: [{ kind: 'barrel', key: 'oil', at: [9.5, 8.5], breaks: { hp: 1, action: 'action.barrel-of-fire-oil' } }], creatures: [...party([[8.5, 8.5]]), { key: 'foe', monster: 'creature.orc', at: [10.5, 9.5] }] }), content, footprint, { seed: 2 })
    while (g.actor !== g.ids['h1']) g.next({ type: 'end-turn', actor: g.actor! })
    for (let i = 0; i < 10 && g.state.encounter!.fixtures['oil']!.state !== 'broken'; i++) {
      const weapon = look(g.state, content, (w) => Object.values(w.state.items).find((x) => x.where.at === 'worn' && x.where.creature === g.ids['h1'] && x.where.slot === 'main-hand')!.id)
      if (g.actor === g.ids['h1'] && typeof g.do({ type: 'smash', actor: g.actor!, thing: 'oil', weapon }) !== 'string') { g.around(); continue }
      g.next({ type: 'end-turn', actor: g.actor! })
    }
    expect(g.world.objects['oil']).toBe('broken')
    if (!g.over) expect(g.state.encounter!.map.obstacles).not.toContain('9,8')
  })
  it('hidden from the heroes, known to the others', () => {
    const g = new Stage(scene({ objects: [{ kind: 'lever', key: 'l', at: [5.5, 5.5], hidden: true }], creatures: [...party([[8.5, 8.5]]), { key: 'foe', monster: 'creature.orc', at: [10.5, 9.5] }] }), content, footprint)
    expect(g.state.encounter!.fixtures['l']!.sides).toEqual(['monsters'])
  })
  it('without a running world nobody knows of places', () => {
    const plain = tableOf(bridge, {}, content)
    expect(plain.places!({} as never, 'x')).toEqual([])
  })
})
