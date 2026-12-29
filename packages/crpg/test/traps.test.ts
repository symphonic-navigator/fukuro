// The party and its traps: it stops when somebody notices one, goes around it from then on, and walks into it only when told.
import { describe, expect, it } from 'vitest'
import { change, experienceOf, look, scriptedDice } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import type { Location } from '@fukuro/world'
import { act, Atlas, begin, bestDisarmer, groundOf, inspectScene, joined, lifted, playerMap, prepare, SceneSchema, sceneWorld, storyHost, trapSpot, usesOf, type Footprint, type Order, type RunEvent, type RunSettings, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const footprint = (asset: string): Footprint => ({ blocks: asset.startsWith('wall') ? 'sight' : 'none', x: 0.5, y: 0.5 })
const heroes = [{ key: 'mira', hero: hero('fighter', 3), at: [3, 5] }, { key: 'pip', hero: hero('rogue', 3), at: [2, 4] }, { key: 'ada', hero: hero('cleric', 3), at: [2, 6] }]
function play(raw: object, settings: Partial<RunSettings> = {}) {
  const scene = SceneSchema.parse({ name: 'test', size: [30, 11], creatures: heroes, ...raw })
  const ground = groundOf(scene, footprint)
  const deps = { scene, ground, content, settings }
  const { ids, state } = prepare(scene, content, { seed: 4 })
  let world: StoryWorld = sceneWorld(deps, { ids, state })
  const events: RunEvent[] = []
  const t = {
    deps, events, id: (key: string) => ids[key]!, get world() { return world }, set world(next) { world = next },
    order(order: Order): string | null { const done = act(world, order, deps); if (!done.ok) return done.because; world = done.world; events.push(...done.events); return null },
    pass: (beats: number) => { for (let i = 0; i < beats; i++) expect(t.order({ do: 'pass', beats: 1 })).toBeNull() },
    at: (key: string) => world.places[ids[key]!]!,
    to: (x: number, y: number): Location => ground.locate(x, y, 0)!,
    go: (key: string, x: number, y: number, more: object = {}) => t.order({ do: 'go', who: ids[key]!, to: ground.locate(x, y, 0)!, ...more } as Order),
    dice: (...next: number[]) => { world = { ...world, game: { ...world.game, dice: scriptedDice(next, 3) } } },
    find: (key = 'trap') => { world = { ...world, game: change(world.game, content, (w) => { w.state.secrets[key]!.found = ids['pip']! }).state } },
    is: (key = 'trap') => world.game.zones[key]?.trap?.is,
    rules: (type: string) => events.flatMap((e) => (e.type === 'rules' && e.event.type === type ? [e.event] : [])),
    hurt: () => events.flatMap((e) => (e.type === 'rules' && e.event.type === 'damage' ? [e.event.target] : [])),
    stopped: () => events.flatMap((e) => (e.type === 'stopped' ? [e] : [])),
  }
  return t
}
const pit = (more: object = {}) => ({ traps: [{ key: 'trap', trap: 'trap.pit', at: [15, 5], size: [2, 2], ...more }] })
/** Nobody finds this one by themselves. */
const deep = { notice: 90 }
/** From wall to wall. */
const wide = { at: [15.5, 5.5], size: [1, 11] }

describe('a trap in a scene', () => {
  it('lies there with its secret, by the numbers of the scene', () => {
    const t = play(pit({ notice: 23, disarm: 24 }))
    expect(t.world.game.zones['trap']).toMatchObject({ name: 'Pit Trap', squares: ['14,4', '15,4', '14,5', '15,5'], trap: { is: 'armed', disarm: 24 } })
    expect(t.world.game.secrets['trap']).toMatchObject({ dc: 23, side: 'heroes', found: null })
  })
  it('can be there for all to see', () => {
    const t = play(pit({ known: true }))
    expect(t.world.game.secrets['trap']).toBeUndefined()
    t.go('mira', 25, 5); t.pass(200)
    expect([t.at('mira').x > 24, t.is()]).toEqual([true, 'armed'])
  })
  it('is there in a scene that begins with a fight', () => {
    const scene = SceneSchema.parse({ name: 'test', size: [30, 11], begins: 'fight', creatures: [...heroes, { key: 'orc', monster: 'creature.orc', at: [25, 5] }], ...pit() })
    const begun = begin(scene, prepare(scene, content, { seed: 1 }), content, footprint)
    if (!begun.ok) throw new Error(begun.reason)
    expect(begun.state.zones['trap']!.trap!.is).toBe('armed')
  })
  it('moves with its region, and its faults are said', () => {
    const region = SceneSchema.parse({ name: 'part', size: [10, 10], traps: [{ key: 'trap', trap: 'trap.pit', at: [3, 3], size: [2, 2], squares: ['7,7'], area: { squares: ['8,7'] } }] })
    const whole = joined(SceneSchema.parse({ name: 'test', size: [30, 11], creatures: heroes, regions: [{ scene: 'part', at: [10, 1] }] }), () => region)
    expect(whole.traps[0]).toMatchObject({ at: [13, 4], squares: ['17,8'], area: { squares: ['18,8'] } })
    expect(lifted(whole).traps).toHaveLength(1)
    const scene = SceneSchema.parse({ name: 'test', size: [30, 11], creatures: heroes, traps: [{ key: 'a', trap: 'trap.pti', at: [4, 4], size: [1, 1] }, { key: 'b', trap: 'trap.pit' }, { key: 'c', trap: 'trap.arrow', guards: 'chest' }] })
    expect(inspectScene(new Atlas(scene, groundOf(scene, footprint), content, footprint)).filter((f) => f.where.startsWith('traps')).map((f) => f.code)).toEqual(['unknown-trap', 'no-squares', 'unknown-object'])
  })
  it('is set by levers, items and fights, to what a trap can be', () => {
    const faults = (to: string, trap = 'trap') => {
      const deed = { set: trap, to }
      const scene = SceneSchema.parse({ name: 'test', size: [30, 11], creatures: heroes, ...pit(), objects: [{ key: 'lever', kind: 'lever', at: [5.5, 2.5], does: [deed] }, { key: 'box', kind: 'chest', at: [7.5, 2.5], 'with-item': { item: 'item.dagger', does: [deed] } }], fights: [{ key: 'f', events: [{ when: { round: 1 }, do: [deed] }] }] })
      return inspectScene(new Atlas(scene, groundOf(scene, footprint), content, footprint)).filter((f) => f.severity === 'fault').map((f) => f.code)
    }
    expect(faults('disarmed')).toEqual([])
    expect(faults('open')).toEqual(['no-such-state', 'no-such-state', 'no-such-state'])
  })
})

describe('walking', () => {
  it('nobody knows: they walk the short way, one falls in, and all of them stand still', () => {
    const t = play(pit(deep))
    t.dice(1, 3, 3)
    t.go('mira', 25, 5)
    t.pass(120)
    expect([t.is(), t.rules('trap').length]).toEqual(['sprung', 1])
    expect(t.hurt()).toContain(t.id('mira'))
    expect(t.at('mira').x).toBeLessThan(16.5)
    expect(t.world.walks[t.id('mira')]).toBeUndefined()
  })
  it('gives nothing away: the way is that of an empty room', () => {
    const [one, two] = [play(pit(deep)), play({})]
    for (const t of [one, two]) t.go('mira', 25, 5)
    expect(one.world.walks[one.id('mira')]).toEqual(two.world.walks[two.id('mira')])
    expect(one.stopped()).toEqual([])
  })
  it('somebody notices it: the whole party stops, and the next way leads around it', () => {
    const t = play(pit({ notice: -20 }))
    t.go('mira', 25, 5)
    t.pass(60)
    const stood = t.at('mira').x
    expect(stood).toBeLessThan(13)
    expect(t.stopped()).toMatchObject([{ found: 'trap', perils: [{ zone: 'trap', name: 'Pit Trap' }] }])
    t.pass(30)
    expect(t.at('mira').x).toBeCloseTo(stood, 1)
    t.go('mira', 25, 5); t.pass(200)
    expect([t.at('mira').x > 24, t.is(), t.hurt()]).toEqual([true, 'armed', []])
    expect(t.at('pip').x).toBeGreaterThan(20)
  })
  it('looks before each new square, however late somebody comes into range', () => {
    // From only 5 feet away: at any other time they would be in it before they look again.
    for (let dice = 1; dice < 6; dice++) {
      const t = play({ ...pit({ notice: -20 }) }, {})
      t.world = { ...t.world, beat: dice, game: change(t.world.game, content, (w) => { w.state.secrets['trap']!.range = 5 }).state }
      t.go('mira', 25, 5); t.pass(150)
      expect([t.is(), t.stopped().length]).toEqual(['armed', 1])
    }
  })
  it('without a way around they stand in front of it, and go through when told', () => {
    const t = play(pit({ ...wide }))
    t.find()
    t.go('mira', 25, 5); t.pass(200)
    expect([t.at('mira').x < 15, t.is(), t.hurt()]).toEqual([true, 'armed', []])
    expect(t.stopped().at(-1)!.perils[0]!.zone).toBe('trap')
    t.go('mira', 25, 5, { through: true }); t.pass(60)
    expect(t.is()).toBe('sprung')
    t.go('mira', 25, 5); t.pass(200)
    expect(t.at('mira').x).toBeGreaterThan(24)
  })
  it('those who live here never set one off', () => {
    const t = play({ ...pit(deep), creatures: [...heroes, { key: 'maid', monster: 'creature.dog', side: 'bystanders', at: [12, 5] }] })
    t.go('maid', 18, 5); t.pass(120)
    expect([t.at('maid').x > 17, t.is()]).toEqual([true, 'armed'])
  })
})

describe('disarming', () => {
  it('whoever is best at it goes there and does it, and the way is free', () => {
    const t = play(pit({ ...wide }))
    t.find()
    const best = bestDisarmer(t.world, t.deps, 'trap')!
    expect(best.who).toBe(t.id('pip'))
    expect(best.chance).toBeGreaterThan(0)
    expect(t.order({ do: 'disarm', who: best.who, trap: 'trap' })).toBe('too far away')
    const spot = trapSpot(t.world, t.deps, best.who, 'trap')!
    t.order({ do: 'go', who: best.who, to: spot }); t.pass(120)
    t.dice(20)
    const has = (key: string) => look(t.world.game, content, (w) => experienceOf(w, t.id(key)))
    const start = Object.fromEntries(['mira', 'pip', 'ada'].map((key) => [key, has(key)]))
    expect(t.order({ do: 'disarm', who: best.who, trap: 'trap' })).toBeNull()
    expect(t.is()).toBe('disarmed')
    // A trap of challenge 1 is worth 400, for three heroes.
    expect(['mira', 'pip', 'ada'].map((key) => has(key) - start[key]!)).toEqual([133, 133, 133])
    expect(t.world.awarded).toContain('trap:trap')
    t.go('mira', 25, 5); t.pass(200)
    expect([t.at('mira').x > 24, t.hurt()]).toEqual([true, []])
  })
  it('nobody can: that is said', () => {
    const t = play({ ...pit(), creatures: [heroes[0]] })
    t.world = { ...t.world, game: change(t.world.game, content, (w) => { w.state.secrets['trap']!.found = t.id('mira') }).state }
    expect(bestDisarmer(t.world, t.deps, 'trap')).toBeNull()
  })
})

describe('chests, doors and levers', () => {
  const chest = { objects: [{ key: 'box', kind: 'chest', at: [8.5, 5.5], state: 'closed', items: [] }], traps: [{ key: 'trap', trap: 'trap.arrow', guards: 'box', ...deep }] }
  const beside = (t: ReturnType<typeof play>, who = 'mira') => { t.go(who, 7.4, 5.5); t.pass(80) }
  it('a chest nobody was wary of', () => {
    const t = play(chest)
    beside(t)
    t.dice(19, 5)
    expect(t.order({ do: 'use', who: t.id('mira'), object: 'box', how: 'open' })).toBeNull()
    expect([t.is(), t.world.objects['box'], t.hurt()]).toEqual(['sprung', 'open', [t.id('mira')]])
  })
  it('once it is known nobody opens it before they are told again', () => {
    const t = play(chest)
    beside(t)
    t.find()
    expect(t.order({ do: 'use', who: t.id('mira'), object: 'box', how: 'open' })).toBeNull()
    expect([t.is(), t.world.objects['box']]).toEqual(['armed', 'closed'])
    expect(t.stopped()).toMatchObject([{ perils: [{ zone: 'trap' }] }])
    t.order({ do: 'use', who: t.id('mira'), object: 'box', how: 'open', through: true })
    expect([t.is(), t.world.objects['box']]).toEqual(['sprung', 'open'])
    expect(usesOf(t.world, t.deps.scene, 'box')).toContain('look')
  })
  const door = { walls: [{ asset: 'wall.stone', from: [15, 0], to: [15, 4.5] }, { asset: 'wall.stone', from: [15, 6.5], to: [15, 11] }], objects: [{ key: 'gate', kind: 'door', from: [15, 4.5], to: [15, 6.5], state: 'closed' }] }
  it('a door in the way: whoever opens it sets it off, and once it is known they stop before it', () => {
    const t = play({ ...door, traps: [{ key: 'trap', trap: 'trap.arrow', guards: 'gate', ...deep }] })
    t.dice(2)
    t.go('mira', 25, 5.5); t.pass(150)
    expect([t.is(), t.world.objects['gate']]).toEqual(['sprung', 'open'])
    const u = play({ ...door, traps: [{ key: 'trap', trap: 'trap.arrow', guards: 'gate', ...deep }] })
    u.find()
    u.go('mira', 25, 5.5); u.pass(200)
    expect([u.is(), u.world.objects['gate'], u.at('mira').x < 15]).toEqual(['armed', 'closed', true])
    expect(u.stopped().at(-1)!.perils[0]!.zone).toBe('trap')
  })
  it('a lever disarms it, and the story hears of it', () => {
    const t = play({ ...pit(), objects: [{ key: 'lever', kind: 'lever', at: [4.5, 5.5], state: 'up', does: [{ set: 'trap', to: 'disarmed' }] }] })
    t.order({ do: 'use', who: t.id('mira'), object: 'lever', how: 'pull' })
    expect(t.is()).toBe('disarmed')
    expect(t.events.filter((e) => e.type === 'object')).toMatchObject([{ object: 'lever', state: 'down' }, { object: 'trap', state: 'disarmed' }])
    expect(Object.keys(t.world.objects)).toEqual(['lever'])
    t.order({ do: 'use', who: t.id('mira'), object: 'lever', how: 'pull' })
    expect(t.is()).toBe('armed')
  })
  it('the story shows, disarms and arms them too', () => {
    const t = play(pit(deep))
    const host = storyHost(content)
    const run = (effect: object) => { t.world = host.apply(t.world, effect as never, null) }
    run({ do: 'show-secret', with: { secret: 'trap' } })
    expect(t.world.game.secrets['trap']!.found).not.toBeNull()
    run({ do: 'set-object', with: { object: 'trap', to: 'disarmed' } })
    expect([t.is(), t.world.objects['trap']]).toEqual(['disarmed', undefined])
  })
})

describe('the map', () => {
  it('shows only what they have found', () => {
    const t = play(pit(deep))
    t.go('mira', 11, 5); t.pass(60)
    const shown = () => playerMap(t.world, t.deps).floors[0]!.spots.filter((s) => s.kind === 'secret').map((s) => s.name)
    expect(shown()).toEqual([])
    t.find()
    expect(shown()).toEqual(['Pit Trap'])
  })
})
