// What the settings of a game make easier or harder: who falls, how strong and how clever enemies are, and who is there at all.
import { change, look, type GameState, type World } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { withGameSettings, type GameSettings } from '@fukuro/story'
import { describe, expect, it } from 'vitest'
import { beginFight, difficultyOf, endFight, groundOf, isUnder, openStory, prepare, prepareNext, runSettingsOf, sceneFaults, SceneSchema, sceneWorld, SETTINGS, Stage, tableOf, travel, underSettings, type RunDeps } from '../src/index.ts'

const content = loadRules()
const nothing = () => ({ blocks: 'none' as const, x: 0, y: 0 })
const scene = SceneSchema.parse({
  name: 'test', size: [24, 14], creatures: [
    { key: 'mira', hero: hero('fighter', 3), at: [3, 4] }, { key: 'pell', hero: hero('rogue', 3), at: [3, 7] },
    { key: 'orc', monster: 'creature.orc', at: [9, 5] }, { key: 'more', monster: 'creature.orc', at: [10, 7], reinforcement: true },
  ],
  groups: [{ key: 'gang', as: 'foe', members: ['orc', 'more'], leader: 'more' }],
  patrols: [{ key: 'round', who: ['more'], points: [{ at: [10, 7] }, { at: [20, 7] }] }],
})
const settingsWith = (said: GameSettings) => runSettingsOf(openStory(content, { definitions: withGameSettings([], said) }).content.settings)
const play = (said: GameSettings = {}) => {
  const settings = settingsWith(said)
  const deps: RunDeps = { scene, content, ground: groundOf(scene, nothing), settings }
  const prepared = prepare(scene, content, { seed: 5, settings })
  return { deps, settings, prepared, ids: prepared.ids, world: sceneWorld(deps, prepared) }
}
const stat = (state: GameState, id: string, name: string) => look(state, content, (w) => w.stat(id, name).total)

describe('the settings of a game', () => {
  it('are those of the rulebook if nothing is said', () => {
    expect(settingsWith({})).toEqual(SETTINGS)
    expect(play().prepared.state.odds).toBeUndefined()
  })
  it('make enemies weaker and wounds smaller from the first moment on', () => {
    const [plain, mild] = [play(), play({ 'enemy-rolls': -4, 'enemy-hit-points': 0.5, 'damage-to-party': 0.2, 'critical-hits': 'none', 'karmic-dice': true })]
    expect(mild.prepared.state.odds).toEqual({ side: 'heroes', rolls: -4, toughness: 0.5, damage: 0.2, criticals: 'none' })
    expect(stat(mild.prepared.state, mild.ids['orc']!, 'attack')).toBe(stat(plain.prepared.state, plain.ids['orc']!, 'attack') - 4)
    expect(stat(mild.prepared.state, mild.ids['mira']!, 'attack')).toBe(stat(plain.prepared.state, plain.ids['mira']!, 'attack'))
    expect(mild.prepared.state.dice.kind).toBe('karmic')
  })
  it('say which first aid there is, also in the middle of a fight', () => {
    const t = play()
    expect(t.prepared.state.aid).toBe('action.first-aid')
    const begun = beginFight(t.world, [t.ids['orc']!], t.deps)
    if (!begun.ok) throw new Error(begun.reason)
    const under = (way: string) => underSettings(begun.state, settingsWith({ 'first-aid': way }), content)
    expect([begun.state.aid, under('action.field-surgery').aid, under('none').aid]).toEqual(['action.first-aid', 'action.field-surgery', undefined])
    expect([isUnder(begun.state, settingsWith({})), isUnder(begun.state, settingsWith({ 'first-aid': 'none' })), isUnder(under('none'), settingsWith({ 'first-aid': 'none' }))]).toEqual([true, false, true])
  })
  it('say whether enemies are dead at once, also in the middle of a fight', () => {
    const t = play({ 'enemies-falling': 'dies' })
    const begun = beginFight(t.world, [t.ids['orc']!], t.deps)
    if (!begun.ok) throw new Error(begun.reason)
    const [dies, rulebook] = [settingsWith({ 'enemies-falling': 'dies' }), settingsWith({})]
    expect([play().prepared.state.foesDie, begun.state.foesDie, underSettings(begun.state, rulebook, content).foesDie]).toEqual([undefined, 'heroes', undefined])
    expect([isUnder(begun.state, dies), isUnder(begun.state, rulebook), isUnder(underSettings(begun.state, rulebook, content), rulebook)]).toEqual([true, false, true])
  })
  it('say whether a turn that was ended can go on, also in the middle of a fight', () => {
    const t = play({ 'ended-turns': 'can-go-on' })
    const begun = beginFight(t.world, [t.ids['orc']!], t.deps)
    if (!begun.ok) throw new Error(begun.reason)
    const [open, final] = [settingsWith({ 'ended-turns': 'can-go-on' }), settingsWith({})]
    expect([begun.state.encounter!.goOn, underSettings(begun.state, final, content).encounter!.goOn]).toEqual([true, false])
    expect([isUnder(begun.state, open), isUnder(begun.state, final)]).toEqual([true, false])
  })
  it('can be changed in the middle of a fight', () => {
    const t = play()
    const begun = beginFight(t.world, [t.ids['orc']!], t.deps)
    if (!begun.ok) throw new Error(begun.reason)
    const state = underSettings(begun.state, settingsWith({ 'enemy-rolls': -2, 'karmic-dice': true }), content)
    expect([state.odds?.rolls, state.dice.kind, state.encounter]).toEqual([-2, 'karmic', begun.state.encounter])
    expect(underSettings(state, settingsWith({}), content)).toMatchObject({ dice: begun.state.dice })
    expect(underSettings(state, settingsWith({}), content).odds).toBeUndefined()
  })
  it('lay the level of the player above what the story says, and take it away again', () => {
    const story = openStory(content, { definitions: withGameSettings([{ data: { id: 'settings', night: 'all', noise: { steps: 7 } } }], { night: 'rulebook' }) })
    const { content: told } = story
    told.setLevel({ night: 'rulebook', noise: { fight: 60 } })
    expect([told.settings.night, told.settings.noise]).toEqual(['rulebook', { fight: 60, steps: 7, sneaking: 30 }])
    told.setLevel(null)
    expect([told.settings.night, told.settings.noise.fight]).toEqual(['all', 120])
  })
  it('a night asks for them anew every time', () => {
    const t = play()
    const story = openStory(content, { definitions: [] })
    const hurt = { ...t.world, game: change(t.world.game, content, (w) => { w.creature(t.ids['mira']!).damage = 20 }).state }
    const slept = () => { const { game } = story.host.apply(hurt, { do: 'rest', with: {} }, null); return game.creatures[t.ids['mira']!]!.damage }
    expect(slept()).toBe(0)
    story.content.setLevel({ night: 'rulebook' })
    // 1 hit point for each of three levels.
    expect(slept()).toBe(17)
  })
})

describe('whoever falls', () => {
  const fallen = (said: GameSettings, injured = false, after: (w: World, id: string) => void = () => {}) => {
    const t = play(said)
    const mira = t.ids['mira']!
    if (injured) t.world.game = change(t.world.game, content, (w) => { w.applyFeature(mira, 'feature.injured', { source: mira, ends: [{ on: 'rest' }] }) }).state
    const begun = beginFight(t.world, [t.ids['orc']!], t.deps)
    if (!begun.ok) throw new Error(begun.reason)
    const { state } = change(begun.state, content, (w) => { w.damage({ target: mira, source: t.ids['orc']!, parts: [{ amount: 500, type: 'slashing', label: 'test' }] }); after(w, mira); w.state.encounter!.winner = 'heroes'; w.state.encounter!.outcome = 'victory' })
    const { game } = endFight(begun.world, state, t.deps)
    expect(game.creatures[mira]!.tended).toBeUndefined()
    return look(game, content, (w) => ({ dead: w.creature(mira).dead, hurt: w.has(mira, 'feature.injured') }))
  }
  it('gets up unhurt, injured, dies the second time, or right away', () => {
    expect(fallen({ falling: 'unhurt' })).toEqual({ dead: false, hurt: false })
    expect(fallen({ falling: 'injured' })).toEqual({ dead: false, hurt: true })
    expect(fallen({ falling: 'second-time' })).toEqual({ dead: false, hurt: true })
    expect(fallen({ falling: 'dies' }).dead).toBe(true)
  })
  it('with an injury from before: only "second-time" is the end of them', () => {
    expect(fallen({ falling: 'injured' }, true)).toEqual({ dead: false, hurt: true })
    expect(fallen({ falling: 'second-time' }, true).dead).toBe(true)
  })
  it('is spared the injury by first aid that says so', () => {
    const tend = (w: World, id: string) => { w.creature(id).tended = true }
    expect(fallen({ falling: 'injured' }, false, tend)).toEqual({ dead: false, hurt: false })
    // The old injury is still there.
    expect(fallen({ falling: 'second-time' }, true, tend)).toEqual({ dead: false, hurt: true })
  })
})

describe('reinforcements', () => {
  it('stay away as long as the game does not want them, and nothing trips over that', () => {
    const [few, many] = [play(), play({ reinforcements: true })]
    expect([Object.keys(few.ids), Object.keys(many.ids)]).toEqual([['mira', 'pell', 'orc'], ['mira', 'pell', 'orc', 'more']])
    // Without settings, as in an editor, everybody is there.
    expect(Object.keys(prepare(scene, content).ids)).toContain('more')
    const stage = new Stage(scene, content, nothing, { settings: few.settings })
    expect(Object.keys(stage.state.encounter!.positions)).toHaveLength(3)
    const next = prepareNext(scene, few.prepared.state, few.ids, content, { settings: few.settings })
    expect(next.ids['more']).toBeUndefined()
  })
  it('come with the next visit, once they are wanted', () => {
    const t = play()
    const other = SceneSchema.parse({ name: 'road', size: [10, 10], creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [2, 2] }] })
    const road = (settings = t.settings): RunDeps => ({ scene: other, content, ground: groundOf(other, nothing), settings })
    const gone = travel({ ...t.world, scene: 'test' }, t.deps, road(), { to: 'road', arrive: null })
    expect(travel(gone, road(), t.deps, { to: 'test', arrive: null }).ids['more']).toBeUndefined()
    expect(travel(gone, road(), { ...t.deps, settings: settingsWith({ reinforcements: true }) }, { to: 'test', arrive: null }).ids['more']).toBeDefined()
  })
  it('are nobody the story knows, and nobody of the party', () => {
    const wrong = SceneSchema.parse({ ...scene, creatures: [...scene.creatures, { key: 'friend', hero: hero('cleric', 1), at: [5, 5], reinforcement: true }] })
    expect(sceneFaults(scene, groundOf(scene, nothing)).filter((f) => f.includes('reinforcement'))).toEqual([])
    expect(sceneFaults(wrong, groundOf(wrong, nothing)).filter((f) => f.includes('reinforcement'))).toEqual([expect.stringContaining('"friend"')])
  })
})

describe('how clever enemies are', () => {
  it('is a factor, and the worst tricks can be forbidden', () => {
    const t = play()
    const dials = (said: GameSettings, key: string) => look(t.prepared.state, content, (w) => tableOf(scene, t.ids, content, difficultyOf(settingsWith(said))).dials(w, t.ids[key]!))
    expect(dials({ cleverness: 0.35 }, 'orc').focus).toBeLessThan(dials({}, 'orc').focus)
    expect(dials({ cleverness: 2.6 }, 'orc').focus).toBeGreaterThan(dials({}, 'orc').focus)
    expect(dials({ cleverness: 0.35 }, 'mira')).toEqual(dials({}, 'mira'))
    expect([dials({}, 'orc').tricks, dials({ tricks: false }, 'orc').tricks, dials({ tricks: false }, 'mira').tricks]).toEqual([true, false, true])
  })
  it('a wizard who may not leaves the spell in the book', () => {
    const field = SceneSchema.parse({ name: 'duel', size: [20, 12], creatures: [
      { key: 'mira', hero: hero('fighter', 5), at: [3, 5] },
      { key: 'mage', hero: { ...hero('wizard', 5), spells: { 'class.wizard': { known: ['action.hold-person'], prepared: [{ spell: 'action.hold-person', level: 3 }] } } }, side: 'monsters', at: [12, 5], values: { hinder: 3, cast: 0, strike: 0, shoot: 0, temperature: 0, favourites: ['action.hold-person', 'action.sleep'] } },
    ] })
    const cast = (tricks: boolean) => {
      const stage = new Stage(field, content, nothing, { seed: 3, settings: settingsWith({ tricks }) })
      stage.play(5)
      return stage.steps.flatMap((s) => s.events).filter((e) => e.type === 'cast' && content.action(e.spell).tags.includes('nasty')).length
    }
    expect(cast(true)).toBeGreaterThan(0)
    expect(cast(false)).toBe(0)
  })
})
