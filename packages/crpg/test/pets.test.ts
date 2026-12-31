// Companions that come with a feature, in the world: where they stand, who sees them, and what a night does.
import { change, petOf, syncFeatures } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { act, activeParty, arrivals, beginFight, groundOf, marching, openStory, prepare, sceneWorld, SceneSchema, visible, type RunDeps, type StoryWorld } from '../src/index.ts'

const content = rulesContent([...loadDefinitions(), ...[
  { id: 'creature.pack-dog', name: 'Pack dog', under: 'creature.dog', hitDice: 0, bab: 0, saves: { fort: 0, ref: 0, will: 0 } },
  { id: 'class.pack', name: 'Pack', companion: true, hitDie: 8, bab: 'three-quarters', goodSaves: ['fort', 'ref'], table: {} },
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
