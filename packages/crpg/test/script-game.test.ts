// What scripts can ask: the rules as they are, the story as it was at the end of its last commit.
import { describe, expect, it } from 'vitest'
import { addItem, look, change, whyNot, type World } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { aroundOf, gameOf, openStory, storyItems, withAround, type ScriptGame, type StoryWorld } from '../src/index.ts'
import { casts, rules } from '../examples/tollgate/host.ts'

const definitions = loadFolder(new URL('../examples/tollgate', import.meta.url).pathname).filter((d) => (d.data as { id: string }).id !== 'settings')
const asking = rulesContent(loadDefinitions(), storyItems(definitions, loadRules()), { name: 'scripts', definitions: [], outside: true })
const story = openStory(asking, { definitions })
const begun = story.start({ ...casts.smooth, scene: 'toll', begins: 20 }, { seed: 1 }).game
const ask = <T>(world: StoryWorld, read: (game: ScriptGame, w: World) => T, who: string | null = null): T => look(world.game, asking, (w) => read(gameOf(w, who), w))
const tell = (game: typeof begun, ...effects: object[]) => story.report(game, { world: game.world, events: [], effects: effects as never[] }).game

describe('the game as scripts see it', () => {
  it('answers with every condition of the stories, and with values', () => {
    expect(ask(begun.world, (g) => [g.test({ state: 'state.bridge-open' }), g.state('state.bridge-open'), g.quest('quest.cross-the-river'), g.fate('character.warden'), g.scene])).toEqual([false, false, 'active', 'alive', 'toll'])
    const open = tell(begun, { set: 'state.bridge-open', to: true }, { give: 'item.sealed-letter', count: 1 })
    expect(ask(open.world, (g) => [g.test({ all: [{ state: 'state.bridge-open' }, { held: 'item.sealed-letter' }] }), g.count('item.sealed-letter'), g.name('item.sealed-letter')])).toEqual([true, 1, 'Sealed letter'])
    expect(ask(open.world, (g) => g.happened('gained', { item: 'item.sealed-letter' }).length)).toBe(1)
    // What has been told before stays as it was.
    expect(ask(begun.world, (g) => g.state('state.bridge-open'))).toBe(false)
    expect(() => ask(begun.world, (g) => g.state('state.nowhere'))).toThrow('state.nowhere')
  })
  it('answers what somebody feels about somebody else, and on which step', () => {
    const liking = { id: 'state.liking', summary: 'Liking.', owner: 'pair', kind: 'number', range: [0, 9], steps: [{ id: 'friend', name: 'Friend', from: 5, until: 3 }] }
    const felt = openStory(asking, { definitions: [...definitions, { data: liking }] })
    const start = felt.start({ ...casts.smooth, scene: 'toll', begins: 20 }, { seed: 1 }).game
    const after = felt.report(start, { world: start.world, events: [], effects: [{ change: 'state.liking', of: 'character.warden', toward: 'main', by: 6 }] }).game
    const rogue = begun.world.game.party[0]!.creature
    expect(ask(after.world, (g) => [g.state('state.liking', 'character.warden', rogue), g.steps('state.liking', 'character.warden', 'main'), g.steps('state.liking', 'main', 'character.warden')])).toEqual([6, ['friend'], []])
  })
  it('knows people by their id in the rules and by their name in the story', () => {
    const [rogue, cleric] = begun.world.game.party.map((m) => m.creature)
    expect(ask(begun.world, (g) => [g.fact('level'), g.fact('class', cleric), g.party])).toEqual([3, ['cleric'], { main: rogue, present: [rogue, cleric], reserve: [] }])
    expect(ask(begun.world, (g) => [g.name(rogue!), g.name('character.warden')])).toEqual([begun.world.game.creatures[rogue!]!.name, 'The warden'])
    // "speaker" is whoever the script works for.
    expect(ask(begun.world, (g) => g.test({ fact: 'class', of: 'speaker', includes: 'cleric' } as never), cleric)).toBe(true)
    expect(ask(begun.world, (g) => g.test({ fact: 'class', of: 'speaker', includes: 'cleric' } as never), rogue)).toBe(false)
  })
  it('sees the rules as they are in the middle of a command, and the story as it was before', () => {
    const { result } = change(begun.world.game, asking, (w) => { for (let i = 0; i < 3; i++) addItem(w, { item: 'item.dagger' }, { at: 'in', container: 'chest:oak' }); w.state.clock += 600; const g = gameOf(w); return [g.things('chest:oak').map((s) => [s.name, s.count]), g.time] })
    // 600 rounds of six seconds are an hour, and the scene began at eight in the evening.
    expect(result).toEqual([[['Dagger', 3]], { seconds: 3600, day: 1, hour: 21 }])
  })
  it('shows nobody the dice, whatever they ask', () => {
    const { game } = begun.world
    const seen = ask({ ...begun.world, game: { ...game, arranged: { natural: 20, side: 'heroes', keep: false } } }, (g) => g.look('all of it', (w) => w.state as never)) as unknown as typeof game
    expect([seen.dice, seen.arranged]).not.toContainEqual(game.dice)
    expect(seen.arranged).toBeUndefined()
    expect(seen.party).toEqual(game.party)
  })
  it('has no story in a simulated fight: nothing is met, and every value is null', () => {
    expect(ask(casts.smooth, (g) => [g.test({ state: 'state.bridge-open' }), g.state('state.bridge-open'), g.happened('gained'), g.quest('quest.cross-the-river'), g.count('item.dagger') >= 0, g.time.hour])).toEqual([false, null, [], 'unknown', true, 12])
  })
  it('goes along to another thread as plain data, and comes back after loading', () => {
    const sent = structuredClone({ state: begun.world.game, around: aroundOf(begun.world.game) })
    expect(aroundOf(sent.state)).toBeNull()
    expect(ask({ ...begun.world, game: withAround(sent.state, sent.around, story) }, (g) => g.quest('quest.cross-the-river'))).toBe('active')
    const loaded = story.load(story.save(begun)).game
    expect(ask(loaded.world, (g) => [g.quest('quest.cross-the-river'), g.time.hour])).toEqual(['active', 20])
  })
  it('costs games without scripts nothing: nobody hands them the story', () => {
    const plain = openStory(rules, { definitions })
    expect(aroundOf(plain.start(casts.smooth, { seed: 1 }).game.world.game)).toBeNull()
    expect(whyNot(begun.world.game, { type: 'rest' } as never, asking)).toBe(whyNot(casts.smooth.game, { type: 'rest' } as never, asking))
  })
})
