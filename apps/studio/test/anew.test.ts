// Somebody learns everything anew in the middle of a game: a conversation leads there, the screen for heroes is used again, and the party pays at the end.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, moneyIn, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { BAG, look, progressOf, type CommandOf } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { againFor, orderAgain, sceneAgain } from '../src/game/anew.ts'
import { chaptersOf } from '../src/game/chapters.ts'
import { chosenIn, Making } from '../src/game/making.ts'
import { Session } from '../src/game/session.ts'
import { Tale, type TaleOptions, type TaleScreen } from '../src/story/tale.ts'

const content = loadRules()
const story = openStory(content, { definitions: [
  { id: 'character.teacher', summary: 'Knows everything, and says so.', name: 'Teacher', dialogue: 'dialogue.teacher' },
  { id: 'dialogue.teacher', summary: 'Teaches.', voice: 'character.teacher', start: [{ to: 'hello' }], nodes: [
    { id: 'hello', text: 'Again?', options: [{ id: 'yes', text: 'Again.', effects: [{ start: 'retrain', with: { gold: 30 } }], then: { done: 'after', left: 'pity' } }, { id: 'bye', text: 'No.', leave: true }] },
    { id: 'after', text: 'Better.', to: 'end' }, { id: 'pity', text: 'A pity.', to: 'end' },
  ] },
].map((data) => ({ data })) })
const { footprint } = new Catalog(BASE_ASSETS)
const looks = { skin: '#123456', style: 'bun', outfit: 'robe' }
function open(money: number, again?: TaleOptions['again']) {
  const scene = SceneSchema.parse({ name: 'school', story: 'school', size: [12, 10], creatures: [
    { key: 'mira', hero: { ...hero('fighter', 3, 'Mira'), background: 'background.fisher', pronoun: 'she', looks }, at: [2, 5], money },
    { key: 'teacher', character: 'character.teacher', hero: hero('wizard', 1), side: 'bystanders', at: [4, 5] },
  ] })
  const prepared = prepare(scene, content, { seed: 5 })
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: prepared.state } as never)
  const tale = new Tale({ story, scene, ids: prepared.ids, ground: groundOf(scene, footprint), content, session, screen, leader: () => prepared.ids['mira']!, changed: () => {}, random: () => 0.5, ...(again ? { again } : {}) })
  return { tale, scene, id: prepared.ids['mira']!, teacher: prepared.ids['teacher']! }
}
const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve() }
async function ask({ tale, teacher }: ReturnType<typeof open>) {
  await tale.start()
  const work = tale.click(tale.hitAt(tale.middleOf(teacher)!))
  for (let i = 0; i < 400 && !tale.talk; i++) { tale.tick(0.1); await settle() }
  await work
  await tale.choose(tale.talk!.view.options[0]!)
  await settle()
}
function again(game: ReturnType<typeof open>) {
  const ends: (CommandOf<'retrain'> | null)[] = []
  const { game: state } = game.tale.game.world
  const making = new Making(sceneAgain(game.scene, state, game.id, { x: 2.5, y: 5.5 }), { content, changed: () => {}, done: (made) => { ends.push(made && orderAgain(game.id, chosenIn(made)!.hero!)) }, again: againFor(state, content, game.id, 30) })
  return { making, ends }
}
const dice = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

describe('the screen for somebody who learns anew', () => {
  it('knows who they are, and nothing of what they can do', () => {
    const { making } = again(open(40))
    expect(chaptersOf(making).map((it) => [it.id, it.value])).toEqual([['class', null], ['archetype', null], ['scores', null], ['skills', null], ['feats', null]])
    expect([making.choice.name, making.choice.background, making.stage, making.untouched, making.again!.level]).toEqual(['Mira', 'background.fisher', 'person', true, 3])
  })
  it('leaves looks and things alone, whatever the class usually wears', () => {
    const game = open(40)
    const { making } = again(game)
    making.kind('hero-kind.wizard')
    const mira = making.scene.creatures[0]!.hero!
    expect(mira.looks).toEqual(looks)
    const worn = Object.values(game.tale.game.world.game.items).filter((it) => it.where.at === 'worn' && it.where.creature === game.id).map((it) => it.base)
    expect(mira.equipment!.map((it) => it.item).sort()).toEqual(worn.sort())
    expect(worn.length).toBeGreaterThan(1)
  })
  it('gives an order that the rules take', () => {
    const { making, ends } = again(open(40))
    making.kind('hero-kind.wizard')
    making.begin()
    expect(ends).toEqual([])
    making.fate(dice())
    expect(making.wrong).toBeNull()
    making.begin()
    expect(ends).toMatchObject([{ type: 'retrain', into: 'class.wizard' }])
  })
})
describe('a teacher', () => {
  const learn = (game: () => ReturnType<typeof open>) => async () => { const { making, ends } = again(game()); making.kind('hero-kind.wizard'); making.fate(dice()); making.begin(); return ends[0]! }
  it('takes the money once it is done, and the conversation goes on', async () => {
    const game: ReturnType<typeof open> = open(40, learn(() => game))
    await ask(game)
    const { tale, id } = game
    expect(moneyIn(tale.game.world, BAG)).toBe(1000)
    expect(tale.game.world.game.creatures[id]).toMatchObject({ name: 'Mira', background: 'background.fisher', progressions: [{ id: 'class.wizard', level: 1 }] })
    expect(look(tale.game.world.game, content, (w) => progressOf(w, id))).toMatchObject({ level: 1, ready: 2 })
    expect(tale.lines.at(-1)!.text).toBe('Better.')
  })
  it('takes nothing from whoever leaves', async () => {
    const game = open(40, async () => null)
    await ask(game)
    expect(moneyIn(game.tale.game.world, BAG)).toBe(4000)
    expect(game.tale.game.world.game.creatures[game.id]!.progressions[0]!.level).toBe(3)
    expect(game.tale.lines.at(-1)!.text).toBe('A pity.')
  })
  it('does not even begin if the party cannot pay', async () => {
    let asked = 0
    const game = open(20, async () => { asked++; return null })
    await ask(game)
    expect([asked, game.tale.complaint, game.tale.lines.at(-1)!.text]).toEqual([0, 'That costs 30 gold, and the party has 20.', 'A pity.'])
  })
})
