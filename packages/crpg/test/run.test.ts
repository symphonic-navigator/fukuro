// Walking around while nobody fights: up and down, through doors, together. The numbers come from the rulebook and the scene.
import { describe, expect, it } from 'vitest'
import { hasLine, reachableFor } from './help.ts'
import { look } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import type { Location } from '@fukuro/world'
import { act, beginFight, endFight, groundOf, inReach, openStory, prepare, SceneSchema, sceneWorld, usesOf, type Footprint, type Order, type RunEvent, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const footprint = (asset: string): Footprint => ({ blocks: asset.startsWith('wall') ? 'sight' : asset === 'low' ? 'movement' : 'none', x: 0.5, y: 0.5 })
const play = (raw: object, ids: string[] = ['mira']) => {
  const scene = SceneSchema.parse({ name: 'test', ...raw })
  const ground = groundOf(scene, footprint)
  const deps = { scene, ground, content }
  const prepared = prepare(scene, content, { seed: 4 })
  let world: StoryWorld = sceneWorld(deps, prepared)
  let events: RunEvent[] = []
  const table = {
    deps, id: (key: string) => prepared.ids[key]!, get world() { return world }, set world(next) { world = next }, get events() { return events },
    order(order: Order): string | null {
      const done = act(world, order, deps)
      if (!done.ok) return done.because
      ;[world, events] = [done.world, [...events, ...done.events]]
      return null
    },
    /** Lets time go by until somebody has arrived. Gives the beats it took, and every place on the way. */
    until(who: string, most = 3000): { beats: number; places: Location[] } {
      const places: Location[] = []
      let beats = 0
      while (world.walks[who] && beats < most) {
        expect(table.order({ do: 'pass', beats: 1 })).toBeNull()
        places.push(world.places[who]!)
        beats++
      }
      return { beats, places }
    },
    at: (key: string) => world.places[prepared.ids[key]!]!,
    to: (x: number, y: number, height = 0) => ground.locate(x, y, height)!,
  }
  void ids
  return table
}
const mira = { key: 'mira', hero: hero('fighter', 3) }
const bridge = { size: [20, 12], floors: [{ at: [10, 6], size: [10, 2], height: 10 }], stairs: [{ from: [1, 6], to: [5, 6], bottom: 0, top: 10 }, { from: [19, 6], to: [15, 6], bottom: 0, top: 10 }] }

describe('a bridge over a path', () => {
  it('one can walk over it and below it, and a saved game goes on in the same place', () => {
    const t = play({ ...bridge, creatures: [{ ...mira, at: [0.5, 6] }] })
    const id = t.id('mira')
    expect(t.order({ do: 'go', who: id, to: t.to(19.5, 6) })).toBeNull()
    const over = t.until(id)
    expect(Math.max(...over.places.map((p) => t.deps.ground.heightAt(p)))).toBeCloseTo(10)
    // 19 squares at 12 squares in 60 beats: 95 beats, and a little more for the detour around nothing.
    expect(over.beats).toBeGreaterThanOrEqual(94)
    expect(over.beats).toBeLessThan(110)
    // Below: from north to south, always on the ground.
    t.order({ do: 'go', who: id, to: t.to(10, 1) })
    t.until(id)
    t.order({ do: 'go', who: id, to: t.to(10, 11) })
    const under = t.until(id)
    expect(under.places.some((p) => Math.abs(p.x - 10) < 1 && Math.abs(p.y - 6) < 0.3)).toBe(true)
    expect(Math.max(...under.places.map((p) => t.deps.ground.heightAt(p)))).toBe(0)
  })
  it('is saved with the story: in the middle of the bridge, still walking', () => {
    const t = play({ ...bridge, creatures: [{ ...mira, at: [0.5, 6] }] })
    const id = t.id('mira')
    t.order({ do: 'go', who: id, to: t.to(19.5, 6) })
    t.order({ do: 'pass', beats: 45 })
    expect(t.at('mira').height).toBe(10)
    const story = openStory(content, { definitions: [] })
    const game = story.start(t.world, { seed: 1 }).game
    const again = story.load(story.save(game)).game.world
    expect(again.places).toEqual(t.world.places)
    expect(again.beat).toBe(45)
    const [a, b] = [t.world, again].map((world) => { t.world = world; t.until(id); return t.world })
    expect(b!.places).toEqual(a!.places)
    expect(t.at('mira').x).toBeCloseTo(19.5)
  })
  it('a fight can take place above and below, and leaves everybody on their floor', () => {
    const t = play({ ...bridge, creatures: [{ ...mira, at: [10.5, 6.5], height: 10 }, { key: 'gob', monster: 'creature.goblin', as: 'neutral', at: [10.5, 6.5] }] })
    const begun = beginFight(t.world, [t.id('gob')], t.deps)
    if (!begun.ok) throw new Error(begun.reason)
    const { positions } = begun.state.encounter!
    const [up, down] = [positions[t.id('mira')]!, positions[t.id('gob')]!]
    expect([up.x, up.y]).toEqual([down.x, down.y])
    expect(up.layer).not.toBe(down.layer)
    const after = endFight(t.world, begun.state, t.deps)
    expect(after.places[t.id('mira')]!.height).toBe(10)
    expect(after.places[t.id('gob')]!.height).toBe(0)
  })
})

const flights = Array.from({ length: 5 }, (_, turn) => ([[[2, 1], [6, 1]], [[7, 2], [7, 6]], [[6, 7], [2, 7]], [[1, 6], [1, 2]]] as const).map(([from, to], i) => ({ from, to, bottom: turn * 20 + i * 5, top: turn * 20 + i * 5 + 5 }))).flat()
const landings = flights.map(({ top }, i) => ({ at: ([[7, 1], [7, 7], [1, 7], [1, 1]] as const)[i % 4]!, size: [2, 2], height: top }))

describe('a spiral staircase', () => {
  it('five floors up to the top, found without any mark in the scene', () => {
    const t = play({ size: [8, 8], stairs: flights, floors: landings, creatures: [{ ...mira, at: [4, 4] }] })
    const id = t.id('mira')
    expect(t.order({ do: 'go', who: id, to: t.to(1, 1, 100) })).toBeNull()
    const { places } = t.until(id)
    expect(t.at('mira').height).toBeCloseTo(100)
    // Step by step: a step is never higher than 1.5 feet.
    const heights = places.map((p) => t.deps.ground.heightAt(p))
    expect(Math.max(...heights.slice(1).map((h, i) => Math.abs(h - heights[i]!)))).toBeLessThanOrEqual(1.5)
  })
})

describe('coming close to somebody', () => {
  it('to talk, a counter is close enough; to reach something, one goes around it', () => {
    const inn = { size: [16, 10], walls: [{ asset: 'low', from: [3, 4], to: [13, 4] }], creatures: [{ ...mira, at: [8, 8] }] }
    for (const [near, y] of [['talk', [4.5, 6]], [true, [1, 3.6]]] as const) {
      const t = play(inn)
      const id = t.id('mira')
      expect(t.order({ do: 'go', who: id, to: t.to(8, 2.5), near })).toBeNull()
      t.until(id)
      expect(t.at('mira').y).toBeGreaterThan(y[0])
      expect(t.at('mira').y).toBeLessThan(y[1])
      expect(Math.hypot(t.at('mira').x - 8, t.at('mira').y - 2.5)).toBeLessThan(2.8)
    }
  })
})

describe('a trapdoor', () => {
  const cellar = { size: [12, 12], floors: [{ at: [6, 6], size: [12, 12], height: 10 }], objects: [{ kind: 'trapdoor', key: 'hatch', at: [6, 6], size: [2, 2], height: 10 }], links: [{ kind: 'ladder', from: [6, 6, 0], to: [6, 4.5, 10], through: 'hatch' }] }
  it('passes for the floor when the scene says so: nobody opens it by hand', () => {
    const t = play({ ...cellar, objects: [{ ...cellar.objects[0]!, unnoticed: true }], creatures: [{ ...mira, at: [6, 7.5], height: 10 }] })
    expect(usesOf(t.world, t.deps.scene, 'hatch')).toEqual([])
    expect(t.order({ do: 'use', who: t.id('mira'), object: 'hatch', how: 'open' })).not.toBeNull()
    const open = { ...t.world, objects: { ...t.world.objects, hatch: 'open' as const } }
    expect(usesOf(open, t.deps.scene, 'hatch')).toEqual(['jump', 'close'])
  })
  it('closed, it carries whoever walks over it, and nobody gets down', () => {
    const t = play({ ...cellar, creatures: [{ ...mira, at: [6, 9.5], height: 10 }] })
    const id = t.id('mira')
    expect(t.order({ do: 'go', who: id, to: t.to(2, 2) })).toBe('there is no way')
    t.order({ do: 'go', who: id, to: t.to(6, 2, 10) })
    expect(Math.min(...t.until(id).places.map((p) => t.deps.ground.heightAt(p)))).toBe(10)
  })
  it('friends step aside before it opens', () => {
    const t = play({ ...cellar, creatures: [{ ...mira, at: [6, 8], height: 10 }, { key: 'pell', hero: hero('rogue', 3), at: [6, 6], height: 10 }] })
    expect(t.order({ do: 'use', who: t.id('mira'), object: 'hatch', how: 'open' })).toBeNull()
    expect(t.at('pell').height).toBe(10)
    expect(Math.max(Math.abs(t.at('pell').x - 6), Math.abs(t.at('pell').y - 6))).toBeGreaterThan(1)
    expect(t.world.game.creatures[t.id('pell')]!.damage).toBe(0)
  })
  it('open: down by jumping, which hurts, and up only by the ladder', () => {
    const t = play({ ...cellar, creatures: [{ ...mira, at: [6, 8], height: 10 }] })
    const id = t.id('mira')
    expect(usesOf(t.world, t.deps.scene, 'hatch')).toEqual(['open'])
    expect(t.order({ do: 'use', who: id, object: 'hatch', how: 'open' })).toBeNull()
    expect(t.world.objects['hatch']).toBe('open')
    // Dice that say 1 for the skill and 4 for the fall: 10 feet, 1d6.
    t.world = { ...t.world, game: { ...t.world.game, dice: { kind: 'scripted', s: [1, 2, 3, 4], next: [1, 4] } } }
    expect(t.order({ do: 'use', who: id, object: 'hatch', how: 'jump' })).toBeNull()
    expect(t.at('mira').height).toBe(0)
    expect(t.world.game.creatures[id]!.damage).toBe(4)
    expect(t.events).toContainEqual({ type: 'fell', who: id, feet: 10 })
    expect(look(t.world.game, content, (w) => w.has(id, 'feature.prone'))).toBe(false)
    t.events.length = 0
    expect(t.order({ do: 'go', who: id, to: t.to(2, 2, 10) })).toBeNull()
    t.until(id)
    expect(t.events).toContainEqual({ type: 'climbs', who: id })
    expect(t.at('mira').height).toBe(10)
    // Closed again, the ladder leads nowhere.
    t.order({ do: 'go', who: id, to: t.to(6, 8, 10) })
    t.until(id)
    expect(t.order({ do: 'use', who: id, object: 'hatch', how: 'close' })).toBeNull()
    expect(t.order({ do: 'go', who: id, to: t.to(2, 2) })).toBe('there is no way')
  })
  it('opened by the story, it drops a friend who stands on it', () => {
    const t = play({ ...cellar, creatures: [{ ...mira, at: [6, 6], height: 10 }] })
    const open = { ...t.world, objects: { ...t.world.objects, hatch: 'open' as const } }
    const fallen = act(open, { do: 'pass', beats: 1 }, t.deps)
    if (!fallen.ok) throw new Error(fallen.because)
    expect(fallen.world.places[t.id('mira')]!.height).toBe(0)
    expect(fallen.events).toContainEqual({ type: 'fell', who: t.id('mira'), feet: 10 })
  })
  it('opened with nothing to land on, whoever stands on it steps aside and can go on', () => {
    // No floor below: what lies under it is another scene.
    const t = play({ size: [12, 12], objects: [{ kind: 'trapdoor', key: 'hatch', at: [6, 6], size: [2, 2] }], creatures: [{ ...mira, at: [6, 6] }, { key: 'pell', hero: hero('rogue', 3), at: [5.5, 5.5] }] })
    const open = { ...t.world, objects: { ...t.world.objects, hatch: 'open' as const } }
    const after = act(open, { do: 'pass', beats: 1 }, t.deps)
    if (!after.ok) throw new Error(after.because)
    t.world = after.world
    for (const who of ['mira', 'pell']) expect(Math.max(Math.abs(t.at(who).x - 6), Math.abs(t.at(who).y - 6))).toBeGreaterThan(1)
    expect(Math.hypot(t.at('mira').x - t.at('pell').x, t.at('mira').y - t.at('pell').y)).toBeGreaterThan(0.5)
    expect(t.world.game.creatures[t.id('mira')]!.damage).toBe(0)
    expect(t.order({ do: 'go', who: t.id('mira'), to: t.to(2, 2) })).toBeNull()
    t.until(t.id('mira'))
    expect(Math.hypot(t.at('mira').x - 2, t.at('mira').y - 2)).toBeLessThan(0.1)
  })
  it('opened by a lever, it drops whoever stands on it', () => {
    const t = play({ ...cellar, objects: [...cellar.objects, { kind: 'lever', key: 'lever', at: [1, 1], height: 10, does: [{ set: 'hatch', to: 'open' }] }], creatures: [{ ...mira, at: [2, 1.5], height: 10 }, { key: 'gob', monster: 'creature.goblin', as: 'neutral', at: [6, 6], height: 10 }] })
    expect(t.order({ do: 'use', who: t.id('mira'), object: 'lever', how: 'pull' })).toBeNull()
    expect(t.at('gob').height).toBe(0)
    expect(t.at('mira').height).toBe(10)
    expect(t.world.game.creatures[t.id('gob')]!.damage).toBeGreaterThan(0)
  })
})

describe('a door in a wall at 45 degrees', () => {
  const house = (state = 'closed') => ({
    size: [12, 12], walls: [{ asset: 'wall.stone', from: [0, 12], to: [5.3, 6.7], thickness: 0.4 }, { asset: 'wall.stone', from: [6.7, 5.3], to: [12, 0], thickness: 0.4 }],
    objects: [{ kind: 'door', key: 'door', from: [5.3, 6.7], to: [6.7, 5.3], thickness: 0.3, state, dc: 20 }], creatures: [{ ...mira, at: [3, 3] }, { key: 'gob', monster: 'creature.goblin', as: 'neutral', at: [9, 9] }],
  })
  it('opens by itself for whoever walks through', () => {
    const t = play(house())
    expect(t.order({ do: 'go', who: t.id('mira'), to: t.to(8, 9) })).toBeNull()
    t.until(t.id('mira'))
    expect(t.world.objects['door']).toBe('open')
    expect(t.events).toContainEqual({ type: 'object', object: 'door', state: 'open', by: t.id('mira') })
    expect(Math.hypot(t.at('mira').x - 8, t.at('mira').y - 9)).toBeLessThan(0.1)
  })
  it('is a way for a fight too, once it is open, and closes the line while it is not', () => {
    const t = play(house())
    const fight = (door: 'open' | 'closed') => {
      const begun = beginFight({ ...t.world, objects: { door } }, [t.id('gob')], t.deps)
      if (!begun.ok) throw new Error(begun.reason)
      return begun.state
    }
    const beyond = (state: ReturnType<typeof fight>) => [...reachableFor(state, content, t.id('mira'), 200)].some((at) => at.x + at.y > 13)
    expect(beyond(fight('open'))).toBe(true)
    expect(beyond(fight('closed'))).toBe(false)
    expect(hasLine(fight('open'), { x: 4, y: 4 }, { x: 7, y: 7 })).toBe(true)
    expect(hasLine(fight('closed'), { x: 4, y: 4 }, { x: 7, y: 7 })).toBe(false)
  })
  it('locked: nobody passes until the lock is picked or the key is found', () => {
    const t = play(house('locked'))
    const id = t.id('mira')
    expect(t.order({ do: 'go', who: id, to: t.to(8, 9) })).toBe('there is no way')
    t.order({ do: 'go', who: id, to: t.to(6, 6), near: true })
    t.until(id)
    expect(inReach(t.world, id, t.deps.scene.objects[0]!)).toBe(true)
    // A fighter without a rank in it cannot even try.
    expect(t.order({ do: 'use', who: id, object: 'door', how: 'pick' })).toBe('it takes training to pick a lock')
    expect(t.order({ do: 'use', who: id, object: 'door', how: 'open' })).toBe('it is locked')
  })
  it('does not close on somebody who stands in it', () => {
    const t = play(house('open'))
    const id = t.id('mira')
    t.world = { ...t.world, places: { ...t.world.places, [t.id('gob')]: { ...t.to(6, 6), height: 0, facing: 0 } } }
    t.order({ do: 'go', who: id, to: t.to(5, 5) })
    t.until(id)
    expect(t.order({ do: 'use', who: id, object: 'door', how: 'close' })).toBe('somebody stands in it')
  })
})

describe('the party', () => {
  const four = ['a', 'b', 'c', 'd'].map((key, i) => ({ key, hero: hero('fighter', 1), at: [1.5 + (i % 2), 1.5 + Math.floor(i / 2)] }))
  it('comes after its leader, everybody in a place of their own', () => {
    const t = play({ size: [20, 20], creatures: four })
    t.order({ do: 'go', who: t.id('a'), to: t.to(15, 15) })
    t.until(t.id('a'))
    t.order({ do: 'pass', beats: 60 })
    const all = ['a', 'b', 'c', 'd'].map((key) => t.at(key))
    for (const p of all.slice(1)) expect(Math.hypot(p.x - all[0]!.x, p.y - all[0]!.y)).toBeLessThan(4)
    for (const [i, p] of all.entries()) for (const q of all.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(0.7)
  })
  it('in single file through a corridor, and up the stairs behind the leader', () => {
    const t = play({ ...bridge, creatures: four })
    t.order({ do: 'go', who: t.id('b'), to: t.to(14, 6, 10) })
    t.until(t.id('b'))
    t.order({ do: 'pass', beats: 90 })
    expect(['a', 'b', 'c', 'd'].map((key) => t.at(key).height)).toEqual([10, 10, 10, 10])
  })
  it('whoever is told to stay stays', () => {
    const t = play({ size: [20, 20], creatures: four })
    t.order({ do: 'stay', who: t.id('c'), on: true })
    const before = t.at('c')
    t.order({ do: 'go', who: t.id('a'), to: t.to(15, 15) })
    t.until(t.id('a'))
    expect(t.at('c')).toEqual(before)
    t.order({ do: 'stay', who: t.id('c'), on: false })
    t.order({ do: 'pass', beats: 180 })
    expect(Math.hypot(t.at('c').x - 15, t.at('c').y - 15)).toBeLessThan(4)
  })
  it('walks by hand just as well: over the bridge with the stick', () => {
    const t = play({ ...bridge, creatures: four })
    t.order({ do: 'go', who: t.id('a'), to: t.to(0.6, 6) })
    t.until(t.id('a'))
    t.order({ do: 'steer', who: t.id('a'), direction: [1, 0], beats: 50 })
    expect(t.at('a').height).toBe(10)
    // 50 beats are 10 squares.
    expect(t.at('a').x).toBeCloseTo(10.6, 1)
  })
  it('time goes on: a round is 60 beats', () => {
    const t = play({ size: [8, 8], creatures: four })
    const { clock } = t.world.game
    t.order({ do: 'pass', beats: 125 })
    expect([t.world.game.clock - clock, t.world.beat]).toEqual([2, 5])
  })
})

describe('walking faster', () => {
  const field = { size: [40, 12], creatures: [{ ...mira, at: [2, 6] }, { key: 'pell', hero: hero('rogue', 3), at: [1, 6] }] }
  const steered = (haste?: number, before?: (t: ReturnType<typeof play>) => void) => {
    const t = play(field)
    before?.(t)
    const from = t.at('mira').x
    for (let i = 0; i < 60; i++) t.order({ do: 'steer', who: t.id('mira'), direction: [1, 0], beats: 1, ...(haste === undefined ? {} : { haste }) })
    return { far: t.at('mira').x - from, t }
  }
  // Double pace is 60 feet per round: 12 squares in 60 beats.
  it('the party covers more ground in the same time, by hand and by click', () => {
    expect(steered().far).toBeCloseTo(12, 1)
    expect(steered(2).far).toBeCloseTo(24, 1)
    const t = play(field)
    t.order({ do: 'go', who: t.id('mira'), to: t.to(38, 6) })
    const from = t.at('mira').x
    for (let i = 0; i < 60; i++) t.order({ do: 'pass', beats: 1, haste: 2 })
    expect(t.at('mira').x - from).toBeCloseTo(24, 0)
  })
  it('the clock does not go faster, and the others keep up', () => {
    const { t } = steered(3)
    expect(t.world.game.clock).toBe(1)
    expect(Math.hypot(t.at('mira').x - t.at('pell').x, t.at('mira').y - t.at('pell').y)).toBeLessThan(3)
  })
  it('on tiptoe nobody hurries: 15 feet for every 30', () => {
    expect(steered(3, (t) => t.order({ do: 'sneak', on: true })).far).toBeCloseTo(6, 1)
  })
  it('never slower than usual, and never more than three times as fast', () => {
    expect(steered(0.1).far).toBeCloseTo(12, 1)
    expect(steered(50).far).toBeCloseTo(36, 0)
  })
  it('a door on the way opens in time', () => {
    const t = play({ size: [40, 6], walls: [{ asset: 'wall', from: [20, 0], to: [20, 2] }, { asset: 'wall', from: [20, 4], to: [20, 6] }], objects: [{ key: 'gate', kind: 'door', asset: 'door', from: [20, 2], to: [20, 4], state: 'closed' }], creatures: [{ ...mira, at: [2, 2.5] }] })
    expect(t.order({ do: 'go', who: t.id('mira'), to: t.to(36, 3) })).toBeNull()
    for (let i = 0; i < 120 && t.world.walks[t.id('mira')]; i++) t.order({ do: 'pass', beats: 1, haste: 3 })
    expect(t.world.objects['gate']).toBe('open')
    expect(t.at('mira').x).toBeCloseTo(36, 0)
  })
})
