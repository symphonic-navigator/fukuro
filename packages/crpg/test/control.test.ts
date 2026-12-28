// Who is not their own master, in the running world: how it ends with a fight, how a companion is lost, and how the player reads it.
import { describe, expect, it } from 'vitest'
import { change, look, type GameState } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { act, beginFight, endFight, groundOf, isFoe, isOurs, plightOf, plightWords, prepare, SceneSchema, sceneWorld, storyHost, type Footprint, type RunDeps, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const host = storyHost(content)
const footprint = (): Footprint => ({ blocks: 'none', x: 0.5, y: 0.5 })
const PELL = 'character.pell'
function open(more: object[] = []) {
  const scene = SceneSchema.parse({ name: 'test', size: [30, 20], creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [4, 5] }, { key: 'pell', hero: hero('rogue', 3), at: [5, 7] }, ...more] })
  const deps: RunDeps = { scene, ground: groundOf(scene, footprint), content }
  const prepared = prepare(scene, content, { seed: 4 })
  const world: StoryWorld = { ...sceneWorld(deps, prepared), creatures: { [PELL]: prepared.ids['pell']! } }
  return { deps, world, id: (key: string) => prepared.ids[key]! }
}
const lose = (world: StoryWorld, more = {}) => host.apply(world, { do: 'lose', with: { character: PELL, ...more } }, null)
const put = (state: GameState, who: string, feature: string, source: string, rounds?: number) => change(state, content, (w) => { w.applyFeature(who, feature, { source, ...(rounds === undefined ? {} : { duration: { rounds } }) }) }).state

describe('a companion who is lost', () => {
  it('leaves the party, stays where they are, and is an enemy', () => {
    const { world, deps, id } = open()
    const after = lose(world)
    expect(host.party(after)).toMatchObject({ present: [id('mira')], reserve: [] })
    expect(after.here).toEqual([PELL])
    expect([isOurs(after, id('pell')), isFoe(after, deps, id('pell'))]).toEqual([false, true])
    expect([host.fact(world, 'lost', PELL), host.fact(after, 'lost', PELL)]).toEqual([false, true])
    expect(look(after.game, content, (w) => w.controlOf(id('pell'))?.kind)).toBe('berserk')
  })
  it('with a clear head they just fight for the others', () => {
    const { world, id } = open()
    expect(look(lose(world, { berserk: false }).game, content, (w) => [w.controlOf(id('pell')), w.creature(id('pell')).side])).toEqual([null, 'monsters'])
  })
  it('is noticed at the next look: there is a fight', () => {
    const { world, deps, id } = open()
    const done = act(lose(world), { do: 'pass', beats: 20 }, deps)
    expect(done.ok && done.events.find((e) => e.type === 'noticed')).toMatchObject({ by: id('pell') })
  })
  it('the main hero is never lost', () => {
    const { world, id } = open()
    const main = { ...world, creatures: { [PELL]: id('mira') } }
    expect(host.party(lose(main)).present).toEqual([PELL, id('pell')])
  })
  it('in the middle of a fight, and what is left of it: the enemy stays an enemy', () => {
    const { world, deps, id } = open([{ key: 'orc', monster: 'creature.orc', at: [9, 5] }])
    const begun = beginFight(world, [id('orc')], deps)
    if (!begun.ok) throw new Error(begun.reason)
    const state = host.apply({ ...begun.world, game: begun.state }, { do: 'lose', with: { character: PELL } }, null).game
    const over = change(state, content, (w) => { w.kill(id('orc'), id('mira')); Object.assign(w.state.encounter!, { winner: 'nobody', outcome: 'parted' }) }).state
    const after = endFight(begun.world, over, deps)
    expect(after.game.creatures[id('pell')]).toMatchObject({ side: 'monsters', lost: true, dead: false })
    expect([after.here, isFoe(after, deps, id('pell'))]).toEqual([[PELL], true])
  })
  it('can be brought back', () => {
    const { world, id } = open()
    const back = host.apply(lose(world), { do: 'join', with: { character: PELL } }, null)
    expect(back.game.creatures[id('pell')]).toMatchObject({ side: 'heroes', controller: 'player' })
    expect([host.fact(back, 'lost', PELL), look(back.game, content, (w) => w.controlOf(id('pell')))]).toEqual([false, null])
  })
})

describe('after a fight', () => {
  it('nobody goes on being charmed, dominated, confused or afraid', () => {
    const { world, deps, id } = open([{ key: 'orc', monster: 'creature.orc', at: [9, 5] }])
    const begun = beginFight(world, [id('orc')], deps)
    if (!begun.ok) throw new Error(begun.reason)
    for (const feature of ['charmed', 'dominated', 'confused', 'frightened']) {
      const held = put(begun.state, id('pell'), `feature.${feature}`, id('orc'), 100)
      const over = change(held, content, (w) => { w.kill(id('orc'), id('mira')); Object.assign(w.state.encounter!, { winner: 'heroes', outcome: 'victory' }) }).state
      const after = endFight(begun.world, over, deps)
      expect([feature, look(after.game, content, (w) => w.has(id('pell'), `feature.${feature}`)), after.game.creatures[id('pell')]!.side]).toEqual([feature, false, 'heroes'])
    }
  })
})

describe('what the player reads', () => {
  const words = (feature: string, rounds?: number) => {
    const { world, deps, id } = open([{ key: 'orc', monster: 'creature.orc', name: 'Grukk', at: [9, 5] }])
    const begun = beginFight(world, [id('orc')], deps)
    if (!begun.ok) throw new Error(begun.reason)
    return look(put(begun.state, id('pell'), `feature.${feature}`, id('orc'), rounds), content, (w) => { const it = plightOf(w, id('pell')); return it && plightWords(w, it) })
  }
  it('who, why, and for how long', () => {
    expect(words('frightened', 3)).toBe('Frightened by Grukk: runs away, 3 more rounds.')
    expect(words('dominated', 1)).toBe('Dominated by Grukk: fights for Grukk, one more round.')
    expect(words('charmed', 600)).toBe('Charmed by Grukk: takes Grukk for a friend, until the fight ends.')
    expect(words('confused', 5)).toBe('Confused by Grukk: does something else every turn, 5 more rounds.')
    expect(words('shaken', 5)).toBeNull()
  })
  it('for good', () => {
    const { world, id } = open()
    expect(look(lose(world).game, content, (w) => plightOf(w, id('pell')))).toMatchObject({ kind: 'berserk', name: 'Berserk', by: null, does: 'Strikes at whoever is closest', left: 'for good' })
  })
})
