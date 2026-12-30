// From one scene to another and back: what comes along, what stays, and what time does to it.
import { addItem, BAG, change, container, itemsIn, look } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { act, arrivalIn, containerOf, countDiscoveries, depart, groundOf, interfaceTold, isElsewhere, layBodies, namedWorld, openStory, passageOpen, passageShown, prepare, SceneSchema, sceneWorld, travel, travellers, visible, whereabouts, whyNoSwap, type Journey, type RunDeps, type Scene, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const story = openStory(content, { definitions: [
  { data: { id: 'character.host', name: 'The host', summary: 'Pours.' } }, { data: { id: 'character.guide', name: 'The guide', summary: 'Knows the way.' } },
] })
const inn = SceneSchema.parse({
  name: 'The inn', size: [20, 12], creatures: [
    { key: 'brana', hero: hero('fighter', 3), at: [2, 5] }, { key: 'pell', hero: hero('rogue', 3), at: [2, 7] }, { key: 'dog', monster: 'creature.wolf', at: [3, 7], belongsTo: 'pell' },
    { key: 'host', hero: hero('cleric', 1), character: 'character.host', at: [10, 3] }, { key: 'guide', hero: hero('rogue', 2), character: 'character.guide', at: [12, 3] },
    { key: 'goblin', monster: 'creature.goblin', at: [16, 9] }, { key: 'guard', monster: 'creature.orc', at: [16, 2] },
  ],
  objects: [{ kind: 'chest', key: 'chest', at: [8, 9], items: [{ item: 'item.dagger' }], money: 5 }, { kind: 'door', key: 'gate', from: [18, 5], to: [18, 6] }],
  secrets: [{ key: 'crack', name: 'A crack', at: [5, 5], dc: 40 }],
  spots: [{ key: 'well', name: 'The well', at: [6, 6], opens: 'place.well' }],
  patrols: [{ key: 'round', who: ['guard'], points: [{ at: [16, 2] }, { at: [16, 7] }] }],
  passages: [{ key: 'down', name: 'Down', at: [19, 6], to: 'cave', through: 'gate' }],
})
const cave = SceneSchema.parse({
  name: 'The cave', size: [16, 10], creatures: [
    { key: 'brana', hero: hero('fighter', 5), at: [8, 5] }, { key: 'pet', monster: 'creature.wolf', at: [8, 6], belongsTo: 'brana' },
    { key: 'goblin', monster: 'creature.goblin', at: [12, 8] }, { key: 'host', hero: hero('cleric', 1), character: 'character.host', at: [10, 8] },
    { key: 'hermit', hero: hero('wizard', 2), character: 'character.hermit', at: [4, 8] },
  ],
  objects: [{ kind: 'chest', key: 'chest', at: [8, 9], items: [{ item: 'item.longsword' }] }, { kind: 'lever', key: 'lever', at: [2, 2] }],
  secrets: [{ key: 'niche', name: 'A niche', at: [14, 2], dc: 20 }],
  passages: [{ key: 'up', name: 'Up', at: [1, 5], to: 'inn', arrive: 'well' }, { key: 'out', name: 'Out', at: [15, 5], to: 'sea', secret: 'crack' }],
})
const deps = (scene: Scene): RunDeps => ({ scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })) })
const [atInn, inCave] = [deps(inn), deps(cave)]
const begin = () => {
  const prepared = prepare(inn, content, { seed: 4 })
  return { world: namedWorld(sceneWorld(atInn, prepared), 'inn'), id: (key: string) => prepared.ids[key]! }
}
const there: Journey = { to: 'cave', arrive: null }
const back: Journey = { to: 'inn', arrive: null }
const down = (world: StoryWorld) => travel(world, atInn, inCave, there)
const up = (world: StoryWorld) => travel(world, inCave, atInn, back)
const later = (world: StoryWorld, rounds: number): StoryWorld => ({ ...world, game: { ...world.game, clock: world.game.clock + rounds } })
const does = (world: StoryWorld, effect: string, given: Record<string, string>) => story.host.apply(world, { do: effect, with: given }, null)
const at = (world: StoryWorld, id: string) => [world.places[id]!.x, world.places[id]!.y]

describe('to another scene', () => {
  it('the party arrives beside the way back, and nobody of the old scene is in the running game', () => {
    const { world, id } = begin()
    const now = down(world)
    expect(now.scene).toBe('cave')
    expect(Math.hypot(now.places[id('brana')]!.x - 1, now.places[id('brana')]!.y - 5)).toBeLessThan(1.6)
    for (const one of ['pell', 'dog']) expect(Math.hypot(now.places[id(one)]!.x - 1, now.places[id(one)]!.y - 5)).toBeLessThan(4)
    expect(now.game.creatures[id('goblin')]).toBeUndefined()
    expect(Object.values(now.game.items).some((i) => i.where.at === 'worn' && i.where.creature === id('goblin'))).toBe(false)
    expect(Object.values(now.game.instances).some((i) => i.bearer.id === id('goblin'))).toBe(false)
    expect(now.game.party).toEqual(world.game.party)
    expect(now.game.clock).toBe(world.game.clock)
  })
  it('the heroes over there are only for playing it by itself, and so are their pets', () => {
    const now = down(begin().world)
    expect(now.ids['brana']).toBeUndefined()
    expect(now.ids['pet']).toBeUndefined()
    expect(now.game.party).toHaveLength(2)
  })
  it('nobody shares a name with somebody who is elsewhere', () => {
    const { world, id } = begin()
    const now = down(world)
    expect(now.ids['goblin']).not.toBe(id('goblin'))
    expect(now.game.creatures[now.ids['goblin']!]!.definition).toBe('creature.goblin')
  })
  it('the bag comes along, and two chests with one key are two chests', () => {
    const { world } = begin()
    const chest = containerOf({ key: 'chest' })
    const rich = { ...world, game: change(world.game, content, (w) => { addItem(w, { item: 'item.club' }, { at: 'in', container: BAG }); container(w, BAG).money = 700 }).state }
    const now = down(rich)
    expect(itemsIn(now.game, BAG).map((i) => i.base)).toContain('item.club')
    expect(now.game.containers[BAG]!.money).toBe(700)
    expect(itemsIn(now.game, chest).map((i) => i.base)).toEqual(['item.longsword'])
    expect(itemsIn(up(now).game, chest).map((i) => i.base)).toEqual(['item.dagger'])
  })
  it('people are where they were seen last, also if two scenes know them', () => {
    const { world, id } = begin()
    const now = down(world)
    expect(now.here).toEqual(['character.hermit'])
    expect(visible(now)).not.toContain(id('host'))
    expect(now.ids['host']).toBe(id('host'))
    // The story still knows everything about them.
    expect(story.host.fact(now, 'level', 'character.host')).toBe(1)
    expect(up(now).here).toEqual(['character.host', 'character.guide'])
  })
  it('arrives where it is told to', () => {
    expect(arrivalIn(inn, 'well', 'cave')).toMatchObject({ at: [6.5, 6.5] })
    expect(arrivalIn(inn, null, 'cave')).toMatchObject({ key: 'down' })
    expect(arrivalIn(inn, null, 'sea')).toBeNull()
    const { world, id } = begin()
    const now = travel(down(world), inCave, atInn, { to: 'inn', arrive: 'well' })
    expect(Math.hypot(at(now, id('brana'))[0]! - 6.5, at(now, id('brana'))[1]! - 6.5)).toBeLessThan(1.5)
  })
})

describe('coming back', () => {
  it('everything is as it was left: what is taken, open and dead', () => {
    const { world, id } = begin()
    const chest = containerOf({ key: 'chest' })
    let left: StoryWorld = { ...world, objects: { ...world.objects, gate: 'open' }, game: change(world.game, content, (w) => {
      for (const item of Object.values(w.state.items)) if (item.where.at === 'in' && item.where.container === chest) item.where = { at: 'in', container: BAG }
      w.state.containers[chest]!.money = 0
      w.creature(id('goblin')).dead = true
    }).state }
    left = layBodies(left, content)
    const now = up(later(down(left), 20))
    expect(itemsIn(now.game, chest)).toEqual([])
    expect(now.game.containers[chest]!.money).toBe(0)
    expect(now.objects['gate']).toBe('open')
    expect(now.game.creatures[id('goblin')]!.dead).toBe(true)
    expect(at(now, id('goblin'))).toEqual(at(world, id('goblin')))
    expect(now.piles[`body:${id('goblin')}`]).toMatchObject({ of: id('goblin') })
    expect(itemsIn(now.game, `body:${id('goblin')}`).length).toBeGreaterThan(0)
    expect(now.left).not.toHaveProperty('inn')
    expect(Object.keys(now.left)).toEqual(['cave'])
  })
  it('going back and forth at once changes nothing', () => {
    const { world } = begin()
    const now = up(down(world))
    const bare = ({ game }: StoryWorld) => ({ ...game, counter: 0, items: Object.keys(game.items).sort(), instances: Object.keys(game.instances).sort(), creatures: Object.keys(game.creatures).filter((c) => !['wizard', 'iselin'].includes(c)).sort() })
    const hermit = now.creatures['character.hermit']!
    expect(bare(now).creatures.filter((c) => c !== hermit)).toEqual(bare(world).creatures)
    expect(now.objects).toEqual(world.objects)
  })
  it('a night heals those who are on their feet. A short while does not', () => {
    const { world, id } = begin()
    const hurt = { ...world, game: change(world.game, content, (w) => { w.creature(id('guard')).damage = 3; w.creature(id('goblin')).damage = 7; w.touch() }).state }
    const damage = (w: StoryWorld, key: string) => w.game.creatures[id(key)]!.damage
    expect(damage(up(later(down(hurt), 600)), 'guard')).toBe(3)
    const rested = up(later(down(hurt), 8 * 600))
    expect(damage(rested, 'guard')).toBe(0)
    // The goblin has 6 hit points: it lies on the ground, and nobody has looked after it.
    expect(look(hurt.game, content, (w) => w.hp(id('goblin')))).toBeLessThan(1)
    expect(damage(rested, 'goblin')).toBe(7)
    expect(rested.game.clock).toBe(world.game.clock + 8 * 600)
  })
  it('the party does not sleep a second time while others do', () => {
    const { world, id } = begin()
    const hurt = { ...world, game: change(world.game, content, (w) => { w.creature(id('pell')).damage = 4; w.touch() }).state }
    expect(up(later(down(hurt), 9 * 600)).game.creatures[id('pell')]!.damage).toBe(4)
  })
  it('spells run out for those who were left, and only once for the party', () => {
    const { world, id } = begin()
    const cast = (w: StoryWorld, who: string, left: number) => ({ ...w, game: change(w.game, content, (it) => { it.applyFeature(id(who), 'feature.bless', { source: id(who), ends: [{ on: 'rounds', creature: id(who), left }] }) }).state })
    const has = (w: StoryWorld, who: string) => look(w.game, content, (it) => it.has(id(who), 'feature.bless'))
    const now = up(later(down(cast(cast(cast(world, 'guard', 10), 'goblin', 90), 'pell', 10)), 30))
    expect([has(now, 'guard'), has(now, 'goblin'), has(now, 'pell')]).toEqual([false, true, true])
    const [left] = Object.values(now.game.instances).find((i) => i.bearer.id === id('goblin') && i.feature === 'feature.bless')!.ends
    expect(left).toMatchObject({ left: 60 })
  })
  it('a guard is where the round has taken them by now, and has calmed down', () => {
    const { world, id } = begin()
    const upset: StoryWorld = { ...world, notices: { [id('guard')]: { [id('pell')]: { level: 'suspicious', at: { x: 3, y: 3, layer: 0 }, since: 0 } } }, places: { ...world.places, [id('guard')]: { x: 3.5, y: 3.5, layer: 0, height: 0, facing: 0 } }, errands: { [id('guard')]: { do: 'look', to: { x: 3, y: 3, layer: 0 }, home: world.places[id('guard')]!, left: 0, until: 10 } } }
    const now = up(later(down(upset), 51))
    expect(at(now, id('guard'))[0]).toBeCloseTo(16.5, 0)
    expect(now.errands).toEqual({})
    expect(now.notices).toEqual({})
  })
  it('whoever the scene has got since then is there, and whoever is dead does not come again', () => {
    const { world, id } = begin()
    const away = down({ ...world, game: change(world.game, content, (w) => { w.creature(id('goblin')).dead = true }).state })
    const newer = SceneSchema.parse({ ...inn, creatures: [...inn.creatures, { key: 'rat', monster: 'creature.goblin', at: [4, 10] }], objects: [...inn.objects, { kind: 'lever', key: 'bell', at: [1, 1] }] })
    const now = travel(away, inCave, deps(newer), back)
    expect(now.places[now.ids['rat']!]).toMatchObject({ x: 4.5, y: 10.5 })
    expect(now.ids['goblin']).toBe(id('goblin'))
    expect(now.objects['bell']).toBe('up')
  })
  it('what was found stays found, and is worth something only once', () => {
    const { world, id } = begin()
    const found = { ...world, game: change(world.game, content, (w) => { w.state.secrets['crack']!.found = id('pell') }).state }
    const now = up(down(found))
    expect(now.game.secrets['crack']!.found).toBe(id('pell'))
    expect(Object.keys(down(found).game.secrets)).toEqual(['niche'])
    expect(namedWorld({ ...world, scene: null, awarded: ['secret:crack', 'lock:gate', 'foe:goblin', 'quest:quest.a'] }, 'inn').awarded).toEqual(['secret:inn/crack', 'lock:inn/gate', 'foe:goblin', 'quest:quest.a'])
  })
})

describe('a hero who was told to wait', () => {
  const split = () => {
    const { world, id } = begin()
    const told = act(world, { do: 'stay', who: id('pell'), on: true }, atInn)
    if (!told.ok) throw new Error(told.because)
    return { id, world: told.world, now: down(told.world) }
  }
  it('stays where they are, with their dog', () => {
    const { id, world, now } = split()
    expect(travellers(world, content)).toEqual([id('brana')])
    expect(isElsewhere(now, id('pell'))).toBe(true)
    expect(whereabouts(now, id('pell'))).toBe('inn')
    expect(visible(now)).not.toContain(id('pell'))
    expect(story.host.party(now)).toEqual({ main: id('brana'), present: [id('brana')], reserve: [id('pell')] })
    const again = up(now)
    expect(at(again, id('pell'))).toEqual(at(world, id('pell')))
    expect(at(again, id('dog'))).toEqual(at(world, id('dog')))
    expect(story.host.party(again).present).toEqual([id('brana'), id('pell')])
  })
  it('whoever leads goes, even if the others were told to stay without them', () => {
    const { id, world } = split()
    expect(travellers({ ...world, march: { ...world.march, leader: id('pell') } }, content)).toContain(id('pell'))
  })
  it('the story can send for them', () => {
    const { id, now } = split()
    const next = does(now, 'bring-along', { who: id('pell') })
    expect(isElsewhere(next, id('pell'))).toBe(false)
    expect(story.host.party(next).present).toContain(id('pell'))
  })
})

describe('the story reaches everywhere', () => {
  it('somebody comes from another scene, and is not in two places', () => {
    const { world, id } = begin()
    const now = does(down(world), 'arrive', { character: 'character.host' })
    expect(now.here).toContain('character.host')
    expect(now.left['inn']!.run.here).toEqual(['character.guide'])
    expect(up(now).here).toEqual(['character.guide'])
    expect(up(now).places[id('host')]).toBeUndefined()
    const joined = does(down(world), 'join', { character: 'character.guide' })
    expect(joined.game.party.map((m) => m.creature)).toContain(id('guide'))
    expect(up(joined).here).toEqual(['character.host'])
  })
  it('somebody goes to another scene, also where nobody has been yet, and is found at their place there', () => {
    const { world, id } = begin()
    const sent = does(world, 'arrive', { character: 'character.host', in: 'cave' })
    expect(sent.here).toEqual(['character.guide'])
    expect(visible(sent)).not.toContain(id('host'))
    const now = down(sent)
    expect(now.here).toEqual(['character.host', 'character.hermit'])
    expect(now.places[id('host')]).toMatchObject({ x: 10.5, y: 8.5 })
    // Whoever only comes later in that scene is there, too.
    const later = travel(does(world, 'arrive', { character: 'character.host', in: 'cave' }), atInn, deps({ ...cave, creatures: cave.creatures.map((c) => (c.key === 'host' ? { ...c, away: true } : c)) }), there)
    expect(later.here).toEqual(['character.host', 'character.hermit'])
    expect(later.places[id('host')]).toMatchObject({ x: 10.5, y: 8.5 })
    // Back again, before the party.
    const ahead = does(now, 'arrive', { character: 'character.host', in: 'inn' })
    expect(ahead.here).toEqual(['character.hermit'])
    expect(up(ahead).here).toEqual(['character.guide', 'character.host'])
    expect(up(ahead).places[id('host')]).toMatchObject({ x: 10.5, y: 3.5 })
    // The scene where the party is, is no other one. Without a running scene there is only one place.
    expect(does(now, 'arrive', { character: 'character.host', in: 'cave' }).here).toContain('character.host')
    expect(does({ ...world, scene: null }, 'arrive', { character: 'character.host', in: 'cave' }).here).toContain('character.host')
  })
  it('a thing somewhere else changes, also where nobody has been yet', () => {
    const { world } = begin()
    const pulled = does(world, 'set-object', { object: 'cave/lever', to: 'down' })
    expect(pulled.objects['lever']).toBeUndefined()
    const now = down(pulled)
    expect(now.objects['lever']).toBe('down')
    expect(now.places[now.ids['goblin']!]).toMatchObject({ x: 12.5, y: 8.5 })
    expect(up(does(now, 'set-object', { object: 'inn/gate', to: 'locked' })).objects['gate']).toBe('locked')
    expect(does(now, 'set-object', { object: 'cave/lever', to: 'up' }).objects['lever']).toBe('up')
  })
  it('a hidden thing is shown without a roll, here and somewhere else, also where nobody has been yet', () => {
    const { world } = begin()
    const shown = does(world, 'show-secret', { secret: 'crack' })
    expect(shown.game.secrets['crack']!.found).toBe('story')
    // Being told is no discovery.
    expect(countDiscoveries(shown, content)).toBe(shown)
    const below = down(world)
    expect(up(does(below, 'show-secret', { secret: 'inn/crack' })).game.secrets['crack']).toMatchObject({ name: 'A crack', found: 'story' })
    const ahead = down(does(world, 'show-secret', { secret: 'cave/niche' }))
    expect(ahead.game.secrets['niche']).toMatchObject({ name: 'A niche', dc: 20, found: 'story' })
    expect(down(world).game.secrets['niche']!.found).toBeNull()
  })
  it('whoever has found it stays the one who did', () => {
    const { world, id } = begin()
    const found = { ...world, game: change(world.game, content, (w) => { w.state.secrets['crack']!.found = id('pell') }).state }
    expect(does(found, 'show-secret', { secret: 'crack' }).game.secrets['crack']!.found).toBe(id('pell'))
  })
  it('a hidden thing that is not there is a mistake', () => {
    expect(() => does(begin().world, 'show-secret', { secret: 'crak' })).toThrow('There is no hidden thing "crak" here. There are: crack.')
  })
  it('it can send the party on a journey', () => {
    const { world } = begin()
    expect(does(world, 'travel', { to: 'cave', arrive: 'out' }).journey).toEqual({ to: 'cave', arrive: 'out' })
    expect(does(world, 'travel', { to: 'cave' }).journey).toEqual(there)
    expect(depart(does(world, 'travel', { to: 'cave' }), atInn).journey).toBeNull()
  })
})

describe('passages', () => {
  it('are shut with their door, and unknown until somebody finds them', () => {
    const { world, id } = begin()
    const [way, , ] = inn.passages
    expect(passageOpen(way!, world)).toBe(false)
    expect(passageOpen(way!, { objects: { gate: 'open' } })).toBe(true)
    const hidden = cave.passages[1]!
    expect(passageShown(hidden, world.game)).toBe(false)
    expect(passageShown(hidden, change(world.game, content, (w) => { w.state.secrets['crack']!.found = id('pell') }).state)).toBe(true)
  })
})
it('a save keeps every scene, and goes on from there', () => {
  const { world, id } = begin()
  const now = down(world)
  const loaded = story.host.load(JSON.parse(JSON.stringify(story.host.save(now))))
  expect(loaded).toEqual(now)
  expect(up(loaded).places[id('goblin')]).toEqual(world.places[id('goblin')])
  expect(whyNoSwap(loaded, inCave)).not.toBeUndefined()
})
describe('the look of the interface', () => {
  it('is that of the game until a story changes it, and goes along to the next scene', () => {
    const { world } = begin()
    expect(world.skin).toBeNull()
    expect(down(does(world, 'set-interface', { to: 'wire-and-thorns' })).skin).toBe('wire-and-thorns')
  })
  it('can stay where it is at home, until a hero who comes along has a mythic tier', () => {
    const told = does(begin().world, 'set-interface', { to: 'wire-and-thorns' })
    const home = { ...cave, 'interface-at-home': 'wire-and-thorns' }
    const mythic = (as: 'active' | 'reserve' | 'temporary'): StoryWorld => {
      const world = structuredClone(told)
      world.game.party[0]!.as = as
      world.game.creatures[world.game.party[0]!.creature]!.progressions.push({ ...world.game.creatures[world.game.party[0]!.creature]!.progressions[0]!, id: 'path.anything', level: 1 })
      return world
    }
    expect([interfaceTold(told, inn, 'everywhere'), interfaceTold(told, inn, 'at-home'), interfaceTold(told, home, 'at-home')]).toEqual(['wire-and-thorns', null, 'wire-and-thorns'])
    expect(interfaceTold(told, { ...cave, 'interface-at-home': 'ice' }, 'at-home')).toBeNull()
    expect((['active', 'reserve', 'temporary'] as const).map((as) => interfaceTold(mythic(as), inn, 'at-home'))).toEqual(['wire-and-thorns', null, null])
    // Before the story has changed anything, no place and no tier does.
    expect(interfaceTold(begin().world, home, 'at-home')).toBeNull()
    // It is only held back: the story still knows of it.
    expect(told.skin).toBe('wire-and-thorns')
  })
})

describe('somebody new while the party has split up', () => {
  const order = (world: StoryWorld, it: Parameters<typeof act>[1]): StoryWorld => { const done = act(world, it, atInn); if (!done.ok) throw new Error(done.because); return done.world }
  const joined = (world: StoryWorld) => does(world, 'join', { character: 'character.guide' })
  const go = (world: StoryWorld, who: string) => Array.from({ length: 10 }).reduce<StoryWorld>((now) => order(now, { do: 'pass', beats: 30 }), order(world, { do: 'go', who, to: atInn.ground.locate(6, 10, 0)! }))
  const far = (world: StoryWorld, a: string, b: string) => Math.hypot(world.places[a]!.x - world.places[b]!.x, world.places[a]!.y - world.places[b]!.y)
  it('everybody on their own: they walk with whoever is selected, and the others stay on their own', () => {
    const { world, id } = begin()
    const now = go(joined(order(order(world, { do: 'split' }), { do: 'lead', who: id('pell') })), id('pell'))
    expect(now.march.alone).toEqual([id('brana')])
    expect(far(now, id('guide'), id('pell'))).toBeLessThan(4)
    expect(at(now, id('brana'))).toEqual(at(world, id('brana')))
  })
  it('one on their own: they walk with the others', () => {
    const { world, id } = begin()
    const now = go(joined(order(world, { do: 'stay', who: id('pell'), on: true })), id('brana'))
    expect(now.march.alone).toEqual([id('pell')])
    expect(far(now, id('guide'), id('brana'))).toBeLessThan(4)
  })
  it('somebody who was on their own when they left comes back to the others', () => {
    const { world, id } = begin()
    const alone = order(joined(world), { do: 'stay', who: id('guide'), on: true })
    expect(joined(does(alone, 'part', { character: 'character.guide' })).march.alone).toEqual([])
  })
})
