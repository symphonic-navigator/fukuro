// Who notices whom, who walks their rounds, and who comes to a fight. The distances come from the scene, the rest from the rulebook.
import { describe, expect, it } from 'vitest'
import { change, currentActor, execute, look, rest, type AnyCommand, type GameState, type HeroSpec } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { act, afterFight, BEATS_PER_ROUND, beginFight, endFight, eyeOf, fightRound, groundOf, isFoe, isHold, nearDanger, openStory, prepare, roundOf, SceneSchema, sceneWorld, settingsOf, squaresNow, stanceOf, statesShown, isHidden, unawareOf, usesOf, type Footprint, type Opening, type Order, type RunDeps, type RunEvent, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const footprint = (asset: string): Footprint => ({ blocks: asset === 'wall' ? 'sight' : asset === 'crate' ? 'movement' : 'none', x: 0.5, y: 0.5, ...(asset === 'lamp' ? { light: 20 } : {}) })
const wall = (from: [number, number], to: [number, number]) => ({ asset: 'wall', from, to })
const play = (raw: object, more: Partial<RunDeps> = {}, seed = 4) => {
  const scene = SceneSchema.parse({ name: 'test', size: [30, 20], ...raw })
  const deps: RunDeps = { scene, ground: groundOf(scene, footprint), content, ...more }
  const prepared = prepare(scene, content, { seed })
  let world: StoryWorld = sceneWorld(deps, prepared)
  let events: RunEvent[] = []
  const t = {
    deps, id: (key: string) => prepared.ids[key]!, get world() { return world }, set world(next) { world = next }, get events() { return events },
    at: (key: string) => world.places[prepared.ids[key]!]!,
    order(order: Order): string | null {
      const done = act(world, order, deps)
      if (!done.ok) return done.because
      ;[world, events] = [done.world, [...events, ...done.events]]
      return null
    },
    pass(beats: number) { for (let i = 0; i < beats; i++) t.order({ do: 'pass', beats: 1 }) },
    seen: () => events.filter((e) => e.type === 'noticed'),
    fight(against: string[], opening: Opening = {}) {
      const begun = beginFight(world, against.map((k) => prepared.ids[k]!), deps, opening)
      if (!begun.ok) throw new Error(begun.reason)
      world = begun.world
      let state = begun.state
      const f = {
        get state() { return state }, set state(s) { state = s },
        inside: () => Object.keys(state.encounter!.positions).map((id) => Object.keys(prepared.ids).find((k) => prepared.ids[k] === id)!).sort(),
        run(command: AnyCommand) { const r = execute(state, command, content); if (r.status !== 'done') throw new Error(JSON.stringify(r)); state = r.state },
        /** Everybody waits until the next round begins. */
        round() {
          const { round } = state.encounter!
          while (state.encounter!.winner === null && state.encounter!.round === round) f.run({ type: 'end-turn', actor: currentActor(state.encounter!)! })
          const next = fightRound(world, state, deps)
          world = next.world
          for (const c of next.commands) if (state.encounter!.winner === null) f.run(c)
        },
      }
      return f
    },
  }
  return t
}
const mira = (at: [number, number]) => ({ key: 'mira', hero: hero('fighter', 3), at })
const pell = (at: [number, number]) => ({ key: 'pell', hero: hero('rogue', 5), at })
const goblin = (key: string, at: [number, number], more = {}) => ({ key, monster: 'creature.goblin', at, ...more })
const orc = (key: string, at: [number, number], more = {}) => ({ key, monster: 'creature.orc', at, ...more })

describe('noticing', () => {
  const far = { creatures: [mira([2, 10]), goblin('gob', [25, 10])] }
  it('somebody who does not hide is seen from 60 feet, and that ends the peace', () => {
    const t = play(far)
    t.pass(20)
    expect(t.seen()).toEqual([])
    t.order({ do: 'go', who: t.id('mira'), to: t.deps.ground.locate(20, 10, 0)! })
    for (let i = 0; i < 90 && t.seen().length === 0; i++) t.pass(1)
    expect(t.seen()).toMatchObject([{ by: t.id('gob'), who: t.id('mira'), ambush: false }])
    // 60 feet are 12 squares; within half a second one walks one more.
    expect(25 - t.at('mira').x).toBeLessThanOrEqual(12)
    expect(25 - t.at('mira').x).toBeGreaterThan(10.5)
  })
  it('a wall hides, and a neutral creature does not care', () => {
    const walled = play({ walls: [wall([12, 0], [12, 20])], creatures: [mira([8, 10]), goblin('gob', [18, 10])] })
    walled.pass(60)
    expect(walled.seen()).toEqual([])
    const neutral = play({ creatures: [mira([8, 10]), goblin('gob', [14, 10], { as: 'neutral' })] })
    neutral.pass(60)
    expect(neutral.seen()).toEqual([])
    expect(isFoe(neutral.world, neutral.deps, neutral.id('gob'))).toBe(false)
  })
  it('behind the back of a guard nobody is seen, unless the game says otherwise', () => {
    // A creature of the scene looks at the middle: from the left edge to the right.
    const creatures = [pell([1, 10]), orc('guard', [9, 10])]
    const t = play({ creatures })
    t.pass(60)
    expect(t.seen()).toEqual([])
    const strict = play({ creatures }, { settings: { backs: false } })
    strict.pass(10)
    expect(strict.seen().length).toBe(1)
  })
  it('looks where the scene says', () => {
    const t = play({ creatures: [pell([1, 10]), orc('guard', [9, 10], { looks: [1, 10] })] })
    t.pass(10)
    expect(t.seen().length).toBe(1)
  })
  it('somebody who is absorbed hears nobody, on tiptoe or not, but sees who comes round to the front', () => {
    const t = play({ creatures: [mira([2, 10]), orc('guard', [9, 10], { absorbed: true })] })
    const post = { ...t.at('guard') }
    t.order({ do: 'go', who: t.id('mira'), to: t.deps.ground.locate(7.6, 10, 0)! })
    t.pass(80)
    expect(t.at('mira').x).toBeGreaterThan(7)
    expect(t.events.filter((e) => e.type === 'suspects' || e.type === 'noticed')).toEqual([])
    expect(t.at('guard')).toEqual(post)
    t.order({ do: 'go', who: t.id('mira'), to: t.deps.ground.locate(13, 10, 0)! })
    t.pass(80)
    expect(t.seen().length).toBe(1)
  })
  it('steps are heard close by, and the guard goes to look and calms down again', () => {
    const t = play({ creatures: [mira([2, 10]), orc('guard', [9, 10])] })
    const post = { ...t.at('guard') }
    t.order({ do: 'go', who: t.id('mira'), to: t.deps.ground.locate(7.6, 10, 0)! })
    for (let i = 0; i < 60 && !t.events.some((e) => e.type === 'suspects'); i++) t.pass(1)
    expect(t.events.find((e) => e.type === 'suspects')).toMatchObject({ by: t.id('guard') })
    // Now she is far away at once, and the guard finds nobody.
    t.world = { ...t.world, places: { ...t.world.places, [t.id('mira')]: { ...t.at('mira'), x: 29, y: 1 } }, walks: Object.fromEntries(Object.entries(t.world.walks).filter(([id]) => id !== t.id('mira'))) }
    t.pass(40)
    expect(t.at('guard').x).toBeLessThan(8.5)
    t.pass(300)
    expect(t.seen()).toEqual([])
    expect(t.at('guard')).toEqual(post)
    expect(t.world.notices).toEqual({})
    expect(t.world.errands).toEqual({})
  })
})

describe('the corner by day and by night', () => {
  // The guard at the right looks to the middle, so to the left. The way leads through its view.
  const corner = (light: string) => ({ light, creatures: [pell([14, 4]), { ...orc('guard', [22, 10]) }] })
  const tries = (light: string) => Array.from({ length: 20 }, (_, seed) => {
    const t = play(corner(light), {}, seed + 1)
    t.order({ do: 'sneak', on: true })
    t.pass(10)
    return t.seen().length
  }).reduce((a, b) => a + b, 0)
  it('hides a rogue at night, but not by day', () => {
    // Goblins and orcs see in the dark; this guard is no orc.
    const human = (light: string) => ({ ...corner(light), creatures: [pell([14, 4]), { key: 'guard', hero: hero('fighter', 1), side: 'monsters', at: [18, 6] }] })
    const count = (light: string) => Array.from({ length: 20 }, (_, seed) => { const t = play(human(light), {}, seed + 1); t.order({ do: 'sneak', on: true }); t.pass(10); return t.seen().length }).reduce((a, b) => a + b, 0)
    expect(count('normal')).toBe(20)
    expect(count('dim')).toBeLessThan(6)
    // Darkvision sees through it.
    expect(tries('dim')).toBe(20)
  })
  it('the dice are kept: trying again at once changes nothing', () => {
    const t = play({ light: 'dim', creatures: [pell([14, 4]), { key: 'guard', hero: hero('fighter', 1), side: 'monsters', at: [18, 6] }] })
    t.order({ do: 'sneak', on: true })
    t.pass(10)
    const { rolls } = t.world
    expect(Object.keys(rolls).length).toBe(2)
    for (let i = 0; i < 5; i++) { t.order({ do: 'sneak', on: false }); t.order({ do: 'sneak', on: true }); t.pass(5) }
    expect(t.world.rolls).toEqual(rolls)
  })
  it('on tiptoe everybody goes at half the pace', () => {
    const way = (sneak: boolean) => { const t = play({ creatures: [pell([2, 2])] }); t.order({ do: 'sneak', on: sneak }); t.order({ do: 'go', who: t.id('pell'), to: t.deps.ground.locate(28, 2.5, 0)! }); t.pass(60); return t.at('pell').x - 2.5 }
    expect(way(false)).toBeCloseTo(12)
    expect(way(true)).toBeCloseTo(6)
  })
})

describe('time to notice', () => {
  // The guard looks to the middle, so at whoever comes from there.
  const { creatures } = { creatures: [mira([16, 10]), goblin('gob', [25, 10])] }
  const game = (raw: object = { creatures }, more = {}) => play(raw, { settings: { sure: 2.2, ...more } })
  const until = (t: ReturnType<typeof play>, type: RunEvent['type'], most = 100) => { let beats = 0; while (beats < most && !t.events.some((e) => e.type === type)) { t.pass(1); beats++ } return beats }
  it('is none, as in the rulebook, unless the game asks for it', () => {
    const t = play({ creatures })
    expect(until(t, 'noticed')).toBeLessThanOrEqual(5)
  })
  it('an enemy far away is sure after about two seconds, and one closer by after half of it', () => {
    expect(until(game(), 'noticed')).toBeGreaterThanOrEqual(18)
    expect(until(game(), 'noticed')).toBeLessThanOrEqual(30)
    const near = until(game({ creatures: [mira([20, 10]), goblin('gob', [25, 10])] }), 'noticed')
    expect(near).toBeGreaterThanOrEqual(8)
    expect(near).toBeLessThanOrEqual(16)
  })
  it('whoever stands within ten feet is noticed at once', () => {
    expect(until(game({ creatures: [mira([23, 10]), goblin('gob', [25, 10])] }), 'noticed')).toBeLessThanOrEqual(5)
  })
  it('at half of it they come to look, and are on their guard', () => {
    const t = game()
    until(t, 'suspects')
    expect(t.events).toMatchObject([{ type: 'suspects', by: t.id('gob'), who: t.id('mira'), sees: true }])
    expect(eyeOf(t.world, t.id('gob'))).toBeGreaterThanOrEqual(0.5)
    expect(unawareOf(t.world, [t.id('gob')])).toEqual([])
    expect(t.world.errands[t.id('gob')]).toMatchObject({ do: 'look' })
  })
  it('whoever is out of sight in time was never there', () => {
    const t = game()
    t.pass(5)
    const eye = eyeOf(t.world, t.id('gob'))
    expect(eye).toBeGreaterThan(0)
    expect(eye).toBeLessThan(0.5)
    expect(unawareOf(t.world, [t.id('gob')])).toEqual([t.id('gob')])
    t.world = { ...t.world, places: { ...t.world.places, [t.id('mira')]: { ...t.at('mira'), x: 0.5, y: 0.5 } } }
    t.pass(20)
    expect(eyeOf(t.world, t.id('gob'))).toBe(0)
    expect(t.events).toEqual([])
  })
  it('whoever finds nobody goes back, and says so', () => {
    const t = game()
    until(t, 'suspects')
    t.world = { ...t.world, places: { ...t.world.places, [t.id('mira')]: { ...t.at('mira'), x: 0.5, y: 0.5 } } }
    until(t, 'calms', 600)
    expect(t.events.at(-1)).toEqual({ type: 'calms', by: t.id('gob') })
    expect(t.seen()).toEqual([])
    expect(eyeOf(t.world, t.id('gob'))).toBe(0)
  })
  it('round by round a step counts as long as it takes', () => {
    const t = game()
    t.order({ do: 'rounds', on: true })
    t.order({ do: 'go', who: t.id('mira'), to: t.deps.ground.locate(15.5, 10, 0)! })
    t.pass(2)
    expect(eyeOf(t.world, t.id('gob'))).toBeLessThan(0.3)
  })
  it('a fight begins with calm eyes, and those who jump out of hiding never look twice', () => {
    const t = game()
    until(t, 'noticed')
    t.fight(['gob'])
    expect(t.world.eyes).toEqual({})
    const trap = game({ creatures: [mira([20, 10]), goblin('gob', [24, 10], { hides: true })] })
    until(trap, 'noticed')
    if (trap.seen().length > 0) expect(trap.world.eyes).toEqual({})
  })
})

describe('enemies come in sight', () => {
  const sighted = (t: ReturnType<typeof play>) => t.events.filter((e) => e.type === 'sighted')
  const far = { creatures: [mira([2, 10]), goblin('gob', [22, 10]), goblin('two', [23, 12])] }
  const walk = (t: ReturnType<typeof play>, x: number) => t.order({ do: 'go', who: t.id('mira'), to: t.deps.ground.locate(x, 10, 0)! })
  it('stops time only if the game wants it', () => {
    const t = play(far)
    walk(t, 9)
    t.pass(60)
    expect(sighted(t)).toEqual([])
  })
  it('stops time once for each group, before they can notice anybody', () => {
    const t = play(far, { settings: { sighting: true } })
    walk(t, 9)
    // All at once: time goes no further than that.
    t.order({ do: 'pass', beats: 60 })
    expect(sighted(t)).toMatchObject([{ foes: expect.arrayContaining([t.id('gob')]), who: t.id('mira') }])
    const x = t.at('mira').x
    expect((22.5 - x) * 5).toBeGreaterThan(60)
    expect(t.seen()).toEqual([])
    t.pass(60)
    expect(t.at('mira').x).toBeGreaterThan(x)
    expect(sighted(t).length).toBe(1)
  })
  it('says nothing of whoever lies in wait or stands behind a wall', () => {
    const hides = play({ creatures: [mira([2, 10]), goblin('gob', [16, 10], { hides: true })] }, { settings: { sighting: true } })
    hides.pass(10)
    expect(sighted(hides)).toEqual([])
    const walled = play({ walls: [wall([12, 0], [12, 20])], creatures: [mira([8, 10]), goblin('gob', [18, 10])] }, { settings: { sighting: true } })
    walled.pass(10)
    expect(sighted(walled)).toEqual([])
  })
  it('whoever is noticed in the same moment is only told that', () => {
    const t = play({ creatures: [mira([16, 10]), goblin('gob', [25, 10])] }, { settings: { sighting: true } })
    t.pass(10)
    expect(t.events.map((e) => e.type)).toEqual(['noticed'])
  })
})

describe('a patrol', () => {
  const rounds = { creatures: [mira([2, 18]), orc('guard', [4, 2], { as: 'neutral' })], patrols: [{ key: 'watch', who: ['guard'], points: [{ at: [4, 2] }, { at: [16, 2], wait: 12, do: 'look-around' }, { at: [16, 14], wait: 6 }] }] }
  it('walks from the gate to the well and back, with a rest on the way', () => {
    const t = play(rounds)
    // 12 squares at 6 squares in a round: two rounds.
    t.pass(120)
    expect(t.at('guard')).toMatchObject({ y: 2.5 })
    expect(t.at('guard').x).toBeCloseTo(16.5, 0)
    t.pass(110)
    expect(t.at('guard').y).toBeCloseTo(2.5, 0)
    t.pass(130)
    expect(t.at('guard').y).toBeCloseTo(14.5, 0)
  })
  it('is where it would be if it had really walked, however long one was away', () => {
    const [walked, waited] = [play(rounds), play(rounds)]
    walked.pass(60 * 23)
    waited.world = { ...waited.world, game: { ...waited.world.game, clock: waited.world.game.clock + 23 }, beat: 0 }
    waited.pass(1)
    walked.pass(1)
    expect(waited.at('guard').x).toBeCloseTo(walked.at('guard').x, 5)
    expect(waited.at('guard').y).toBeCloseTo(walked.at('guard').y, 5)
  })
  it('waits when somebody stands in the way, and goes on without a jump', () => {
    const t = play(rounds)
    t.world = { ...t.world, places: { ...t.world.places, [t.id('mira')]: { x: 10, y: 2, layer: 0, height: 0, facing: 0 } } }
    let last = t.at('guard')
    let most = 0
    for (let i = 0; i < 200; i++) { t.pass(1); most = Math.max(most, Math.hypot(t.at('guard').x - last.x, t.at('guard').y - last.y)); last = t.at('guard') }
    expect(last.x).toBeLessThan(9.5)
    t.world = { ...t.world, places: { ...t.world.places, [t.id('mira')]: { x: 2, y: 18, layer: 0, height: 0, facing: 0 } } }
    for (let i = 0; i < 90; i++) { t.pass(1); most = Math.max(most, Math.hypot(t.at('guard').x - last.x, t.at('guard').y - last.y)); last = t.at('guard') }
    expect(last.x).toBeGreaterThan(14)
    expect(most).toBeLessThan(0.2)
  })
  it('walks over somebody who lies there', () => {
    const t = play(rounds)
    const id = t.id('mira')
    t.world = { ...t.world, places: { ...t.world.places, [id]: { x: 10, y: 2, layer: 0, height: 0, facing: 0 } }, game: change(t.world.game, content, (w) => w.damage({ target: id, source: id, parts: [{ amount: w.hp(id) + 1, type: 'slashing', label: 'test' }] })).state }
    expect(look(t.world.game, content, (w) => [w.creature(id).dead, w.isUp(id)])).toEqual([false, false])
    t.pass(200)
    expect(t.at('guard').x).toBeGreaterThan(14)
  })
  it('opens doors, and stops at a locked one', () => {
    const door = (state: string) => ({ ...rounds, walls: [wall([10, 0], [10, 1]), wall([10, 3], [10, 20])], objects: [{ key: 'gate', kind: 'door', from: [10, 1], to: [10, 3], state }] })
    const open = play(door('closed'))
    open.pass(130)
    expect(open.world.objects['gate']).toBe('open')
    expect(open.at('guard').x).toBeCloseTo(16.5, 0)
    const shut = play(door('locked'))
    shut.pass(130)
    expect(shut.at('guard').x).toBeLessThan(9.9)
    // The same after a long time without anybody watching.
    const long = play(door('locked'))
    long.world = { ...long.world, game: { ...long.world.game, clock: long.world.game.clock + 200 } }
    long.pass(2)
    expect(long.at('guard').x).toBeLessThan(9.9)
  })
  it('knows no way across a chasm', () => {
    const t = play({ ...rounds, walls: [wall([10, 0], [10, 20])] })
    expect(roundOf(t.deps, t.deps.scene.patrols[0]!)).toBeNull()
  })
})

describe('bodies on the ground', () => {
  // A gap two squares wide, and somebody lies in the middle of it.
  const gap = { walls: [wall([10, 0], [10, 9]), wall([10, 11], [10, 20])], creatures: [mira([7, 9.5]), pell([4, 9.5]), goblin('gob', [9.5, 9.5])] }
  const down = (how: 'dying' | 'dead' | 'asleep', features: string[] = []) => {
    const t = play(gap)
    const id = t.id('gob')
    t.world = { ...t.world, places: { ...t.world.places, [id]: { ...t.world.places[id]!, x: 10, y: 10 } }, game: change(t.world.game, content, (w) => {
      for (const f of features) w.applyFeature(id, f, { source: id })
      if (how === 'asleep') w.applyFeature(id, 'feature.asleep', { source: id })
      else if (how === 'dead') w.kill(id, t.id('mira'))
      else w.damage({ target: id, source: t.id('mira'), parts: [{ amount: w.hp(id) + 1, type: 'slashing', label: 'test' }] })
    }).state }
    expect(look(t.world.game, content, (w) => [w.creature(id).dead, w.isUp(id)])).toEqual([how === 'dead', how === 'asleep'])
    return t
  }
  for (const how of ['dying', 'dead', 'asleep'] as const) it(`nobody ${how} shuts a gap: not for a way, and not for the stick`, () => {
    const t = down(how)
    expect(t.order({ do: 'go', who: t.id('mira'), to: { x: 15, y: 10, layer: 0 } })).toBeNull()
    t.pass(60)
    expect(t.at('mira').x).toBeGreaterThan(14)
    const by = down(how)
    for (let i = 0; i < 60; i++) by.order({ do: 'steer', who: by.id('mira'), direction: [1, 0], beats: 1 })
    expect(by.at('mira').x).toBeGreaterThan(12)
  })
  for (const how of ['dying', 'dead'] as const) it(`one can stop right on somebody ${how}`, () => {
    const t = down(how)
    t.order({ do: 'go', who: t.id('mira'), to: { x: 10, y: 10, layer: 0 } })
    t.pass(60)
    expect(Math.hypot(t.at('mira').x - 10, t.at('mira').y - 10)).toBeLessThan(0.2)
  })
  it('somebody unconscious who takes no part in a fight is no obstacle in it', () => {
    const t = down('dying')
    expect(squaresNow(t.world, t.deps, [t.id('mira')]).map.obstacles).not.toContain('10,10')
  })
  it('a hero who gets up after a fight does not stand inside of whoever stopped there', () => {
    const t = play({ creatures: [mira([4, 10]), pell([8, 10]), goblin('gob', [12, 10])] })
    const f = t.fight(['gob'])
    f.state = change(f.state, content, (w) => {
      const [a, b] = [t.id('mira'), t.id('pell')]
      w.damage({ target: b, source: a, parts: [{ amount: w.hp(b) + 1, type: 'slashing', label: 'test' }] })
      w.state.encounter!.positions[a] = { ...w.state.encounter!.positions[b]! }
      w.kill(t.id('gob'), a)
    }).state
    t.world = endFight(t.world, f.state, t.deps)
    expect(look(t.world.game, content, (w) => w.isUp(t.id('pell')))).toBe(true)
    expect(Math.hypot(t.at('mira').x - t.at('pell').x, t.at('mira').y - t.at('pell').y)).toBeGreaterThan(0.6)
  })
})

describe('who comes to a fight', () => {
  // Three rooms in a row. The guard stands in the last one.
  const rooms = (state: string) => ({
    size: [40, 10], walls: [wall([12, 0], [12, 4]), wall([12, 6], [12, 10]), wall([26, 0], [26, 7]), wall([26, 9], [26, 10])],
    objects: [{ key: 'door', kind: 'door', from: [26, 7], to: [26, 9], state }],
    creatures: [mira([4, 5]), goblin('gob', [9, 5]), goblin('far', [30, 6])], groups: [{ key: 'gang', members: ['gob', 'far'], alarm: 'by-ear' }],
  })
  it('a guard three rooms away hears it and arrives later, but not through a closed door', () => {
    const t = play(rooms('open'))
    const f = t.fight(['gob'])
    expect(f.inside()).toEqual(['gob', 'mira'])
    expect(t.world.brawl!.coming).toEqual([t.id('far')])
    let round = 0
    while (!f.inside().includes('far') && round < 8) { f.round(); round = f.state.encounter!.round }
    // 21 squares away, 12 squares in a round, and it is in the fight as soon as it sees it from 30 feet.
    expect(round).toBe(3)
    const shut = play({ ...rooms('closed'), size: [40, 10] }, { settings: { fight: 120 } })
    const g = shut.fight(['gob'])
    for (let i = 0; i < 5; i++) g.round()
    expect(g.inside()).toEqual(['gob', 'mira'])
  })
  it('a scene says how far a fight is heard in it, and leaves steps as they are', () => {
    // The guard is about 100 feet away.
    const coming = (fight: number) => { const t = play({ ...rooms('open'), noise: { fight } }, { settings: { fight: 120 } }); t.fight(['gob']); return t.world.brawl!.coming.length }
    expect([coming(60), coming(150)]).toEqual([0, 1])
    const t = play({ ...rooms('open'), noise: { fight: 50 } }, { settings: { steps: 25 } })
    expect([settingsOf(t.deps).fight, settingsOf(t.deps).steps]).toEqual([50, 25])
  })
  it('a group is in the fight as a whole, also if nobody could hear it so far away', () => {
    const gang = [{ key: 'gang', members: ['gob', 'far'] }]
    const t = play({ ...rooms('closed'), groups: gang }, { settings: { fight: 5 } })
    const f = t.fight(['gob'])
    expect(f.inside()).toEqual(['far', 'gob', 'mira'])
    expect(t.world.brawl!.coming).toEqual([])
    // Whoever does not belong to them and hears nothing stays where they are.
    const other = play({ ...rooms('closed'), creatures: [mira([4, 5]), goblin('gob', [9, 5]), goblin('far', [30, 6]), goblin('loner', [32, 6])], groups: gang }, { settings: { fight: 5 } })
    expect(other.fight(['gob']).inside()).toEqual(['far', 'gob', 'mira'])
  })
  it('whoever of a group is locked in stays out, until somebody opens the door', () => {
    const t = play({ ...rooms('locked'), groups: [{ key: 'gang', members: ['gob', 'far'] }] })
    const f = t.fight(['gob'])
    expect(f.inside()).toEqual(['gob', 'mira'])
    t.world = { ...t.world, objects: { ...t.world.objects, door: 'open' } }
    f.round()
    expect(f.inside()).toEqual(['far', 'gob', 'mira'])
  })
  it('somebody of the group who thinks otherwise of the party keeps out of it', () => {
    const t = play({ creatures: [mira([4, 5]), goblin('gob', [9, 5]), goblin('tired', [25, 6], { as: 'neutral' })], groups: [{ key: 'gang', as: 'foe', members: ['gob', 'tired'] }] })
    expect(t.fight(['gob']).inside()).toEqual(['gob', 'mira'])
  })
  it('of a group each one is surprised or not for themselves', () => {
    const t = play({ ...rooms('open'), groups: [{ key: 'gang', members: ['gob', 'far'] }] })
    t.world = { ...t.world, notices: { [t.id('gob')]: { [t.id('mira')]: { level: 'suspicious', at: { x: 4, y: 5, layer: 0 }, since: 0 } } } }
    expect(t.fight(['gob'], { first: t.id('mira') }).state.encounter!.unaware).toEqual([t.id('far')])
  })
  it('the whole party is in it, wherever they stand', () => {
    const t = play({ ...rooms('open'), creatures: [mira([4, 5]), pell([38, 8]), goblin('gob', [9, 5])] })
    expect(t.fight(['gob']).inside()).toEqual(['gob', 'mira', 'pell'])
  })
  it('allies come to help, and strangers stay out of it', () => {
    const t = play({
      creatures: [mira([4, 5]), goblin('gob', [9, 5]), orc('friend', [8, 9]), orc('stranger', [7, 9])],
      factions: { band: { as: 'ally' } }, groups: [{ key: 'band', faction: 'band', members: ['friend'] }, { key: 'x', as: 'neutral', members: ['stranger'] }],
    })
    const f = t.fight(['gob'])
    expect(f.inside()).toEqual(['friend', 'gob', 'mira'])
    const allies = look(f.state, content, (w) => [w.isAlly(t.id('mira'), t.id('friend')), w.isAlly(t.id('gob'), t.id('friend'))])
    expect(allies).toEqual([true, false])
  })
  it('bandits stand with the party against the ghouls, because both hate them more', () => {
    const scene = (ghouls: string) => ({
      creatures: [mira([4, 5]), goblin('b1', [9, 5]), goblin('b2', [9, 6]), { key: 'g1', monster: 'creature.ghoul', at: [6, 9] }],
      factions: { bandits: { as: 'foe', toward: { ghouls } }, ghouls: { as: ghouls } }, groups: [{ key: 'b', faction: 'bandits', members: ['b1', 'b2'] }, { key: 'g', faction: 'ghouls', members: ['g1'] }],
    })
    const t = play(scene('extreme'))
    const f = t.fight(['b1'])
    expect(f.inside()).toEqual(['b1', 'b2', 'g1', 'mira'])
    const ally = (s: typeof f, k: typeof t, a: string, b: string) => look(s.state, content, (w) => w.isAlly(k.id(a), k.id(b)))
    expect(ally(f, t, 'mira', 'b1')).toBe(true)
    expect(ally(f, t, 'mira', 'g1')).toBe(false)
    // Equal hatred: everybody for themselves.
    const three = play(scene('foe'))
    const g = three.fight(['b1'])
    expect(['b1', 'g1'].map((k) => ally(g, three, 'mira', k))).toEqual([false, false])
    expect(ally(g, three, 'b1', 'g1')).toBe(false)
  })
  it('whoever attacks a neutral one makes an enemy of it, and it does not forget', () => {
    const t = play({ creatures: [mira([4, 5]), goblin('gob', [5, 5], { as: 'neutral' })] })
    const f = t.fight(['gob'], { first: t.id('mira') })
    // Neutral creatures are not on the watch: it is surprised, and Mira has the first blow.
    expect(f.state.encounter).toMatchObject({ surprise: true, unaware: [t.id('gob')] })
    expect(currentActor(f.state.encounter!)).toBe(t.id('mira'))
    f.run({ type: 'end-combat', winner: 'nobody', outcome: 'parted' })
    t.world = endFight(t.world, f.state, t.deps)
    expect(stanceOf(t.world, t.deps, t.id('gob'))).toBe('foe')
  })
})

describe('surprise', () => {
  it('whoever was suspicious acts in the surprise round, whoever knew nothing does not', () => {
    const t = play({ creatures: [pell([1, 10]), orc('one', [9, 10]), orc('two', [9, 12])], groups: [{ key: 'g', members: ['one', 'two'] }] })
    t.world = { ...t.world, notices: { [t.id('two')]: { [t.id('pell')]: { level: 'suspicious', at: { x: 1, y: 10, layer: 0 }, since: 0 } } } }
    const f = t.fight(['one'], { first: t.id('pell') })
    expect(f.state.encounter!.unaware).toEqual([t.id('one')])
  })
  it('a ranger notices a favored enemy who lies in wait 2 points better, with the same dice', () => {
    const spotted = (kind: string) => {
      const ranger: HeroSpec = { name: 'Lina', ancestry: 'ancestry.human', scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, classes: [{ id: 'class.ranger', level: 1, choices: { 'favored-enemy': [`feature.favored-enemy:${kind}`] } }] }
      const t = play({ creatures: [{ key: 'lina', hero: ranger, at: [13, 10] }, goblin('gob', [15, 10], { hides: true })] })
      // 10 feet away: -1. So 14 against 16.
      t.world = { ...t.world, rolls: { [`${t.id('lina')} perception`]: { total: 15, clock: t.world.game.clock }, [`${t.id('gob')} stealth`]: { total: 16, clock: t.world.game.clock } } }
      t.pass(20)
      return t.events.some((e) => e.type === 'spotted')
    }
    expect([spotted('goblinoids'), spotted('undead')]).toEqual([true, false])
  })
  it('those who lie in wait surprise the party, unless somebody notices them', () => {
    const scene = { creatures: [mira([4, 10]), goblin('gob', [15, 10], { hides: true })] }
    const results = Array.from({ length: 20 }, (_, seed) => {
      const t = play(scene, {}, seed + 1)
      t.order({ do: 'go', who: t.id('mira'), to: t.deps.ground.locate(14, 10, 0)! })
      for (let i = 0; i < 80 && t.seen().length === 0; i++) t.pass(1)
      expect(t.seen().length).toBe(1)
      const spotted = t.events.some((e) => e.type === 'spotted')
      expect(t.seen()[0]).toMatchObject({ ambush: !spotted })
      return spotted
    })
    expect(new Set(results).size).toBe(2)
  })
})

describe('how it ends', () => {
  it('after three rounds without anybody in sight it is over, and the enemies look for the party', () => {
    const t = play({ creatures: [mira([4, 5]), goblin('gob', [9, 5]), ] , walls: [wall([15, 0], [15, 8]), wall([15, 10], [15, 20])] })
    const f = t.fight(['gob'])
    const state = structuredClone(f.state)
    state.encounter!.positions[t.id('mira')] = { x: 20, y: 2, layer: 0 }
    f.state = state
    f.round()
    f.round()
    expect(f.state.encounter!.winner).toBeNull()
    f.round()
    expect(f.state.encounter).toMatchObject({ winner: 'nobody', outcome: 'parted' })
    t.world = endFight(t.world, f.state, t.deps)
    expect(t.world.brawl).toBeNull()
    expect(t.world.errands[t.id('gob')]).toBeDefined()
    expect(t.world.places[t.id('mira')]).toMatchObject({ x: 20.5, y: 2.5 })
  })
  it('a party that flees carries its fallen away, and they are injured until they have rested', () => {
    const t = play({ size: [40, 20], creatures: [mira([4, 5]), pell([30, 5]), goblin('gob', [6, 5])] })
    const f = t.fight(['gob'])
    f.state = change(f.state, content, (w) => {
      w.creature(t.id('mira')).damage = w.stat(t.id('mira'), 'hp').total + 2
      w.applyFeature(t.id('mira'), 'feature.dying', { source: t.id('gob') })
    }).state
    for (let i = 0; i < 6 && currentActor(f.state.encounter!) !== t.id('pell'); i++) f.run({ type: 'end-turn', actor: currentActor(f.state.encounter!)! })
    f.run({ type: 'escape', actor: t.id('pell') })
    if (f.state.encounter!.winner === null) f.round()
    expect(f.state.encounter!.outcome).toBe('fled')
    t.world = endFight(t.world, f.state, t.deps)
    expect(look(t.world.game, content, (w) => [w.isUp(t.id('mira')), w.has(t.id('mira'), 'feature.injured'), w.has(t.id('pell'), 'feature.injured')])).toEqual([true, true, false])
  })
})

describe('whoever falls', () => {
  type Play = ReturnType<typeof play>
  const mild = { settings: { falling: 'injured' } as const }
  const cast = { creatures: [mira([4, 5]), pell([6, 5]), { key: 'dog', monster: 'creature.dog', side: 'heroes', belongsTo: 'mira', at: [4, 7] }, goblin('gob', [8, 5])] }
  const strike = (t: Play, state: GameState, amount: number, ...keys: string[]) => change(state, content, (w) => { for (const key of keys) w.damage({ target: t.id(key), source: t.id('gob'), parts: [{ amount, type: 'slashing', label: 'test' }] }) }).state
  const over = (state: GameState, winner: string, outcome: 'victory' | 'parted' = 'victory'): GameState => ({ ...state, encounter: { ...state.encounter!, winner, outcome } })
  const how = (t: Play, state: GameState, key: string) => look(state, content, (w) => ({ up: w.isUp(t.id(key)), hp: w.hp(t.id(key)), hurt: w.has(t.id(key), 'feature.injured'), dead: w.creature(t.id(key)).dead }))
  it('gets up after the fight with one hit point and an injury, however hard the blow was, pets too', () => {
    const t = play(cast, mild)
    const f = t.fight(['gob'])
    const hit = strike(t, f.state, 500, 'mira', 'dog')
    expect([how(t, hit, 'mira'), how(t, hit, 'dog')]).toMatchObject([{ up: false, dead: false, hurt: false }, { up: false, dead: false, hurt: false }])
    const { game } = endFight(t.world, over(hit, 'heroes'), t.deps)
    expect([how(t, game, 'mira'), how(t, game, 'dog')]).toEqual(Array(2).fill({ up: true, hp: 1, hurt: true, dead: false }))
    expect(how(t, game, 'pell').hurt).toBe(false)
    // One night, and it is gone.
    const rested = change(game, content, (w) => rest(w, [t.id('mira')])).state
    expect(how(t, rested, 'mira')).toMatchObject({ hurt: false, up: true })
  })
  it('gets up after a lost fight the story goes on from, and when both sides lose each other', () => {
    for (const state of [over(play(cast, mild).fight(['gob']).state, 'monsters'), over(play(cast, mild).fight(['gob']).state, 'nobody', 'parted')]) {
      const t = play(cast, mild)
      t.fight(['gob'])
      const { game } = endFight(t.world, strike(t, state, 500, 'mira', 'pell'), t.deps)
      expect([how(t, game, 'mira'), how(t, game, 'pell')]).toMatchObject([{ up: true, hurt: true }, { up: true, hurt: true }])
    }
  })
  it('and was helped up during the fight has no injury', () => {
    const t = play(cast, mild)
    const f = t.fight(['gob'])
    const helped = change(strike(t, f.state, 500, 'mira'), content, (w) => w.heal(t.id('mira'), 200, t.id('pell'))).state
    expect(how(t, helped, 'mira').up).toBe(true)
    expect(how(t, endFight(t.world, over(helped, 'heroes'), t.deps).game, 'mira').hurt).toBe(false)
  })
  it('is dead for good if the game says nothing else, and an enemy always is', () => {
    const t = play(cast)
    const hit = strike(t, t.fight(['gob']).state, 500, 'mira')
    expect(how(t, endFight(t.world, over(hit, 'heroes'), t.deps).game, 'mira')).toMatchObject({ dead: true, hurt: false })
    const other = play(cast, mild)
    expect(how(other, strike(other, other.fight(['gob']).state, 500, 'gob'), 'gob').dead).toBe(true)
  })
  it('in a story only the story lets them die', () => {
    const t = play({ creatures: [{ ...mira([4, 5]), character: 'character.mira', side: 'heroes' }, pell([6, 5])] })
    const story = openStory(content, { definitions: [{ data: { id: 'settings', falling: 'injured' } }, { data: { id: 'character.mira', summary: 'A fighter.', name: 'Mira' } }] })
    expect(story.content.settings.falling).toBe('injured')
    expect(story.host.setFate(t.world, 'character.mira', 'dead').game.creatures[t.id('mira')]!.dead).toBe(true)
  })
})

describe('what holds somebody after a fight', () => {
  type Play = ReturnType<typeof play>
  const cast = { creatures: [mira([4, 5]), pell([6, 5]), { key: 'dog', monster: 'creature.dog', side: 'heroes', belongsTo: 'mira', at: [4, 7] }, goblin('gob', [8, 5])] }
  const short = { settings: { held: 'end' } } as const
  const minutes = { duration: { minutes: 5 } } as const
  const won = (state: GameState): GameState => ({ ...state, encounter: { ...state.encounter!, winner: 'heroes', outcome: 'victory' } })
  const under = (t: Play, state: GameState, spells: Record<string, string[]>, more: object = minutes) => change(won(state), content, (w) => { for (const [key, features] of Object.entries(spells)) for (const f of features) w.applyFeature(t.id(key), f, { source: t.id('gob'), ...more }) }).state
  const has = (t: Play, state: GameState, key: string, ...features: string[]) => look(state, content, (w) => features.filter((f) => w.has(t.id(key), f)))
  it('is over: sleep, paralysis, webs, nausea, for pets too', () => {
    const t = play(cast, short)
    const { game } = endFight(t.world, under(t, t.fight(['gob']).state, { mira: ['feature.asleep', 'feature.webbed'], pell: ['feature.held', 'feature.nauseated', 'feature.knocked-out'], dog: ['feature.paralyzed'] }), t.deps)
    expect(has(t, game, 'mira', 'feature.asleep', 'feature.webbed')).toEqual([])
    expect(has(t, game, 'pell', 'feature.held', 'feature.nauseated', 'feature.knocked-out')).toEqual([])
    expect(has(t, game, 'dog', 'feature.paralyzed')).toEqual([])
    expect(look(game, content, (w) => ['mira', 'pell', 'dog'].map((key) => w.rule(t.id(key), 'can-act') && w.rule(t.id(key), 'can-move')))).toEqual([true, true, true])
  })
  it('what only weakens or hurts goes on, and so does a blessing', () => {
    const t = play(cast, short)
    const { game } = endFight(t.world, under(t, t.fight(['gob']).state, { mira: ['feature.blinded', 'feature.entangled', 'feature.bless'] }), t.deps)
    expect(has(t, game, 'mira', 'feature.blinded', 'feature.entangled', 'feature.bless')).toHaveLength(3)
  })
  it('whoever was thrown to the ground gets up: heroes, pets, and enemies who are left', () => {
    const t = play(cast)
    const down = ['mira', 'dog', 'gob']
    const fought = under(t, t.fight(['gob']).state, Object.fromEntries(down.map((key) => [key, ['feature.prone']])), {})
    expect(down.map((key) => has(t, fought, key, 'feature.prone').length)).toEqual([1, 1, 1])
    const { game } = endFight(t.world, fought, t.deps)
    expect(down.map((key) => has(t, game, key, 'feature.prone').length)).toEqual([0, 0, 0])
  })
  it('whoever cannot act yet stays down, and gets up as soon as they can', () => {
    const t = play(cast)
    const dead = change(t.fight(['gob']).state, content, (w) => { w.creature(t.id('gob')).dead = true }).state
    const fought = under(t, dead, { mira: ['feature.prone'] }, {})
    const world = endFight(t.world, under(t, fought, { mira: ['feature.paralyzed'] }, { duration: { rounds: 2 } }), t.deps)
    expect(has(t, world.game, 'mira', 'feature.prone', 'feature.paralyzed')).toHaveLength(2)
    t.world = afterFight(world, world.game, content).world
    t.pass(BEATS_PER_ROUND * 2)
    expect(has(t, t.world.game, 'mira', 'feature.prone', 'feature.paralyzed')).toEqual([])
  })
  it('a save in which somebody still lies there: they get up within a round', () => {
    const t = play({ creatures: [mira([4, 5])] })
    t.world = { ...t.world, game: change(t.world.game, content, (w) => { w.applyFeature(t.id('mira'), 'feature.prone', { source: t.id('mira') }) }).state }
    t.pass(BEATS_PER_ROUND)
    expect(has(t, t.world.game, 'mira', 'feature.prone')).toEqual([])
  })
  it('what has no end of its own stays, and an enemy who is left sleeps on', () => {
    const t = play(cast, short)
    const f = t.fight(['gob'])
    const { game } = endFight(t.world, under(t, under(t, f.state, { gob: ['feature.asleep'] }), { mira: ['feature.paralyzed'] }, {}), t.deps)
    expect(has(t, game, 'mira', 'feature.paralyzed')).toHaveLength(1)
    expect(has(t, game, 'gob', 'feature.asleep')).toHaveLength(1)
  })
  it('is read from the rules of a condition, and fear says so with its tag', () => {
    const own = rulesContent([...loadDefinitions(),
      { data: { id: 'feature.shaky', name: 'Shaky', kind: 'condition', tags: ['fear'], modifiers: [{ stat: 'attack', value: -2 }] } },
      { data: { id: 'feature.stone', name: 'Stone', kind: 'condition', tags: ['lasting'], rules: [{ rule: 'can-act', set: false }] } },
      { data: { id: 'feature.vow', name: 'Vow', kind: 'spell-effect', rules: [{ rule: 'can-attack', set: false }] } },
    ])
    expect(look(play(cast).world.game, own, (w) => ['feature.shaky', 'feature.stone', 'feature.vow', 'feature.asleep', 'feature.blinded', 'feature.injured'].filter((f) => isHold(w, f)))).toEqual(['feature.shaky', 'feature.asleep'])
  })
  it('runs on if the game says nothing else', () => {
    const t = play(cast)
    const { game } = endFight(t.world, under(t, t.fight(['gob']).state, { mira: ['feature.asleep'], pell: ['feature.frightened'] }), t.deps)
    expect(has(t, game, 'mira', 'feature.asleep')).toHaveLength(1)
    // Nobody can play a hero on the road who runs away from everybody.
    expect(has(t, game, 'pell', 'feature.frightened')).toEqual([])
  })
})

describe('round by round without a fight', () => {
  const t = () => play({ creatures: [mira([2, 4]), pell([2, 6]), orc('guard', [4, 15], { as: 'neutral' })], patrols: [{ key: 'w', who: ['guard'], points: [{ at: [4, 15] }, { at: [28, 15] }] }] })
  it('everybody has two moves, the world waits, and then it has its six seconds', () => {
    const g = t()
    g.order({ do: 'rounds', on: true })
    g.order({ do: 'go', who: g.id('mira'), to: g.deps.ground.locate(28.5, 4.5, 0)! })
    g.pass(200)
    const speed = look(g.world.game, content, (w) => w.stat(g.id('mira'), 'speed').total)
    expect(g.at('mira').x - 2.5).toBeCloseTo((2 * speed) / 5, 1)
    expect(g.at('pell')).toMatchObject({ x: 2.5, y: 6.5 })
    expect(g.at('guard').x).toBeCloseTo(4.5, 1)
    expect(g.world.beat).toBe(0)
    g.order({ do: 'end-round' })
    expect(g.at('guard').x).toBeCloseTo(10.5, 1)
    expect(g.world.rounds).toEqual({ gone: {} })
  })
  it('going back to free time in the middle of a round, the world gets what is owed to it', () => {
    const g = t()
    g.order({ do: 'rounds', on: true })
    const speed = look(g.world.game, content, (w) => w.stat(g.id('mira'), 'speed').total)
    g.order({ do: 'go', who: g.id('mira'), to: g.deps.ground.locate(2.5 + speed / 5, 4.5, 0)! })
    g.pass(100)
    g.order({ do: 'rounds', on: false })
    // Half of her way: half a round.
    expect(g.world.beat).toBe(30)
    expect(g.at('guard').x).toBeCloseTo(7.5, 1)
  })
})

describe('danger in sight, for whoever hurries', () => {
  // 60 feet are 12 squares: that is where the goblin notices somebody. The party has to know three squares earlier.
  const danger = (raw: object) => { const t = play(raw); return nearDanger(t.world, t.deps) }
  it('an enemy counts a little before it could notice the party, and not from afar', () => {
    expect(danger({ creatures: [mira([2, 10]), goblin('gob', [16.5, 10])] })).toBe(true)
    expect(danger({ creatures: [mira([2, 10]), goblin('gob', [18, 10])] })).toBe(false)
  })
  it('nobody behind a wall, nobody who is no enemy, and nobody who lies in wait: that would give them away', () => {
    expect(danger({ walls: [wall([12, 0], [12, 20])], creatures: [mira([8, 10]), goblin('gob', [18, 10])] })).toBe(false)
    expect(danger({ creatures: [mira([8, 10]), goblin('gob', [14, 10], { as: 'neutral' })] })).toBe(false)
    expect(danger({ creatures: [mira([2, 10]), goblin('gob', [12, 10], { hides: true })] })).toBe(false)
  })
  it('somebody who has grown suspicious counts wherever they are', () => {
    const t = play({ walls: [wall([12, 0], [12, 20])], creatures: [mira([8, 10]), goblin('gob', [18, 10])] })
    t.world = { ...t.world, notices: { [t.id('gob')]: { [t.id('mira')]: { level: 'suspicious', at: t.at('mira'), since: 0 } } } }
    expect(nearDanger(t.world, t.deps)).toBe(true)
  })
})

describe('a chest that is none', () => {
  const chest = { key: 'chest', kind: 'chest', at: [15.5, 10.5], turn: 180 }
  const mimic = (more = {}) => ({ key: 'mimic', monster: 'creature.mimic', at: [15, 10], 'poses-as': 'chest', ...more })
  const box = (asset: string): Footprint => ({ blocks: asset === 'prop.chest' ? 'movement' : 'none', x: 0.42, y: 0.3 })
  const room = (more: object = {}, creature: object = {}, seed = 4) => {
    const raw = { name: 'test', size: [30, 20], objects: [chest], creatures: [mira([12, 10]), mimic(creature)], ...more }
    return play(raw, { ground: groundOf(SceneSchema.parse(raw), box) }, seed)
  }
  const use = (t: ReturnType<typeof play>, how: 'open' | 'smash' = 'open') => t.order({ do: 'use', who: t.id('mira'), object: 'chest', how })
  const beside = (t: ReturnType<typeof play>) => { t.world = { ...t.world, places: { ...t.world.places, [t.id('mira')]: { ...t.at('mira'), x: 14.5, y: 10.5 } } } }

  it('stands there like any other, and nothing gives it away', () => {
    const t = room()
    beside(t)
    t.pass(100)
    expect(t.seen()).toEqual([])
    expect(isHidden(t.world, t.deps, t.id('mimic'))).toBe(true)
    expect(statesShown(t.world, t.deps.scene)).toEqual({ chest: 'closed' })
    expect(usesOf(t.world, t.deps.scene, 'chest')).toEqual(['open'])
    // It is a chest for whoever wants to walk there, too.
    const { ground } = t.deps
    expect(ground.open(ground.surfaceAt(ground.locate(15.5, 10.5, 0)!), t.world.objects)).toBe(false)
  })
  it('bites whoever opens it, and takes everybody by surprise', () => {
    const t = room()
    beside(t)
    expect(use(t)).toBeNull()
    expect(t.seen()).toMatchObject([{ by: t.id('mimic'), who: t.id('mira'), ambush: true }])
    expect(statesShown(t.world, t.deps.scene)).toEqual({ chest: 'unseen' })
    expect(usesOf(t.world, t.deps.scene, 'chest')).toEqual([])
    expect(isHidden(t.world, t.deps, t.id('mimic'))).toBe(false)
    const f = t.fight(['mimic'], { first: t.id('mimic'), unaware: [t.id('mira')] })
    expect(f.inside()).toEqual(['mimic', 'mira'])
    expect(f.state.encounter!.positions[t.id('mimic')]).toMatchObject({ x: 15, y: 10 })
  })
  it('is no surprise for whoever strikes the lock', () => {
    const t = room({ objects: [{ ...chest, state: 'locked' }] })
    beside(t)
    expect(use(t, 'smash')).toBeNull()
    expect(t.seen()).toMatchObject([{ ambush: false }])
  })
  it('lets somebody with sharp eyes see through it, and goes on lying there', () => {
    // Perception against Disguise with 30: nobody of that level does it, so the hero gets help.
    const t = room()
    t.world = { ...t.world, rolls: { [`${t.id('mira')} perception`]: { total: 60, clock: t.world.game.clock } } }
    beside(t)
    t.pass(20)
    expect(t.events.filter((e) => e.type === 'spotted')).toMatchObject([{ who: t.id('mimic'), by: t.id('mira') }])
    expect(statesShown(t.world, t.deps.scene)).toEqual({ chest: 'unseen' })
    t.pass(100)
    expect(t.seen()).toEqual([])
    // Whoever strikes it first finds it unprepared.
    expect(t.fight(['mimic'], { first: t.id('mira') }).state.encounter!.unaware).toEqual([t.id('mimic')])
  })
  it('is given away by its marks', () => {
    const t = room({ secrets: [{ key: 'marks', name: 'Drag marks', at: [14, 10], dc: 1 }] }, { tell: 'marks' })
    t.order({ do: 'go', who: t.id('mira'), to: t.deps.ground.locate(14, 10, 0)! })
    t.pass(60)
    expect(t.events.some((e) => e.type === 'spotted')).toBe(true)
  })
  it('does not stir when others fight beside it', () => {
    const t = room({ creatures: [mira([12, 10]), goblin('gob', [13, 10]), mimic()] })
    const f = t.fight(['gob'])
    f.round()
    f.round()
    expect(f.inside()).toEqual(['gob', 'mira'])
  })
})
