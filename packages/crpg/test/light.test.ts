// Light that somebody carries. Numbers from the rulebook: 20 feet of normal light, 20 more one step brighter, 20 % miss chance in dim light.
import { describe, expect, it } from 'vitest'
import { change, execute, type AnyCommand, type GameState } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { aroundFight, beginFight, groundOf, prepare, SceneSchema, sceneWorld, withPositions, type Footprint, type RunDeps, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const footprint = (): Footprint => ({ blocks: 'none', x: 0.5, y: 0.5 })
const lit = (world: StoryWorld, who: string, minutes = 60) => ({ ...world, game: change(world.game, content, (w) => { w.applyFeature(who, 'feature.light', { source: who, duration: { minutes } }) }).state })

describe('a light that goes along', () => {
  const scene = SceneSchema.parse({ name: 'dark', size: [30, 10], light: 'dark', creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [3, 5] }, { key: 'orc', monster: 'creature.orc', at: [20, 5] }] })
  const deps: RunDeps = { scene, ground: groundOf(scene, footprint), content }
  const prepared = prepare(scene, content, { seed: 3 })
  const [mira, orc] = [prepared.ids['mira']!, prepared.ids['orc']!]
  const run = (state: GameState, command: AnyCommand): GameState => { const r = execute(state, command, content); if (r.status !== 'done') throw new Error(JSON.stringify(r)); return r.state }
  const at = (state: GameState, x: number) => { const y = state.encounter!.positions[mira]!.y; const { map } = state.encounter!; const key = `${x},${y}`; return map.dark?.includes(key) ? 'dark' : map.dim?.includes(key) ? 'dim' : 'normal' }
  it('lights the squares of a fight, and moves with whoever has it', () => {
    const begun = beginFight(lit(sceneWorld(deps, prepared), mira), [orc], deps)
    if (!begun.ok) throw new Error(begun.reason)
    let { world, state } = begun
    const { x } = state.encounter!.positions[mira]!
    expect([at(state, x), at(state, x + 4), at(state, x + 6), at(state, x + 9)]).toEqual(['normal', 'normal', 'dim', 'dark'])
    // She walks on in her turn; nobody has to wait for the next round.
    state = change(state, content, (w) => { w.state.encounter!.positions[mira]!.x += 6; w.touch() }).state
    const next = aroundFight(world, state, deps)
    world = next.world
    for (const command of next.commands) state = run(state, command)
    expect([at(state, x), at(state, x + 6), at(state, x + 10), at(state, x + 12), at(state, x + 15)]).toEqual(['dim', 'normal', 'normal', 'dim', 'dark'])
    // Nothing has changed since: nothing to do.
    expect(aroundFight(world, state, deps).commands).toEqual([])
    expect(withPositions(world, state, deps).places[mira]!.x).toBeCloseTo(x + 6.5)
  })
})
