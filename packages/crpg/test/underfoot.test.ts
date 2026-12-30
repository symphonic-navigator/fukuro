// Ground while nobody fights: it burns on, and heroes keep off it. Fire: 1d6. Oil burns two rounds. A round has six seconds, sixty beats.
import { describe, expect, it } from 'vitest'
import { change, scriptedDice } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import type { Location } from '@fukuro/world'
import { act, Atlas, begin, beginFight, endFight, FORMATIONS, groundOf, inspectScene, prepare, SceneSchema, sceneWorld, squaresWith, standsInHarm, type Footprint, type Order, type RunEvent, type RunSettings, type StoryWorld } from '../src/index.ts'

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
    /** Lets time go by. Gives everybody who stood in something bad, by key. */
    pass(beats: number): string[] {
      const burnt = new Set<string>()
      for (let i = 0; i < beats; i++) {
        expect(t.order({ do: 'pass', beats: 1 })).toBeNull()
        for (const [key, id] of Object.entries(ids)) if (standsInHarm(world, deps, id)) burnt.add(key)
      }
      return [...burnt]
    },
    at: (key: string) => world.places[ids[key]!]!,
    to: (x: number, y: number): Location => ground.locate(x, y, 0)!,
    go: (key: string, x: number, y: number, more: object = {}) => t.order({ do: 'go', who: ids[key]!, to: ground.locate(x, y, 0)!, ...more } as Order),
    lay: (what: string, squares: string[]) => { world = { ...world, game: change(world.game, content, (w) => { w.state.encounter = { ...EMPTY, map: squaresWith(ground, world.objects).map } as never; w.ground.lay(`ground.${what}`, squares); w.state.encounter = null }).state } },
    touch: (type: string, squares: string[]) => { world = { ...world, game: change(world.game, content, (w) => { w.state.encounter = { ...EMPTY, map: squaresWith(ground, world.objects).map } as never; w.ground.touch({ type, squares }); w.state.encounter = null }).state } },
    lying: () => Object.values(world.game.instances).filter((i) => i.bearer.kind === 'zone').map((i) => i.feature.slice(7)).sort(),
    hurt: () => events.flatMap((e) => (e.type === 'rules' && e.event.type === 'damage' ? [e.event.target] : [])),
    stopped: () => events.flatMap((e) => (e.type === 'stopped' ? [e] : [])),
  }
  return t
}
const EMPTY = { positions: {}, order: [], current: 0, round: 1, surprise: false, unaware: [], acted: [], turns: {}, opportunities: {}, ready: {}, delaying: [], waiting: [], casting: {}, finished: [], fixtures: {}, coming: [], winner: null, outcome: null, enmity: [], truces: [], gone: [], recognised: [], place: null, first: null, partyCanDie: true }
const pool = (ground: string, more: object = {}) => ({ ground: [{ ground, at: [15, 5], size: [4, 4], ...more }] })
const across = (ground: string) => pool(ground, { size: [3, 12], at: [15.5, 5.5] })
/** Ground that does not burn out while somebody walks. */
const lasting = (t: ReturnType<typeof play>) => { t.world = { ...t.world, game: change(t.world.game, content, (w) => { for (const it of Object.values(w.state.instances)) if (it.bearer.kind === 'zone') it.ends = [] }).state } }

describe('a scene with ground in it', () => {
  it('lets a fire burn for good that is fed from somewhere', () => {
    const t = play({ ground: [{ ground: 'ground.fire', at: [20, 5], size: [2, 2], stays: true }, { ground: 'ground.fire', at: [26, 5], size: [2, 2] }] })
    // Fire lasts three rounds.
    t.pass(300)
    expect(Object.values(t.world.game.zones).map((z) => z.squares.length)).toEqual([4])
  })
  it('lays down whole squares, by shape or by name', () => {
    const t = play({ ground: [{ ground: 'ground.water', at: [5, 5], size: [2, 2] }, { ground: 'ground.oil', squares: ['9,1', '9,2'] }] })
    expect(Object.values(t.world.game.zones).map((z) => [z.name, [...z.squares].sort()])).toEqual([['Water', ['4,4', '4,5', '5,4', '5,5']], ['Oil', ['9,1', '9,2']]])
    expect(t.world.game.encounter).toBeNull()
  })
  it('says what is wrong with it', () => {
    const scene = SceneSchema.parse({ name: 'test', size: [30, 11], creatures: heroes, ground: [{ ground: 'ground.nowhere' }] })
    const found = inspectScene(new Atlas(scene, groundOf(scene, footprint), content, footprint)).filter((f) => f.where.startsWith('ground'))
    expect(found.map((f) => f.code)).toEqual(['unknown-ground', 'no-squares'])
  })
})
describe('a scene that begins with a fight', () => {
  it('has its ground too', () => {
    const scene = SceneSchema.parse({ name: 'test', size: [30, 11], begins: 'fight', creatures: [...heroes, { key: 'orc', monster: 'creature.orc', at: [25, 5] }], ground: [{ ground: 'ground.fire', squares: ['15,5', '15,6'], stays: true }] })
    const begun = begin(scene, prepare(scene, content, { seed: 1 }), content, footprint)
    if (!begun.ok) throw new Error(begun.reason)
    expect(Object.values(begun.state.zones).map((z) => [z.name, z.squares])).toEqual([['Fire', ['15,5', '15,6']]])
  })
})
describe('time goes by', () => {
  it('oil burns for two rounds, and fire creeps on to what burns beside it', () => {
    const t = play({ ground: [{ ground: 'ground.oil', squares: ['20,5', '21,5'] }, { ground: 'ground.web', squares: ['22,5', '23,5'] }] })
    t.touch('fire', ['20,5'])
    expect(t.lying()).toEqual(['burning-oil', 'web'])
    t.pass(60)
    expect(t.lying()).toEqual(['burning-oil', 'burning-web', 'web'])
    t.pass(60)
    expect(t.lying()).toEqual(['burning-web'])
    t.pass(60)
    expect(t.lying()).toEqual([])
  })
  it('the party can walk through water, and nothing happens', () => {
    const t = play(across('ground.water'))
    t.go('mira', 25, 5); t.pass(200)
    expect([t.at('mira').x > 24, t.stopped(), t.hurt()]).toEqual([true, [], []])
  })
})
describe('heroes keep off what hurts', () => {
  for (const formation of Object.keys(FORMATIONS)) it(`they go around the fire, all of them, as a ${formation}`, () => {
    const t = play(pool('ground.fire'))
    lasting(t)
    t.order({ do: 'form', formation })
    let burnt: string[] = []
    for (const [x, y] of [[25, 5], [3, 5], [25, 4], [15, 9], [3, 3], [20, 6]] as const) { expect(t.go('mira', x, y)).toBeNull(); burnt = [...burnt, ...t.pass(170)] }
    expect([burnt, t.hurt(), t.stopped()]).toEqual([[], [], []])
    expect(Math.hypot(t.at('pip').x - t.at('mira').x, t.at('pip').y - t.at('mira').y)).toBeLessThan(6)
  })
  it('without a way around they stop in front of it, and say what it does to whom', () => {
    const t = play(across('ground.fire'))
    lasting(t)
    expect(t.go('mira', 25, 5)).toBeNull()
    expect(t.pass(200)).toEqual([])
    expect(t.at('mira').x).toBeGreaterThan(12)
    expect(t.at('mira').x).toBeLessThan(14)
    const [stop] = t.stopped()
    expect(stop!.perils).toMatchObject([{ name: 'Fire', harms: { [t.id('mira')]: { damage: 4, types: ['fire'] }, [t.id('pip')]: { damage: 4 } } }])
    expect(t.hurt()).toEqual([])
  })
  it('told again they go through, all of them, and it burns', () => {
    const t = play(across('ground.fire'))
    lasting(t)
    t.world.game.dice = scriptedDice(Array.from({ length: 40 }, () => 1), 1)
    t.go('mira', 25, 5, { through: true })
    t.pass(300)
    for (const key of ['mira', 'pip', 'ada']) { expect(t.hurt()).toContain(t.id(key)); expect(t.at(key).x).toBeGreaterThan(17) }
    // Three squares wide: walked through in less than a round.
    expect(t.hurt()).toHaveLength(3)
    expect(t.world.march.through).toBeUndefined()
    t.go('mira', 3, 5); t.pass(100)
    expect(t.hurt()).toHaveLength(3)
  })
  it('whoever is led by somebody who cannot burn is not led into the fire, but alone the leader goes', () => {
    const t = play(across('ground.fire'))
    lasting(t)
    t.world = { ...t.world, game: change(t.world.game, content, (w) => w.applyFeature(t.id('mira'), 'feature.demon-traits', { source: t.id('mira') })).state }
    t.go('mira', 25, 5); t.pass(200)
    expect(t.at('mira').x).toBeLessThan(14)
    expect(Object.keys(t.stopped()[0]!.perils[0]!.harms)).not.toContain(t.id('mira'))
    t.order({ do: 'stay', who: t.id('mira'), on: true })
    t.go('mira', 25, 5); t.pass(200)
    expect([t.at('mira').x > 24, t.at('pip').x < 14]).toEqual([true, true])
  })
  it('oil that catches fire ahead of them: around it if there is room, or they stop', () => {
    for (const [ground, arrives] of [[pool('ground.oil'), true], [across('ground.oil'), false]] as const) {
      const t = play(ground)
      t.go('mira', 25, 5, { through: true }); t.world.walks[t.id('mira')] = { ...t.world.walks[t.id('mira')]! }; delete t.world.walks[t.id('mira')]!.through; delete t.world.march.through
      t.pass(30)
      t.touch('fire', ['14,5']); lasting(t)
      expect(t.lying()).toEqual(['burning-oil'])
      t.pass(200)
      expect([t.hurt(), t.at('mira').x > 24, t.stopped().length > 0]).toEqual([[], arrives, !arrives])
    }
  })
  it('steered by hand they slide along it, and hear why they get no further', () => {
    const t = play(across('ground.fire'))
    lasting(t)
    for (let i = 0; i < 100; i++) t.order({ do: 'steer', who: t.id('mira'), direction: [1, 0], beats: 1 })
    expect([t.at('mira').x < 14, t.hurt()]).toEqual([true, []])
    expect(t.stopped()[0]!.perils[0]!.name).toBe('Fire')
    for (let i = 0; i < 60; i++) t.order({ do: 'steer', who: t.id('mira'), direction: [1, 0], beats: 1, through: true })
    expect([t.at('mira').x > 17, t.hurt().includes(t.id('mira'))]).toEqual([true, true])
  })
  it('whoever stands in it after a fight steps out', () => {
    const t = play({ creatures: [...heroes, { key: 'orc', monster: 'creature.orc', at: [6, 5] }] })
    const begun = beginFight(t.world, [t.id('orc')], t.deps)
    if (!begun.ok) throw new Error(begun.reason)
    const fought = change(begun.state, content, (w) => { w.ground.lay('ground.fire', ['2,4', '2,5', '2,6', '3,4', '3,5', '3,6']); w.creature(t.id('orc')).dead = true }).state
    t.world = endFight(begun.world, fought, t.deps)
    t.world.game.encounter = null
    expect(t.lying()).toEqual(['fire'])
    lasting(t)
    t.pass(50)
    expect(['mira', 'pip', 'ada'].filter((key) => standsInHarm(t.world, t.deps, t.id(key)))).toEqual([])
  })
  it('a hero can be sent into it, and stays there', () => {
    const t = play(pool('ground.oil'))
    t.go('mira', 15, 5)
    expect(t.stopped()).toHaveLength(1)
    t.go('mira', 15, 5, { through: true })
    t.pass(300)
    expect(standsInHarm(t.world, t.deps, t.id('mira'))).toBe(true)
  })
  it('a patrol waits in front of it', () => {
    const t = play({ ...across('ground.fire'), creatures: [...heroes, { key: 'guard', monster: 'creature.orc', side: 'bystanders', at: [24, 8] }], patrols: [{ key: 'round', who: ['guard'], route: 'there-and-back', points: [{ at: [24, 8] }, { at: [6, 8] }] }] })
    lasting(t)
    t.pass(400)
    expect([t.hurt(), t.at('guard').x > 17]).toEqual([[], true])
  })
  it('a game can have it the old way', () => {
    const t = play(across('ground.fire'), { careful: false })
    lasting(t)
    t.go('mira', 25, 5); t.pass(150)
    expect([t.at('mira').x > 24, t.stopped(), t.hurt().length > 0]).toEqual([true, [], true])
  })
})

describe('a pit on the road', () => {
  const pit = { ground: [{ ground: 'ground.pit', at: [15, 5], size: [2, 2] }] }
  it('nobody walks into it who can go around', () => {
    const t = play(pit)
    expect(t.go('mira', 25, 5)).toBeNull()
    t.pass(400)
    expect(t.at('mira').x).toBeGreaterThan(20)
    expect(t.hurt()).toEqual([])
  })
  it('whoever does falls once, and is out again beside it', () => {
    const t = play(pit, { careful: false })
    expect(t.go('mira', 15, 5)).toBeNull()
    t.pass(400)
    expect(t.hurt().filter((id) => id === t.id('mira'))).toHaveLength(1)
    const { x, y } = t.at('mira')
    expect(x > 14 && x < 16 && y > 4 && y < 6).toBe(false)
  })
})
