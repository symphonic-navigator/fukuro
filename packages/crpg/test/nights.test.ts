// Resting places and the risk of a night: what a camp gives, who comes in the dark, and what is left of a night that was cut short.
import { change, scriptedDice } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, it } from 'vitest'
import { groundOf, lastingOn, nightBetween, nightHere, morningWords, openStory, prepare, raidTonight, SceneSchema, sceneWorld, sleepThrough, supperOf, type RunDeps, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const { host } = openStory(content, { definitions: [] })
const RATION = 'item.trail-ration'
const make = (more: object = {}, settings: RunDeps['settings'] = {}) => {
  const scene = SceneSchema.parse({
    name: 'wild', size: [60, 12], light: 'normal', camps: [{ key: 'fire', name: 'The fire', at: [6, 6] }], creatures: [
      { key: 'brana', hero: hero('fighter', 3), at: [30, 5] }, { key: 'pell', hero: hero('wizard', 3), at: [30, 7] },
      { key: 'orc', monster: 'creature.orc', at: [57, 6] }, { key: 'wolf', monster: 'creature.wolf', at: [2, 2], away: true }, { key: 'cub', monster: 'creature.wolf', at: [2, 3], away: true },
    ], groups: [{ key: 'pack', as: 'foe', members: ['wolf', 'cub'] }], ...more,
  })
  const prepared = prepare(scene, content, { seed: 4 })
  const deps: RunDeps = { scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })), settings }
  const { ids } = prepared as { ids: Record<string, string> }
  const world = { ...sceneWorld(deps, prepared), scene: 'wild' }
  return { deps, ids, world, id: (key: string) => ids[key]!, atFire: { ...world, places: { ...world.places, [ids['brana']!]: { ...world.places[ids['brana']!]!, x: 6, y: 5 }, [ids['pell']!]: { ...world.places[ids['pell']!]!, x: 6, y: 7 } } } }
}
const dice = (world: StoryWorld, ...next: number[]): StoryWorld => ({ ...world, game: { ...world.game, dice: scriptedDice(next) } })
const hurt = (world: StoryWorld, by: number): StoryWorld => ({ ...world, game: change(world.game, content, (w) => { for (const { creature } of w.state.party) w.creature(creature).damage = by }).state })

it('nobody comes unless the game or the scene says so', () => {
  const { world, deps } = make({ nights: [{ raiders: ['pack'] }] })
  expect(nightHere(world, deps)).toEqual({ camp: null, risk: 0, supplies: null, boon: null })
  // Not even a die is thrown.
  expect(raidTonight(world, deps)).toEqual({ world, raid: null })
})
it('the setting is the risk everywhere, a scene and a part of it have their own, and a camp is safe', () => {
  const risk = 0.2
  expect(nightHere(make({ nights: [{ raiders: ['pack'] }] }, { risk }).world, make({ nights: [{ raiders: ['pack'] }] }, { risk }).deps).risk).toBe(0.2)
  const { world, atFire, deps, id } = make({ nights: [{ shapes: [{ at: [50, 6], size: [20, 12] }], risk: 0.9, raiders: ['orc'] }, { risk: 0.4, raiders: ['pack'] }] }, { risk })
  const there = { ...world, places: { ...world.places, [id('brana')]: { ...world.places[id('brana')]!, x: 45 } } }
  expect([world, there, atFire].map((w) => nightHere(w, deps).risk)).toEqual([0.4, 0.9, 0])
  const risky = make({ camps: [{ key: 'fire', at: [6, 6], risk: 0.1 }], nights: [{ raiders: ['pack'] }] })
  expect(nightHere(risky.atFire, risky.deps)).toMatchObject({ camp: 'fire', risk: 0.1 })
})
it('there is no risk without anybody who could come', () => {
  const none = make({}, { risk: 0.5 })
  expect(nightHere(none.world, none.deps).risk).toBe(0)
  const { world, deps, id } = make({ nights: [{ raiders: ['pack'] }] }, { risk: 0.5 })
  const kill = (w: StoryWorld, ...keys: string[]) => ({ ...w, game: change(w.game, content, (it) => { for (const key of keys) it.creature(id(key)).dead = true }).state })
  expect([kill(world, 'wolf'), kill(world, 'wolf', 'cub')].map((w) => nightHere(w, deps).risk)).toEqual([0.5, 0])
})
it('a die decides whether somebody comes, who it is and when', () => {
  const { world, deps, id } = make({ nights: [{ risk: 0.25, raiders: ['orc', 'pack'] }] })
  const quiet = raidTonight(dice(world, 26), deps)
  expect(quiet.raid).toBeNull()
  const { world: after, raid } = raidTonight(dice(world, 25, 2, 3), deps)
  expect(raid).toEqual({ hours: 3, by: [id('wolf'), id('cub')] })
  // They stand where the light ends, and not in the bed of anybody.
  for (const who of raid!.by) {
    const at = after.places[who]!
    const feet = Math.hypot(at.x - after.places[id('brana')]!.x, at.y - after.places[id('brana')]!.y) * 5
    expect(feet).toBeGreaterThan(20)
    expect(feet).toBeLessThan(50)
  }
  expect(world.places[id('wolf')]).toBeUndefined()
  // The orc stands in the scene already, and comes over.
  const orc = raidTonight(dice(world, 1, 1, 7), deps)
  expect(orc.raid).toEqual({ hours: 7, by: [id('orc')] })
  expect(orc.world.places[id('orc')]!.x).toBeLessThan(42)
})
it('a night that is cut short gives back what it was worth, and costs no food', () => {
  const { world, deps, id } = make({}, { rations: RATION })
  const before = host.give(hurt(world, 16), RATION, 2)
  const supper = supperOf(before, deps, host)
  const after = sleepThrough(before, content, host, supper, { hours: 4 })
  expect([after.game.creatures[id('brana')]!.damage, supperOf(after, deps, host)!.have, after.game.clock - before.game.clock]).toEqual([8, 2, 2400])
})
it('where there are supplies nobody eats what is in the bag: for good, or for so many nights', () => {
  const always = make({ camps: [{ key: 'fire', at: [6, 6], supplies: true }] }, { rations: RATION })
  expect([nightHere(always.atFire, always.deps).supplies, supperOf(always.atFire, always.deps, host)]).toEqual(['always', null])
  expect(supperOf(always.world, always.deps, host)).not.toBeNull()
  const once = make({ camps: [{ key: 'fire', at: [6, 6], supplies: 1 }] }, { rations: RATION })
  const before = hurt(once.atFire, 10)
  const here = nightHere(before, once.deps)
  expect([here.supplies, supperOf(before, once.deps, host)]).toEqual([1, null])
  // Torn from sleep, they have not eaten it.
  expect(nightHere(sleepThrough(before, content, host, null, { here, hours: 3 }), once.deps).supplies).toBe(1)
  const after = sleepThrough(before, content, host, null, { here })
  expect(after.game.creatures[once.id('brana')]!.damage).toBe(0)
  expect([nightHere(after, once.deps).supplies, supperOf(after, once.deps, host)?.have]).toEqual([null, 0])
  // A save keeps it, and one from before has touched nothing.
  expect(nightHere(host.load(host.save(after)), once.deps).supplies).toBeNull()
  const { supplied: _, ...old } = host.save(before) as Record<string, never>
  expect(nightHere(host.load(old as never), once.deps).supplies).toBe(1)
})
it('a camp can give something for the day, to everybody who has slept there the whole night', () => {
  const { atFire, deps, id } = make({ camps: [{ key: 'fire', at: [6, 6], boon: { feature: 'feature.bless', hours: 24 } }] })
  const here = nightHere(atFire, deps)
  expect(here.boon).toEqual({ feature: 'feature.bless', hours: 24 })
  const after = sleepThrough(atFire, content, host, null, { here })
  const boons = (w: StoryWorld) => { const out: (number | null)[] = []; change(w.game, content, (it) => { for (const who of ['brana', 'pell']) out.push(...lastingOn(it, id(who)).map((l) => l.rounds)) }); return out }
  expect(boons(after)).toEqual([14400, 14400])
  expect(morningWords(nightBetween(atFire.game, after.game, content)[0]!)).toBe('Bless for 24 hours')
  expect(boons(sleepThrough(atFire, content, host, null, { here, hours: 5 }))).toEqual([])
  // The next night renews it, and does not add another one.
  expect(boons(sleepThrough(after, content, host, null, { here }))).toEqual([14400, 14400])
})
