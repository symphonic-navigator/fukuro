// Nights, camps, and who comes along.
import { change } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { act, activeParty, beginFight, campOf, groundOf, homeCamp, houseRulesOf, leaveCamp, nightBetween, openStory, prepare, roster, sceneFaults, SceneSchema, sceneWorld, sleepers, swap, visible, visitCamp, feed, hungryAt, morningWords, sleepThrough, supperOf, whyNoRest, whyNoSwap, whyNoVisit, type RunDeps, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const make = (more: object = {}, settings: RunDeps['settings'] = {}) => {
  const scene = SceneSchema.parse({
    name: 'wild', size: [40, 12], light: 'normal', camps: [{ key: 'fire', name: 'The fire', at: [6, 6] }], creatures: [
      { key: 'brana', hero: hero('fighter', 3), at: [3, 5] }, { key: 'pell', hero: hero('rogue', 3), at: [3, 7] },
      { key: 'dagna', hero: hero('cleric', 3), at: [8, 6], reserve: true, character: 'character.dagna', side: 'heroes' }, { key: 'dog', monster: 'creature.wolf', at: [9, 6], belongsTo: 'dagna' },
      { key: 'orc', monster: 'creature.orc', at: [30, 6] },
    ], ...more,
  })
  const prepared = prepare(scene, content, { seed: 4 })
  const deps: RunDeps = { scene, content, ground: groundOf(scene, (asset) => ({ blocks: asset.startsWith('wall') ? 'sight' : 'none', x: 0, y: 0 })), settings }
  const { ids } = prepared as { ids: Record<string, string> }
  return { scene, deps, ids, world: sceneWorld(deps, prepared), id: (key: string) => ids[key]! }
}
const put = (world: StoryWorld, who: string, x: number, y: number): StoryWorld => ({ ...world, places: { ...world.places, [who]: { ...world.places[who]!, x, y } } })
const far = (world: StoryWorld, a: string, b: string) => Math.hypot(world.places[a]!.x - world.places[b]!.x, world.places[a]!.y - world.places[b]!.y)

describe('those at home', () => {
  it('stand where the scene says, with their pets, and are not in the way of anything', () => {
    const { world, id, deps } = make()
    expect(world.game.party.map((m) => m.as)).toEqual(['active', 'active', 'reserve'])
    expect(world.places[id('dagna')]).toMatchObject({ x: 8.5, y: 6.5 })
    expect(visible(world)).toEqual(expect.arrayContaining([id('dagna'), id('dog')]))
    expect(activeParty(world.game)).toEqual([id('brana'), id('pell')])
    // The leader goes away, and only the party follows.
    let on = world
    const gone = act(on, { do: 'go', who: id('brana'), to: { x: 15, y: 6, layer: 0 } }, deps)
    if (!gone.ok) throw new Error(gone.because)
    on = gone.world
    for (let i = 0; i < 20; i++) { const next = act(on, { do: 'pass', beats: 10 }, deps); if (next.ok) on = next.world }
    expect(far(on, id('brana'), id('pell'))).toBeLessThan(4)
    expect(on.places[id('dagna')]).toMatchObject({ x: 8.5, y: 6.5 })
  })
  it('take no part in a fight, not even beside it', () => {
    const { world, deps, id } = make()
    const begun = beginFight(put(world, id('orc'), 9, 8), [id('orc')], deps)
    if (!begun.ok) throw new Error(begun.reason)
    expect(Object.keys(begun.state.encounter!.positions).sort()).toEqual([id('brana'), id('pell'), id('orc')].sort())
  })
  it('are nowhere to be seen without a camp, but still belong to the party', () => {
    const { world, id } = make({ camps: [], creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [3, 5] }, { key: 'pell', hero: hero('rogue', 3), at: [3, 7] }] })
    const { game } = openStory(content, { definitions: [] }).host.apply(world, { do: 'send-home', with: { who: id('pell') } }, null)
    expect(game.party.map((m) => m.as)).toEqual(['active', 'reserve'])
  })
})

describe('changing places', () => {
  it('works at the camp: one goes home, the other comes along with her dog', () => {
    const { world, deps, id } = make()
    expect(whyNoSwap(world, deps)).toBeNull()
    let next = swap(world, deps, id('pell'))
    expect(next.game.party).toEqual([{ creature: id('brana'), as: 'active' }, { creature: id('pell'), as: 'reserve' }, { creature: id('dagna'), as: 'reserve' }])
    // Pell was at the camp already.
    expect(campOf({ ...next, places: { [id('brana')]: next.places[id('pell')]! } }, deps)?.key).toBe('fire')
    expect(swap(next, deps, id('brana'))).toBe(next)
    expect(roster(next, deps)[0]!.because).toBe('somebody has to go')
    next = swap(next, deps, id('dagna'))
    expect(activeParty(next.game)).toEqual([id('brana'), id('dagna'), id('dog')])
    expect(world.game.party.map((m) => m.as)).toEqual(['active', 'active', 'reserve'])
  })
  it('does not work far from it, unless the scene or the settings allow it', () => {
    const away = (it: ReturnType<typeof make>) => ['brana', 'pell'].reduce((w, key, i) => put(w, it.id(key), 18, 5 + i), it.world)
    const here = make()
    expect(whyNoSwap(away(here), here.deps)).toBe('only at a camp: The fire')
    expect(swap(away(here), here.deps, here.id('dagna')).game).toBe(here.world.game)
    const free = make({ swap: 'anywhere', creatures: here.scene.creatures.filter((c) => c.key !== 'orc') })
    const next = swap(away(free), free.deps, free.id('dagna'))
    // She comes to where the party is, and so does the dog.
    expect(far(next, free.id('dagna'), free.id('brana'))).toBeLessThan(3)
    expect(far(next, free.id('dog'), free.id('brana'))).toBeLessThan(4)
    const back = swap(next, free.deps, free.id('pell'))
    expect(far(back, free.id('pell'), free.id('brana'))).toBeGreaterThan(8)
    expect(whyNoSwap(here.world, { ...here.deps, settings: { swap: 'nowhere' } })).toBe('nobody can be fetched from here')
  })
  it('stops at the size of the party; temporary companions and the dead are not up for it', () => {
    const { world, deps, id } = make({}, { party: 2 })
    expect(roster(world, deps).map((c) => c.because)).toEqual([null, null, 'the party is full'])
    const mixed = { ...world, game: { ...world.game, party: world.game.party.map((m) => (m.creature === id('pell') ? { ...m, as: 'temporary' as const } : m)) } }
    expect(roster(mixed, deps).map((c) => c.because)).toEqual([null, 'goes their own way', null])
    const dead = { ...world, game: change(world.game, content, (w) => { w.creature(id('dagna')).dead = true }).state }
    expect(roster(dead, deps)[2]!.because).toBe('dead')
  })
})

describe('where the party can rest', () => {
  it('in place, as long as no enemy who can reach them is within 60 feet', () => {
    const { world, deps, id } = make()
    expect(whyNoRest(world, deps)).toBeNull()
    expect(whyNoRest(put(world, id('brana'), 19, 6), deps)).toBe('enemies are too close')
    expect(whyNoRest(put(world, id('brana'), 17, 6), deps)).toBeNull()
    // Behind a wall without a door they are no trouble.
    const shut = make({ walls: [{ asset: 'wall.stone', from: [24, 0], to: [24, 12] }] })
    expect(whyNoRest(put(shut.world, shut.id('brana'), 22, 6), shut.deps)).toBeNull()
    expect(whyNoRest(world, { ...deps, settings: { rest: 'nowhere' } })).toBe('nobody can sleep here')
  })
  it('or only at a camp: they go there for the night, and back to where they were', () => {
    const { world, deps, id } = make({ rest: 'camps' })
    expect([whyNoRest(world, deps), whyNoVisit(world, deps)]).toEqual([null, 'they are there already'])
    const out = ['brana', 'pell'].reduce((w, key, i) => put(w, id(key), 15, 4 + i), world)
    expect([whyNoRest(out, deps), whyNoVisit(out, deps)]).toEqual(['only at a camp: The fire', null])
    const there = visitCamp(out, deps)
    expect(campOf(there, deps)?.key).toBe('fire')
    expect(whyNoRest(there, deps)).toBeNull()
    // Dagna takes the place of Pell, and comes back with the others.
    const other = swap(swap(there, deps, id('dagna')), deps, id('pell'))
    const back = leaveCamp(other, deps)
    expect(back.visit).toBeNull()
    expect(back.places[id('brana')]).toMatchObject({ x: 15, y: 4 })
    expect(far(back, id('dagna'), id('brana'))).toBeLessThan(3)
    expect(far(back, id('pell'), id('brana'))).toBeGreaterThan(5)
    expect(whyNoVisit(out, { ...deps, scene: { ...deps.scene, rest: 'anywhere' } })).toBe('there is no camp to go to')
  })
})

describe('a night in a story', () => {
  const hurt = (world: StoryWorld): StoryWorld => ({ ...world, game: change(world.game, content, (w) => { for (const id of sleepers(w.state)) { w.creature(id).damage = 6; w.applyFeature(id, 'feature.injured', { source: id, ends: [{ on: 'rest' }] }) } }).state })
  const damage = ({ game }: StoryWorld, ...ids: string[]) => ids.map((id) => game.creatures[id]!.damage)
  it('is one for everybody, those at home and pets included', () => {
    const { world, id } = make()
    const story = openStory(content, { definitions: [] })
    const before = hurt(world)
    const after = story.host.apply(before, { do: 'rest', with: {} }, null)
    expect(damage(after, id('brana'), id('dagna'), id('dog'), id('orc'))).toEqual([0, 0, 0, 0])
    expect(nightBetween(before.game, after.game, content)).toEqual([id('brana'), id('pell')].map((who) => ({ id: who, healed: 6, gone: ['Injured'], left: [], ends: [], back: [], spells: false })))
  })
  it('costs everybody who comes along a ration, if the game wants it, and whoever has none gets nothing back', () => {
    const RATION = 'item.trail-ration'
    const { host } = openStory(content, { definitions: [] })
    const { world, deps, id } = make()
    const table = (count: number) => { const w = host.give(hurt(world), RATION, count); return { w, deps: { ...deps, settings: { rations: RATION } } } }
    const [brana, pell, dagna, dog] = ['brana', 'pell', 'dagna', 'dog'].map(id) as [string, string, string, string]
    const eats = (s: ReturnType<typeof supperOf>) => s!.people.map((p) => [p.id, p.eats])
    // Off, unless the game says so.
    expect(supperOf(hurt(world), deps, host)).toBeNull()
    // Dagna is at home, and the dog finds something by himself.
    const full = table(3)
    const supper = supperOf(full.w, full.deps, host)
    expect([supper!.have, eats(supper)]).toEqual([3, [[brana, true], [pell, true]]])
    const after = sleepThrough(full.w, content, host, supper)
    expect([damage(after, brana, pell, dagna, dog), supperOf(after, full.deps, host)!.have]).toEqual([[0, 0, 0, 0], 1])
    // One for two: whoever needs it comes first, and the player can give it to the other one or keep it.
    const short = table(1)
    const well = { ...short.w, game: change(short.w.game, content, (w) => { w.creature(brana).damage = 0; w.removeFeature(brana, 'feature.injured', 'x') }).state }
    expect(eats(supperOf(well, short.deps, host))).toEqual([[brana, false], [pell, true]])
    const first = supperOf(short.w, short.deps, host)!
    expect(eats(first)).toEqual([[brana, true], [pell, false]])
    expect([feed(first, pell), feed(first, brana)]).toEqual([[pell], []])
    const chosen = supperOf(short.w, short.deps, host, feed(first, pell))
    const night = sleepThrough(short.w, content, host, chosen)
    expect([damage(night, brana, pell, dagna), supperOf(night, short.deps, host)!.have]).toEqual([[6, 0, 0], 0])
    expect(nightBetween(short.w.game, night.game, content, hungryAt(chosen)).map(morningWords)).toEqual(['Nothing to eat, still injured', '6 hit points, no longer injured'])
    // Nothing at all: they sleep, and nobody gets anything. A night that the story orders costs nothing.
    const none = table(0)
    expect(damage(sleepThrough(none.w, content, host, supperOf(none.w, none.deps, host)), brana, pell)).toEqual([6, 6])
    const told = host.apply(full.w, { do: 'rest', with: {} }, null)
    expect([damage(told, brana, pell), supperOf(told, full.deps, host)!.have]).toEqual([[0, 0], 3])
  })
  it('a blessing gives all of it at once, to those who come along, and the clock stands still', () => {
    const { world, id } = make()
    const story = openStory(content, { definitions: [{ data: { id: 'settings', night: 'rulebook' } }] })
    const before = hurt(world)
    const after = story.host.apply(before, { do: 'renew', with: {} }, null)
    expect(damage(after, id('brana'), id('dagna'))).toEqual([0, 6])
    expect(Object.values(after.game.instances).filter((i) => i.feature === 'feature.injured' && i.bearer.id === id('brana'))).toEqual([])
    expect(after.game.clock).toBe(before.game.clock)
  })
  it('the game has a word before and after, for each of them', () => {
    const { world, id } = make()
    const story = openStory(content, { definitions: [], words: { night: {
      before: (_, who, night) => { if (who === id('pell')) night.hp = 2 },
      after: (w, who) => { if (who === id('brana')) w.temporaryHp(who, 4) },
    } } })
    const { game } = story.host.apply(hurt(world), { do: 'rest', with: {} }, null)
    expect([game.creatures[id('pell')]!.damage, game.creatures[id('brana')]!.damage, game.creatures[id('brana')]!.temporary]).toEqual([4, 0, 4])
  })
  it('the settings choose the night of the rulebook, and the size of the party', () => {
    const definitions = [{ data: { id: 'settings', night: 'rulebook', 'party-size': 2 } }]
    expect(houseRulesOf(definitions)).toMatchObject({ night: 'rulebook', party: 2 })
    const { world, id } = make()
    const { host } = openStory(content, { definitions })
    // Level 3: three hit points.
    expect(damage(host.apply(hurt(world), { do: 'rest', with: {} }, null), id('brana'))).toEqual([3])
    // The party is full: whoever joins waits at home.
    const left = host.apply(world, { do: 'part', with: { character: 'character.dagna' } }, null)
    expect(host.apply(left, { do: 'join', with: { character: 'character.dagna' } }, null).game.party.at(-1)).toEqual({ creature: id('dagna'), as: 'reserve' })
  })
  it('a story hears of it, whether the player or a dialogue put them to bed', () => {
    const definitions = [
      { data: { id: 'state.nights', summary: 'How often they have slept.', owner: 'world', kind: 'number' } },
      { data: { id: 'state.stayed', summary: 'Dagna was left at home.', owner: 'world', kind: 'flag' } },
      { data: { id: 'character.dagna', summary: 'A priest.', name: 'Dagna' } },
      { data: { id: 'reaction.slept', summary: 'They count the nights.', when: { happened: 'rested' }, effects: [{ change: 'state.nights', by: 1 }], again: true } },
      { data: { id: 'reaction.stayed', summary: 'She remembers.', when: { happened: 'stays-home', with: { who: 'character.dagna' } }, effects: [{ set: 'state.stayed', to: true }] } },
    ]
    const story = openStory(content, { definitions })
    const { world } = make()
    let { game } = story.start(world, { seed: 1 })
    const report = (more: object) => { game = story.report(game, { world: game.world, events: [], ...more }).game }
    report({ events: [{ type: 'rested', camp: 'fire' }] })
    expect(story.value(game, 'state.nights')).toBe(1)
    report({ effects: [{ do: 'rest', with: {} }] })
    expect(story.value(game, 'state.nights')).toBe(2)
    report({ effects: [{ do: 'bring-along', with: { who: 'character.dagna' } }] })
    expect(game.world.game.party[2]!.as).toBe('active')
    report({ effects: [{ do: 'send-home', with: { who: 'character.dagna' } }] })
    expect([game.world.game.party[2]!.as, story.value(game, 'state.stayed')]).toEqual(['reserve', true])
  })
  it('those at home can be talked to where they stand', () => {
    const { world } = make()
    const { host } = openStory(content, { definitions: [] })
    expect(host.here(world)).toContain('character.dagna')
    expect(host.here({ ...world, places: {} })).not.toContain('character.dagna')
  })
  it('and it survives a save', () => {
    const { world, deps } = make({ rest: 'camps' })
    const { host } = openStory(content, { definitions: [] })
    const there = visitCamp(['brana', 'pell'].reduce((w, key, i) => put(w, w.ids[key]!, 15, 4 + i), world), deps)
    expect(host.load(host.save(there)).visit).toEqual(there.visit)
    const { visit: _, ...older } = host.save(world) as Record<string, unknown>
    expect(host.load(older as never).visit).toBeNull()
  })
})

describe('what the author should know', () => {
  it('a roster without a camp, and a night at a camp that is not there', () => {
    const faults = (more: object) => { const { scene, deps } = make(more); return sceneFaults(scene, deps.ground).join(' ') }
    expect(faults({})).toBe('')
    expect(faults({ camps: [] })).toMatch(/"dagna" stays at home, but there is no camp/)
    expect(faults({ camps: [], swap: 'anywhere', rest: 'camps' })).toMatch(/rest only at camps, but there is none/)
    expect(faults({ camps: [{ key: 'a', at: [6, 6], home: true }, { key: 'b', at: [9, 6], home: true }] })).toMatch(/more than one camp is home/)
    expect(homeCamp(make().scene)?.key).toBe('fire')
  })
})
