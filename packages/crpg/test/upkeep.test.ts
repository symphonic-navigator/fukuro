// Little blessings that are switched on and stay on. A minute is ten rounds, as in the rulebook.
import { execute, type GameState } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { act, beginFight, EVERYBODY, groundOf, keepUp, prepare, prepBoard, prepLines, prepWork, SceneSchema, sceneWorld, storyHost, type PrepLine, type RunDeps, type RunSettings, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const kinds = ['fighter', 'cleric', 'rogue', 'wizard']
const all = ['brana', 'dagna', 'iselin', 'pell']
const setup = (lines: Record<string, Partial<PrepLine>>, { far = [], prepare: said = {} }: { far?: string[]; prepare?: Partial<RunSettings['prepare']> } = {}) => {
  const scene = SceneSchema.parse({ name: 'T', size: [60, 12], creatures: [...kinds.map((kind, i) => ({ key: kind, hero: hero(kind, 5), at: [far.includes(kind) ? 50 : 4 + i, 4] })), { key: 'orc', monster: 'creature.orc', at: [58, 10] }] })
  const deps: RunDeps = { scene, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })), content, settings: { prepare: { open: false, always: true, time: true, nights: true, long: false, first: [], ...said } } }
  const world = structuredClone(sceneWorld(deps, prepare(scene, content, { seed: 3 }))) as StoryWorld
  world.preparations = { open: null, nights: true, plan: Object.fromEntries(Object.entries(lines).map(([id, line]) => [`action.${id}`, { on: [EVERYBODY], by: null, when: null, ...line }])) }
  return { deps, world }
}
const on = (state: GameState, feature: string) => Object.values(state.instances).filter((it) => it.feature === `feature.${feature}`).map((it) => it.bearer.id).sort()
const left = (state: GameState, feature: string, who: string) => { const end = Object.values(state.instances).find((it) => it.feature === `feature.${feature}` && it.bearer.id === who)?.ends[0]; return end?.on === 'rounds' ? end.left : null }
const age = (world: StoryWorld, rounds: number): StoryWorld => { const game = structuredClone(world.game); for (const it of Object.values(game.instances)) for (const e of it.ends) if (e.on === 'rounds') e.left -= rounds; return { ...world, game } }
const wait = (world: StoryWorld, deps: RunDeps, rounds: number) => { const done = act(world, { do: 'pass', beats: rounds * 60 }, deps); if (!done.ok) throw new Error(done.because); return done }

describe('little blessings that stay on', () => {
  it('knows what costs nothing, and no light is among it', () => {
    const { deps, world } = setup({})
    const board = prepBoard(world, deps)
    expect(prepLines(board, {}, 'always').map((b) => b.id.replace('action.', '')).sort()).toEqual(['enhanced-diplomacy', 'guidance', 'resistance', 'vigor', 'virtue'])
    expect(prepLines(board, {}, 'day').concat(prepLines(board, {}, 'fight')).map((b) => b.id)).toContain('action.light')
    // Nobody has to press anything for them.
    expect(prepWork(board, { 'action.guidance': { on: [EVERYBODY], by: null, when: null } }, 'worst').casts).toEqual([])
  })
  it('come by themselves within a round, without a word, and go on for as long as one likes', () => {
    const { deps, world } = setup({ guidance: {}, resistance: { on: ['pell'] } })
    const first = wait(world, deps, 1)
    expect([on(first.world.game, 'guidance'), on(first.world.game, 'resistance')]).toEqual([all, ['pell']])
    expect(first.events.filter((e) => e.type === 'rules')).toEqual([])
    const later = wait(first.world, deps, 60)
    expect(on(later.world.game, 'guidance')).toEqual(all)
    expect(later.events.filter((e) => e.type === 'rules')).toEqual([])
    expect(left(later.world.game, 'guidance', 'pell')).toBeGreaterThan(3)
  })
  it('does nothing at all while everything is in place, or nothing is switched on', () => {
    const { deps, world } = setup({ guidance: {} })
    const full = keepUp(world, deps)
    expect(keepUp(full, deps)).toBe(full)
    expect(keepUp({ ...world, preparations: { ...world.preparations, plan: {} } }, deps).game).toBe(world.game)
    expect(keepUp({ ...world, preparations: { ...world.preparations, plan: null } }, deps).game).toBe(world.game)
  })
  it('one that is used up by a roll in a conversation is back for the next one, but not in front of somebody who minds magic', () => {
    const { deps, world } = setup({ guidance: {} })
    const host = storyHost(content)
    const check = { skill: 'diplomacy', dc: 15, tags: [], roller: 'pell', against: null, seed: null, one: false, twenty: false } as never as Parameters<typeof host.check>[1]
    const ready = keepUp(world, deps)
    const rolled = host.check(ready, check, [])
    if (rolled.status !== 'rolled') throw new Error(rolled.status)
    expect(on(rolled.world.game, 'guidance')).toEqual(all)
    const minded = host.check(ready, { ...check, notices: ['magic'] }, [])
    if (minded.status !== 'rolled') throw new Error(minded.status)
    expect(on(minded.world.game, 'guidance')).toEqual(all.filter((id) => id !== 'pell'))
  })
  it('everybody begins a fight with fresh ones, and nothing is renewed during it', () => {
    const { deps, world } = setup({ guidance: {} })
    const old = age(keepUp(world, deps), 4)
    expect(left(old.game, 'guidance', 'pell')).toBe(6)
    const begun = beginFight(old, ['orc'], deps)
    if (!begun.ok) throw new Error(begun.reason)
    expect([on(begun.state, 'guidance'), left(begun.state, 'guidance', 'pell')]).toEqual([all, 10])
    const fought = { ...begun.world, game: begun.state }
    expect(keepUp(fought, deps)).toBe(fought)
  })
  it('rests while whoever casts it is down or too far away, and goes on with somebody else who can', () => {
    const { deps, world } = setup({ guidance: {}, resistance: {} })
    world.game.creatures['dagna']!.damage = 500
    world.game.creatures['dagna']!.dead = true
    const without = keepUp(world, deps).game
    // The wizard knows Resistance too, but not in armor's way: nobody else knows Guidance.
    expect([on(without, 'guidance'), on(without, 'resistance')]).toEqual([[], ['brana', 'iselin', 'pell']])
    const away = setup({ guidance: {} }, { far: ['rogue'] })
    expect(on(keepUp(away.world, away.deps).game, 'guidance')).toEqual(['brana', 'dagna', 'iselin'])
  })
  it('costs no time where the party goes round by round', () => {
    const { deps, world } = setup({ guidance: {} })
    const slow = { ...world, rounds: { gone: { dagna: 100 } } }
    const done = keepUp(slow, deps)
    expect([on(done.game, 'guidance'), done.rounds]).toEqual([all, slow.rounds])
  })
  it('leaves alone what the player has put into another part, and what costs something', () => {
    const { deps, world } = setup({ guidance: { when: 'fight' }, bless: {}, 'shield-of-faith': { when: 'always' } })
    expect(keepUp(world, deps).game).toBe(world.game)
  })
  it('a game can do without, or have some of it switched on from the beginning', () => {
    const none = setup({ guidance: {} }, { prepare: { always: false } })
    expect(keepUp(none.world, none.deps)).toBe(none.world)
    expect(prepLines(prepBoard(none.world, none.deps), {}, 'fight').map((b) => b.id)).toContain('action.guidance')
    const { deps, world } = setup({}, { prepare: { first: ['action.guidance'] } })
    expect(on(keepUp({ ...world, preparations: { ...world.preparations, plan: null } }, deps).game, 'guidance')).toEqual(all)
  })
  it('gives the same as casting anew: time is all that changes', () => {
    const { deps, world } = setup({ virtue: {} })
    const old = age(keepUp(world, deps), 6)
    const renewed = keepUp(old, deps)
    expect(left(renewed.game, 'virtue', 'brana')).toBe(10)
    expect(Object.keys(renewed.game.instances).sort()).toEqual(Object.keys(old.game.instances).sort())
    expect(execute(renewed.game, { type: 'check', actor: 'brana', skill: 'climb', dc: 10 } as never, content).status).toBe('done')
  })
})
