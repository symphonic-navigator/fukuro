// Experience in the running world. What a fight is worth comes from the rulebook, the shares from the settings.
import { describe, expect, it } from 'vitest'
import { award, change, experienceOf, hide, look, progressOf, reveal, type ExperienceSettings, type GameState } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { act, beginFight, endFight, groundOf, openStory, prepare, SceneSchema, sceneWorld, storyHost, storyWorld, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const scene = SceneSchema.parse({
  name: 'yard', size: [12, 10], creatures: [
    { key: 'brana', hero: hero('fighter', 1), at: [2, 5] }, { key: 'pell', hero: hero('rogue', 1), at: [2, 6] },
    // An orc and a goblin are worth 135 each: challenge rating 1/3.
    { key: 'orc', monster: 'creature.orc', character: 'character.orc', at: [9, 5] }, { key: 'goblin', monster: 'creature.goblin', at: [9, 6] },
    { key: 'friend', monster: 'creature.goblin', as: 'neutral', at: [10, 8] },
  ],
  objects: [{ kind: 'chest', key: 'box', at: [3, 4], state: 'locked', dc: 1 }],
})
const deps = { scene, content, ground: groundOf(scene, () => ({ blocks: 'movement', x: 0.5, y: 0.35 })) }
const set = () => {
  const prepared = prepare(scene, content, { seed: 4 })
  const world = sceneWorld(deps, prepared)
  return { ids: prepared.ids as Record<string, string>, world, has: (w: StoryWorld, key: string) => look(w.game, content, (x) => experienceOf(x, prepared.ids[key]!)) }
}
/** A fight that ends the way the test wants it. */
function fight(world: StoryWorld, ids: Record<string, string>, against: string, dead: string[], ending: { winner: 'heroes' | null; outcome?: 'victory' | 'fled' | 'parted' }) {
  const begun = beginFight(world, [against], deps)
  if (!begun.ok) throw new Error(begun.reason)
  const over = change(begun.state, content, (w) => {
    for (const key of dead) w.creature(ids[key]!).dead = true
    Object.assign(w.state.encounter!, { winner: ending.winner, outcome: ending.outcome ?? 'victory' })
  }).state
  return endFight(begun.world, over, deps)
}

describe('fights', () => {
  it('count for everybody who was beaten, and are divided', () => {
    const { world, ids, has } = set()
    const after = fight(world, ids, 'character.orc', ['orc', 'goblin'], { winner: 'heroes' })
    expect([has(after, 'brana'), has(after, 'pell')]).toEqual([135, 135])
    expect(after.awarded.sort()).toEqual([`foe:${ids['goblin']}`, `foe:${ids['orc']}`].sort())
  })
  it('count nothing twice, and for the party that flees only the dead', () => {
    const { world, ids, has } = set()
    const fled = fight(world, ids, 'character.orc', ['goblin'], { winner: null, outcome: 'fled' })
    // 135 for two, rounded.
    expect(has(fled, 'brana')).toBe(68)
    const again = fight(fled, ids, 'character.orc', ['orc'], { winner: 'heroes' })
    expect(has(again, 'brana')).toBe(136)
  })
})

describe('without a fight', () => {
  const host = storyHost(content)
  it('getting the better of somebody is worth the same, once', () => {
    const { world, ids, has } = set()
    const overcome = (w: StoryWorld, more = {}) => host.apply(w, { do: 'overcome', with: { character: 'character.orc', ...more } }, null)
    const after = overcome(overcome(world, { times: 2 }))
    expect(has(after, 'pell')).toBe(135)
    expect(has(fight(after, ids, 'character.orc', ['orc', 'goblin'], { winner: 'heroes' }), 'pell')).toBe(135 + 68)
  })
  it('a story can give experience of its own', () => {
    const { world, has } = set()
    expect(has(host.apply(world, { do: 'experience', with: { each: 30 } }, null), 'brana')).toBe(30)
    // A fight that fits a party of the first level is worth 400.
    expect(has(host.apply(world, { do: 'experience', with: { fights: 0.5 } }, null), 'brana')).toBe(100)
  })
  it('a picked lock and a found secret count a tenth of a fight', () => {
    const { world, ids, has } = set()
    const at = { ...world, places: { ...world.places, [ids['pell']!]: { ...world.places[ids['pell']!]!, x: 3, y: 5 } } }
    let done = act(at, { do: 'use', who: ids['pell']!, object: 'box', how: 'pick' }, deps)
    for (let i = 0; i < 20 && done.ok && done.world.objects['box'] === 'locked'; i++) done = act(done.world, { do: 'use', who: ids['pell']!, object: 'box', how: 'pick' }, deps)
    if (!done.ok) throw new Error(done.because)
    expect(has(done.world, 'pell')).toBe(20)
    const game = change(done.world.game, content, (w) => { hide(w, { id: 'coin', name: 'Coin', text: '', at: { x: 1, y: 1, layer: 0 }, side: 'heroes', skill: 'perception', dc: 15, range: 0 }); reveal(w, 'coin', ids['pell']!) }).state
    const next = act({ ...done.world, game }, { do: 'pass', beats: 1 }, deps)
    if (!next.ok) throw new Error(next.because)
    expect(has(next.world, 'pell')).toBe(40)
    const later = act(next.world, { do: 'pass', beats: 1 }, deps)
    expect(later.ok && has(later.world, 'pell')).toBe(40)
  })
})

describe('in a story', () => {
  const definitions = [
    { id: 'character.clerk', summary: 'x', name: 'Clerk', dialogue: 'dialogue.clerk' },
    { id: 'state.done', summary: 'x', name: 'Done', owner: 'world' },
    { id: 'dialogue.clerk', summary: 'x', voice: 'character.clerk', start: [{ to: 'a' }], nodes: [
      { id: 'a~aaaaa1', text: 'Yes?', options: [
        { id: 'talk~aaaaa2', text: 'Please.', summary: 'x', once: 'no', check: { skill: 'diplomacy', dc: 1, success: 'a', failure: 'a' } },
        { id: 'free~aaaaa3', text: 'Now.', summary: 'x', once: 'no', check: { skill: 'diplomacy', dc: 1, success: 'a', failure: 'a', worth: 0 } },
        { id: 'end~aaaaa4', text: 'Done.', summary: 'x', effects: [{ set: 'state.done', to: true }], to: 'end' },
      ] }] },
    { id: 'quest.paper', summary: 'x', name: 'Paper', start: { all: [] }, stages: [{ id: 's~aaaaa5', objectives: [{ id: 'o~aaaaa6', text: 'x', done: { state: 'state.done' } }] }], outcomes: [{ id: 'fine~aaaaa7', worth: 2 }] },
  ].map((data) => ({ data }))
  it('checks and quests count by themselves, once, and as much as the author says', () => {
    const story = openStory(content, { definitions })
    const prepared = prepare(scene, content, { seed: 4 })
    const first = story.start(storyWorld(prepared.state, { here: ['character.clerk'] }), { seed: 1 })
    const brana = (world: StoryWorld) => look(world.game, content, (w) => experienceOf(w, prepared.ids['brana']!))
    let step = story.talk(first.game, { with: 'character.clerk' })
    for (const option of ['talk~aaaaa2', 'talk~aaaaa2', 'free~aaaaa3', 'end~aaaaa4']) {
      if (step.status !== 'talking') throw new Error(step.status)
      step = story.choose(step.talk, option)
    }
    if (step.status !== 'ended') throw new Error(step.status)
    // Of 400 for two: a tenth for the check, and twice a half for the quest.
    expect(brana(step.commit.game.world)).toBe(20 + 200)
  })
})

it('a game decides what counts, and how much', () => {
  const own = rulesContent(loadDefinitions(), { name: 'game', definitions: [], experience: { fights: 0.5, reserve: 0, 'fights-per-level': 11 } })
  const { world, ids } = set()
  const { state } = change(world.game, own, (w) => { w.state.party[1]!.as = 'reserve'; award(w, { reason: 'story', fights: 1 }) })
  expect([state.creatures[ids['brana']!]!.experience, state.creatures[ids['pell']!]!.experience]).toEqual([400, 0])
})
it('a save from before has had nothing yet', () => {
  const host = storyHost(content)
  const { world } = set()
  const { awarded: _, ...old } = host.save(world) as Record<string, unknown>
  expect(host.load(old as never).awarded).toEqual([])
})

describe('somebody who joins later', () => {
  const guide = { key: 'guide', hero: hero('rogue', 1), character: 'character.guide', at: [5, 5] }
  const old = { key: 'old', hero: hero('cleric', 3), character: 'character.old', at: [6, 5] }
  const joined = (newcomers?: 'own' | 'main', each = 2000) => {
    const rules = rulesContent(loadDefinitions(), { name: 'game', definitions: [], ...(newcomers ? { experience: { newcomers } } : {}) })
    const yard = SceneSchema.parse({ name: 'yard', size: [12, 10], creatures: [{ key: 'brana', hero: hero('fighter', 1), at: [2, 5] }, guide, old].map((c) => ('character' in c ? { ...c, as: 'neutral' } : c)) })
    const prepared = prepare(yard, rules, { seed: 4 })
    const host = storyHost(rules)
    let world = sceneWorld({ scene: yard, content: rules, ground: groundOf(yard, () => ({ blocks: 'none', x: 0, y: 0 })) }, prepared)
    world = host.apply(world, { do: 'experience', with: { each } }, null)
    for (const character of ['character.guide', 'character.old']) world = host.apply(world, { do: 'join', with: { character } }, null)
    return look(world.game, rules, (w) => ['brana', 'guide', 'old'].map((key) => { const { level, experience, ready } = progressOf(w, prepared.ids[key]!); return { level, experience, ready } }))
  }
  // By the rulebook level 2 costs 2000 and level 3 costs 5000.
  it('brings what they have, if the game says nothing', () => {
    for (const all of [joined(), joined('own')]) expect(all.slice(1)).toEqual([{ level: 1, experience: 0, ready: 0 }, { level: 3, experience: 5000, ready: 0 }])
  })
  it('catches up with the main character, and the player takes the level. Whoever has more keeps it', () => {
    expect(joined('main')).toEqual([{ level: 1, experience: 2000, ready: 1 }, { level: 1, experience: 2000, ready: 1 }, { level: 3, experience: 5000, ready: 0 }])
    expect(joined('main', 6000)[2]).toEqual({ level: 3, experience: 6000, ready: 0 })
  })
})

// By the rulebook every level in the favored class brings a hit point or a skill point, to everybody with a class.
describe('a favored class for the whole party', () => {
  const yard = SceneSchema.parse({ name: 'yard', size: [12, 10], creatures: [
    { key: 'brana', hero: hero('fighter', 3), at: [2, 5] }, { key: 'guide', hero: hero('rogue', 1), character: 'character.guide', at: [5, 5], as: 'neutral' }, { key: 'foe', hero: hero('fighter', 3), at: [9, 5], side: 'monsters' },
    { key: 'clever', hero: { ...hero('rogue', 2), favored: { 'class.rogue': { skills: 2 } } }, at: [3, 5] },
  ] })
  const play = (experience: ExperienceSettings) => {
    const rules = rulesContent(loadDefinitions(), { name: 'game', definitions: [], experience })
    const prepared = prepare(yard, rules, { seed: 4 })
    return { rules, ids: prepared.ids, host: storyHost(rules), world: sceneWorld({ scene: yard, content: rules, ground: groundOf(yard, () => ({ blocks: 'none', x: 0, y: 0 })) }, prepared) }
  }
  const favors = ({ game }: { game: GameState }, ids: Record<string, string>) => Object.fromEntries(Object.entries(ids).map(([key, id]) => [key, game.creatures[id]!.favored ?? null]))
  const join = { do: 'join', with: { character: 'character.guide' } }
  const own = { 'class.rogue': { hp: 0, skills: 2 } }

  it('only whoever brings one has it, if the game says nothing', () => {
    const { host, world, ids } = play({})
    expect(favors(host.apply(world, join, null), ids)).toEqual({ brana: null, guide: null, foe: null, clever: own })
  })
  it('everybody has it from when they join, and enemies have not', () => {
    const { host, world, ids, rules } = play({ 'favored-class': 'hp' })
    expect(favors(world, ids)).toEqual({ brana: { 'class.fighter': { hp: 3, skills: 0 } }, guide: null, foe: null, clever: own })
    const after = host.apply(world, join, null)
    expect(favors(after, ids).guide).toEqual({ 'class.rogue': { hp: 1, skills: 0 } })
    const hp = (key: string) => look(after.game, rules, (w) => w.stat(ids[key]!, 'hp').total)
    expect(hp('brana') - hp('foe')).toBe(3)
  })
  it('an older save catches up when it is loaded, once', () => {
    const before = play({})
    const joined = before.host.apply(before.world, join, null)
    const { host, ids } = play({ 'favored-class': 'hp' })
    const loaded = host.load(before.host.save(joined))
    expect(favors(loaded, ids)).toEqual({ brana: { 'class.fighter': { hp: 3, skills: 0 } }, guide: { 'class.rogue': { hp: 1, skills: 0 } }, foe: null, clever: own })
    expect(host.load(host.save(loaded)).game.creatures).toEqual(loaded.game.creatures)
  })
})
