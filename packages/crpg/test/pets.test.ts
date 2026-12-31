// Companions that come with a feature, in the world: where they stand, who sees them, and what a night does.
import { change, checkVictory, look, petOf, syncFeatures } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { act, activeParty, arrivals, beginFight, endFight, groundOf, marching, openStory, prepare, sceneWorld, SceneSchema, squaresNow, visible, withPets, type RunDeps, type StoryWorld } from '../src/index.ts'

const content = rulesContent([...loadDefinitions(), ...[
  { id: 'creature.pack-dog', name: 'Pack dog', under: 'creature.dog', hitDice: 0, bab: 0, saves: { fort: 0, ref: 0, will: 0 } },
  { id: 'class.pack', name: 'Pack', companion: true, hitDie: 8, bab: 'three-quarters', goodSaves: ['fort', 'ref'], table: {} },
  { id: 'creature.proud-dog', name: 'Proud dog', under: 'creature.pack-dog', features: ['feature.proud'] },
  { id: 'feature.proud', name: 'Proud', kind: 'monster-ability', rules: [{ rule: 'gives-up', set: 'feature.offended' }] },
  { id: 'feature.offended', name: 'Offended', kind: 'condition', tags: ['out-of-it'], rules: [{ rule: 'can-act', set: false }] },
  { id: 'creature.clever-dog', name: 'Clever dog', under: 'creature.pack-dog', features: ['feature.clever'] },
  { id: 'feature.clever', name: 'Clever', kind: 'monster-ability', modifiers: [{ stat: 'skill.heal', value: 40 }, { stat: 'skill.diplomacy', value: 40 }, { stat: 'skill.perception', value: 40 }],
    rules: [{ rule: 'rolls-along', set: true }, { rule: 'knows-aid', set: true }, { rule: 'holds-out', set: false }],
  },
  { id: 'feature.clever-friend', name: 'Clever friend', kind: 'choice', brings: { as: 'clever', creature: 'creature.clever-dog', class: 'class.pack', level: 'level' } },
  { id: 'feature.found-a-friend', name: 'Found a friend', kind: 'choice', brings: { as: 'found', creature: 'creature.proud-dog', class: 'class.pack', level: 'level', unique: true } },
  { id: 'feature.bound-to-a-friend', name: 'Bound to a friend', kind: 'choice', brings: { as: 'bound', creature: 'creature.proud-dog', class: 'class.pack', level: 'level' } },
  { id: 'feature.dog-friend', name: 'Friend of dogs', kind: 'feat', brings: { as: 'pack', creature: 'creature.pack-dog', class: 'class.pack', level: 'level - 2' } },
].map((data) => ({ data, source: 'test' }))])
const start = (level = 3, more: object = {}) => {
  const scene = SceneSchema.parse({
    name: 'wild', size: [40, 12], light: 'normal', camps: [{ key: 'fire', name: 'The fire', at: [6, 6] }], creatures: [
      { key: 'brana', hero: { ...hero('fighter', level), feats: ['feature.dog-friend'] }, at: [3, 5] }, { key: 'pell', hero: hero('rogue', 3), at: [12, 7] },
      { key: 'stranger', hero: { ...hero('fighter', 3), name: 'Stranger', feats: ['feature.dog-friend'] }, character: 'character.stranger', side: 'bystanders', at: [20, 4] },
      { key: 'orc', monster: 'creature.orc', at: [30, 6] },
    ], ...more,
  })
  const prepared = prepare(scene, content, { seed: 4 })
  const deps: RunDeps = { scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })), settings: {} }
  const ids = prepared.ids as Record<string, string>
  const world = sceneWorld(deps, prepared)
  return { deps, world, id: (key: string) => ids[key]!, show: (w: StoryWorld) => arrivals(w, deps, ids), host: openStory(content, { definitions: [] }).host }
}
const far = (world: StoryWorld, a: string, b: string) => Math.hypot(world.places[a]!.x - world.places[b]!.x, world.places[a]!.y - world.places[b]!.y)
const pet = (world: StoryWorld, master: string) => petOf(world.game, master, 'pack')
const edit = (world: StoryWorld, run: Parameters<typeof change>[2]): StoryWorld => ({ ...world, game: change(world.game, content, run).state })

describe('a companion that comes with a feature', () => {
  it('stands beside its master, marches with them, and fights with them', () => {
    const { deps, world, id } = start()
    const dog = pet(world, id('brana'))!.id
    expect(far(world, dog, id('brana'))).toBeLessThan(2.5)
    expect([visible(world).includes(dog), activeParty(world.game).includes(dog), marching(world, content).includes(dog)]).toEqual([true, true, true])
    let on = world
    const gone = act(on, { do: 'go', who: id('brana'), to: { x: 16, y: 6, layer: 0 } }, deps)
    if (!gone.ok) throw new Error(gone.because)
    on = gone.world
    for (let i = 0; i < 25; i++) { const next = act(on, { do: 'pass', beats: 10 }, deps); if (next.ok) on = next.world }
    expect(far(on, dog, id('brana'))).toBeLessThan(5)
    const begun = beginFight(on, [id('orc')], deps)
    if (!begun.ok) throw new Error(begun.reason)
    expect(Object.keys(begun.state.encounter!.positions)).toContain(dog)
  })
  it('is named right behind its master, whoever else is there', () => {
    const { world, id } = start()
    const dog = pet(world, id('brana'))!.id
    expect(withPets(world.game, [id('brana'), id('pell')])).toEqual([id('brana'), dog, id('pell')])
    expect(withPets(world.game, [id('pell'), id('brana'), dog])).toEqual([id('pell'), id('brana'), dog])
    expect(withPets(world.game, [id('pell')])).toEqual([id('pell')])
  })
  it('comes with a level to where its master stands, and is gone from there when they lose it', () => {
    const { world, id, show } = start(2)
    expect(pet(world, id('brana'))).toBeUndefined()
    const grown = show(edit(world, (w) => { w.creature(id('brana')).progressions[0]!.level = 3; w.touch(); syncFeatures(w, id('brana')) }))
    const dog = pet(grown, id('brana'))!.id
    expect(far(grown, dog, id('brana'))).toBeLessThan(2.5)
    const alone = show(edit(grown, (w) => { w.creature(id('brana')).feats = []; w.touch(); syncFeatures(w, id('brana')) }))
    expect([alone.game.creatures[dog], alone.places[dog]]).toEqual([undefined, undefined])
  })
  it('comes over to the party with whoever joins', () => {
    const { world, id, host } = start()
    expect(pet(world, id('stranger'))).toMatchObject({ side: 'bystanders', controller: 'ai' })
    const joined = host.apply(world, { do: 'join', with: { character: 'character.stranger' } }, null)
    expect(pet(joined, id('stranger'))).toMatchObject({ side: 'heroes', controller: 'player' })
  })
  it('lies where it has died, and is with its master again after a night', () => {
    const { world, id, show, host } = start()
    const dog = pet(world, id('brana'))!.id
    const dead = show({ ...edit(world, (w) => { w.creature(dog).dead = true; w.touch() }), places: { ...world.places, [dog]: { ...world.places[dog]!, x: 30, y: 9 } } })
    expect([dead.places[dog]!.x, activeParty(dead.game).includes(dog)]).toEqual([30, false])
    const morning = show(host.apply(dead, { do: 'rest', with: {} }, null))
    expect(morning.game.creatures[dog]!.dead).toBe(false)
    expect(far(morning, dog, id('brana'))).toBeLessThan(2.5)
  })
})

describe('a companion that keeps out of fights', () => {
  const FAMILIAR = { spec: { ...hero('wizard', 3), classes: [{ id: 'class.wizard', level: 3, choices: { school: ['feature.universalist'], 'arcane-bond': ['feature.familiar-cat'] } }] } }
  const scene = () => start(3, { creatures: [{ key: 'odile', hero: FAMILIAR.spec, at: [6, 6] }, { key: 'orc', monster: 'creature.orc', at: [12, 6] }] })
  const cat = (world: StoryWorld, master: string) => petOf(world.game, master, 'familiar')!.id
  it('stays where it is, is in nobody\'s way, and is still there afterwards', () => {
    const { deps, world, id } = scene()
    const pet = cat(world, id('odile'))
    const begun = beginFight(world, [id('orc')], deps)
    if (!begun.ok) throw new Error(begun.reason)
    const { positions, map } = begun.state.encounter!
    expect([id('odile') in positions, pet in positions]).toEqual([true, false])
    const square = squaresNow(world, deps, []).squareFor(pet)!
    expect(map.obstacles).not.toContain(`${square.x},${square.y}`)
    const after = endFight(begun.world, begun.state, deps)
    expect([after.places[pet] !== undefined, after.game.creatures[pet]!.dead]).toEqual([true, false])
    expect(marching(after, content)).toContain(pet)
  })
  it('is no reason to raise an alarm', () => {
    const { deps, world, id } = scene()
    const pet = cat(world, id('odile'))
    // It sits right before the orc, and its master is far away behind them.
    const near: StoryWorld = { ...world, places: { ...world.places, [pet]: { ...world.places[id('orc')]!, x: 15 }, [id('odile')]: { ...world.places[id('odile')]!, x: 0.5, y: 11.5 } } }
    const passed = (from: StoryWorld) => { const done = act(from, { do: 'pass', beats: 20 }, deps); if (!done.ok) throw new Error(done.because); return Object.keys(done.world.notices[id('orc')] ?? {}) }
    expect(passed(near)).not.toContain(pet)
    expect(passed(edit(near, (w) => { w.applyFeature(pet, 'feature.into-the-fray', { source: pet, ends: [] }) }))).toContain(pet)
  })
  it('fights if it has been told to', () => {
    const { deps, world, id } = scene()
    const pet = cat(world, id('odile'))
    const called = edit(world, (w) => { w.applyFeature(pet, 'feature.into-the-fray', { source: pet, ends: [] }) })
    const begun = beginFight(called, [id('orc')], deps)
    if (!begun.ok) throw new Error(begun.reason)
    expect(pet in begun.state.encounter!.positions).toBe(true)
  })
  it('keeps out of the fights of its master on the other side, too', () => {
    const { deps, world, id } = start(3, { creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [6, 6] }, { key: 'odile', hero: FAMILIAR.spec, side: 'monsters', at: [12, 6] }] })
    const begun = beginFight(world, [id('odile')], deps)
    if (!begun.ok) throw new Error(begun.reason)
    expect(cat(world, id('odile')) in begun.state.encounter!.positions).toBe(false)
  })
  it('comes with a story, whatever class its master has, and grows with them', () => {
    const { world, id, host, show } = start(2)
    const met = show(host.apply(world, { do: 'bestow', with: { feature: 'feature.found-a-friend', character: id('pell') } }, null))
    const dog = petOf(met.game, id('pell'), 'found')!
    expect(dog).toMatchObject({ side: 'heroes', controller: 'player', name: 'Proud dog' })
    expect(dog.progressions[0]!.level).toBe(3)
    expect(far(met, dog.id, id('pell'))).toBeLessThan(2.5)
    // Told twice, there is still only one.
    const again = show(host.apply(met, { do: 'bestow', with: { feature: 'feature.found-a-friend', character: id('pell') } }, null))
    expect(Object.values(again.game.creatures).filter((c) => c.definition === 'creature.proud-dog')).toHaveLength(1)
  })
  it('is there once, also if a class brings the same one later', () => {
    const { world, id, host, show } = start(2)
    const give = (from: typeof world, feature: string) => show(host.apply(from, { do: 'bestow', with: { feature, character: id('pell') } }, null))
    const met = give(world, 'feature.found-a-friend')
    const bound = give(met, 'feature.bound-to-a-friend')
    expect(Object.values(bound.game.creatures).filter((c) => c.definition === 'creature.proud-dog')).toHaveLength(1)
    expect(petOf(bound.game, id('pell'), 'bound')).toBeDefined()
    expect(petOf(bound.game, id('pell'), 'found')).toBeUndefined()
  })
  it('has had enough instead of falling, and is back after the fight without an injury', () => {
    const { deps, world, id, host, show } = start(2)
    const met = show(host.apply(world, { do: 'bestow', with: { feature: 'feature.found-a-friend', character: id('pell') } }, null))
    const dog = petOf(met.game, id('pell'), 'found')!.id
    const begun = beginFight(met, [id('orc')], deps)
    if (!begun.ok) throw new Error(begun.reason)
    const { state } = change(begun.state, content, (w) => { w.damage({ target: dog, source: id('orc'), parts: [{ amount: 200, type: 'slashing', label: 'test' }] }) })
    const now = (game: typeof state) => look(game, content, (w) => ({ up: w.isUp(dog), gaveUp: w.gaveUp(dog), hurt: w.has(dog, 'feature.injured'), dead: w.creature(dog).dead }))
    expect(now(state)).toEqual({ up: false, gaveUp: true, hurt: false, dead: false })
    const after = endFight(begun.world, { ...state, encounter: { ...state.encounter!, winner: 'heroes', outcome: 'victory' } }, deps)
    expect(now(after.game)).toEqual({ up: true, gaveUp: false, hurt: false, dead: false })
  })
})

describe('a companion that is more than an animal', () => {
  const option = (skill: string, id: string, more = {}) => ({ id: `try~aaaaa${id}`, text: 'Try.', summary: 'x', once: 'no', check: { skill, dc: 45, success: 'a', failure: 'a', ...more } })
  const dialogue = { id: 'dialogue.wound', summary: 'x', start: [{ to: 'a' }], nodes: [{ id: 'a~aaaaa1', text: 'Somebody is hurt.', options: [option('heal', '2'), option('diplomacy', '3'), option('sense-motive', '4', { who: 'main' }), { id: 'leave~aaaaa5', text: 'Leave.', leave: true }] }] }
  const met = (feature: string) => {
    const it = start(3)
    const world = it.show(it.host.apply(it.world, { do: 'bestow', with: { feature, character: it.id('brana') } }, null))
    const dog = Object.values(world.game.creatures).find((c) => c.link?.to === it.id('brana') && c.link.by !== 'pack')!.id
    return { ...it, world, dog }
  }
  const rollers = (world: StoryWorld) => {
    const story = openStory(content, { definitions: [{ data: dialogue }] })
    const step = story.talk(story.start(world, { seed: 1 }).game, { with: 'dialogue.wound' })
    if (step.status !== 'talking') throw new Error(step.status)
    return step.talk.view.options.map((o) => o.check?.roller)
  }
  it('rolls for the party, but it does not talk', () => {
    const { world, dog, id } = met('feature.clever-friend')
    const [heal, diplomacy, motive] = rollers(world)
    expect(heal).toBe(dog)
    expect(diplomacy).not.toBe(dog)
    expect(motive).toBe(id('brana'))
    // Not without the rule, not while it is down, and it is still no member of the party.
    const plain = met('feature.found-a-friend')
    expect(rollers(plain.world)[0]).not.toBe(plain.dog)
    expect(rollers(edit(world, (w) => { w.applyFeature(dog, 'feature.knocked-out', { source: dog, ends: [] }) }))[0]).not.toBe(dog)
  })
  const fight = (feature: string) => {
    const it = met(feature)
    const begun = beginFight(it.world, [it.id('orc')], it.deps)
    if (!begun.ok) throw new Error(begun.reason)
    const others = Object.keys(begun.state.encounter!.positions).filter((who) => who !== it.dog && begun.state.creatures[who]!.side === 'heroes')
    const down = (count: number) => change(begun.state, content, (w) => { for (const who of others.slice(0, count)) w.damage({ target: who, source: it.id('orc'), parts: [{ amount: w.hp(who) + 1, type: 'slashing', label: 'test' }] }); checkVictory(w) }).state
    return { ...it, others, down }
  }
  it('does not fight on alone', () => {
    const { others, down } = fight('feature.clever-friend')
    expect(down(others.length - 1).encounter!.winner).toBeNull()
    expect(down(others.length).encounter!.winner).toBe('monsters')
    const plain = fight('feature.found-a-friend')
    expect(plain.down(plain.others.length).encounter!.winner).toBeNull()
  })
})
