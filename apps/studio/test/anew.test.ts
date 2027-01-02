// Somebody learns everything anew in the middle of a game: a conversation leads there, the screen for heroes is used again, and the party pays at the end.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, moneyIn, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { BAG, look, progressOf, type CommandOf } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { againFor, orderAgain, peoplesAgain, sceneAgain } from '../src/game/anew.ts'
import { chaptersOf } from '../src/game/chapters.ts'
import { chosenIn, Making } from '../src/game/making.ts'
import { Session } from '../src/game/session.ts'
import { Tale, type TaleOptions, type TaleScreen } from '../src/story/tale.ts'

const content = loadRules()
const story = openStory(content, { definitions: [
  { id: 'character.teacher', summary: 'Knows everything, and says so.', name: 'Teacher', dialogue: 'dialogue.teacher' },
  { id: 'character.pal', summary: 'Comes along.', name: 'Pal' },
  { id: 'dialogue.teacher', summary: 'Teaches.', voice: 'character.teacher', start: [{ to: 'hello' }], nodes: [
    { id: 'hello', text: 'Again?', options: [{ id: 'yes', text: 'Again.', effects: [{ start: 'retrain', with: { gold: 30 } }], then: { done: 'after', left: 'pity' } }, { id: 'all', text: 'All of it.', effects: [{ start: 'retrain', with: { gold: 30, everything: true } }], then: { done: 'after', left: 'pity' } }, { id: 'pal', text: 'Not me.', effects: [{ do: 'join', with: { character: 'character.pal' } }, { start: 'retrain', with: { who: 'character.pal', everything: true, 'new-gear': true } }], then: { done: 'after', left: 'pity' } }, { id: 'bye', text: 'No.', leave: true }] },
    { id: 'after', text: 'Better.', to: 'end' }, { id: 'pity', text: 'A pity.', to: 'end' },
  ] },
].map((data) => ({ data })) })
const { footprint } = new Catalog(BASE_ASSETS)
const looks = { skin: '#123456', style: 'bun', outfit: 'robe' }
function open(money: number, again?: TaleOptions['again'], chosen?: object, { leads, ...more }: { leads?: string; settings?: object } = {}) {
  const scene = SceneSchema.parse({ name: 'school', story: 'school', ...(more ?? {}), size: [12, 10], creatures: [
    { key: 'mira', hero: { ...hero('fighter', 3, 'Mira'), background: 'background.fisher', pronoun: 'she', looks }, at: [2, 5], money, ...(chosen ? { chosen } : {}) },
    { key: 'teacher', character: 'character.teacher', hero: hero('wizard', 1), side: 'bystanders', at: [4, 5] },
    { key: 'pal', character: 'character.pal', hero: hero('fighter', 1, 'Pal'), side: 'bystanders', at: [6, 5] },
  ] })
  const prepared = prepare(scene, content, { seed: 5 })
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: prepared.state } as never)
  const tale = new Tale({ story, scene, ids: prepared.ids, ground: groundOf(scene, footprint), content, session, screen, leader: () => prepared.ids[leads ?? 'mira']!, changed: () => {}, random: () => 0.5, ...(again ? { again } : {}) })
  return { tale, scene, id: prepared.ids['mira']!, teacher: prepared.ids['teacher']! }
}
const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve() }
async function ask({ tale, teacher }: ReturnType<typeof open>, option = 0) {
  await tale.start()
  const work = tale.click(tale.hitAt(tale.middleOf(teacher)!))
  for (let i = 0; i < 400 && !tale.talk; i++) { tale.tick(0.1); await settle() }
  await work
  await tale.choose(tale.talk!.view.options[option]!)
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
describe('a teacher who teaches everything', () => {
  const PEOPLES = { peoples: ['human', 'dwarf'] }
  const whole = (game = open(40, undefined, PEOPLES)) => {
    const ends: (CommandOf<'retrain'> | null)[] = []
    const { game: state } = game.tale.game.world
    const making = new Making(sceneAgain(game.scene, state, game.id, { x: 2.5, y: 5.5 }, null, peoplesAgain(game.scene, [])), { content, changed: () => {}, done: (made) => { ends.push(made && orderAgain(game.id, chosenIn(made)!.hero!, true)) }, again: againFor(state, content, game.id, 0, true) })
    return { game, making, ends }
  }
  it('leaves open who they are, and it is what it was until somebody says otherwise', () => {
    const { making } = whole()
    const who = chaptersOf(making).filter((it) => it.group === 'Who I am')
    expect(who.map((it) => [it.id, it.value, it.left])).toEqual([['species', 'Human', 0], ['sex', 'Woman', 0], ['looks', 'Chosen', 0], ['background', 'Fisher', 0], ['stands', expect.any(String), 0], ['name', 'Mira', 0]])
    expect(making.peoples.map((it) => it.name)).toEqual(['Human', 'Dwarf'])
  })
  it('the species are those of the teacher, or of the scene, and always what they are already', () => {
    const game = open(40, undefined, PEOPLES)
    expect([peoplesAgain(game.scene, []), peoplesAgain(game.scene, ['elf']), peoplesAgain(open(40).scene, [])]).toEqual([['human', 'dwarf'], ['elf'], []])
    const { game: state } = game.tale.game.world
    expect(chosenIn(sceneAgain(game.scene, state, game.id, { x: 2, y: 5 }, null, ['elf']))!.chosen).toEqual({ peoples: ['elf', 'human'] })
  })
  it('whoever changes nothing about themselves is who they were, with their own things', () => {
    const { making, ends, game } = whole()
    making.kind('hero-kind.fighter')
    making.fate(dice())
    expect(making.wrong).toBeNull()
    making.begin()
    expect(ends[0]!.person).toMatchObject({ name: 'Mira', ancestry: 'ancestry.human', background: 'background.fisher', pronoun: 'she', looks })
    const worn = Object.values(game.tale.game.world.game.items).filter((it) => it.where.at === 'worn' && it.where.creature === game.id).map((it) => it.base)
    expect(making.scene.creatures[0]!.hero!.equipment!.map((it) => it.item).sort()).toEqual(worn.sort())
  })
  const reborn = () => { const game: ReturnType<typeof open> = open(40, async (_who, teaches) => { expect(teaches).toEqual({ gold: 30, everything: true, peoples: [] }); const { making, ends } = whole(game); making.people('ancestry.dwarf'); making.figure('figure.person-man'); making.kind('hero-kind.cleric'); making.set({ name: 'Borin' }); making.fate(dice()); making.begin(); return ends[0]! }, PEOPLES); return game }
  it('lets somebody get up as somebody else, and the story hears of it', async () => {
    const game = reborn()
    await ask(game, 1)
    expect(game.tale.game.world.game.creatures[game.id]).toMatchObject({ name: 'Borin', ancestry: 'ancestry.dwarf', pronoun: 'he', progressions: [{ id: 'class.cleric', level: 1 }] })
    expect(game.tale.game.story.log.filter((it) => it.type === 'reborn')).toMatchObject([{ from: 'human', to: 'dwarf', was: 'she' }])
  })
  it('says nothing of a new species to the story if it is the old one', async () => {
    const game: ReturnType<typeof open> = open(40, async () => { const { making, ends } = whole(game); making.kind('hero-kind.wizard'); making.fate(dice()); making.begin(); return ends[0]! }, PEOPLES)
    await ask(game, 1)
    expect(game.tale.game.story.log.filter((it) => it.type === 'reborn')).toEqual([])
  })
})
describe('somebody who joins', () => {
  it('can learn something else at once, stays who they are, and gets the things for it', async () => {
    const asks: unknown[] = []
    const game: ReturnType<typeof open> = open(40, async (who, teaches) => {
      asks.push(who, teaches)
      const { game: state } = game.tale.game.world
      const ends: (CommandOf<'retrain'> | null)[] = []
      const old = againFor(state, content, who, 0, false, true)
      const making = new Making(sceneAgain(game.scene, state, who, { x: 6.5, y: 5.5 }), { content, changed: () => {}, done: (made) => { ends.push(made && orderAgain(who, chosenIn(made)!.hero!, false, true)) }, again: old })
      const wears = () => making.scene.creatures[0]!.hero!.equipment!.map((it) => it.item)
      // Until a class is chosen they stand there as they came.
      expect(wears()).toEqual(old.equipment.map((it) => it.item))
      making.kind('hero-kind.ranger')
      expect(wears()).toContain('item.longbow')
      making.fate(dice()); making.begin()
      return ends[0]!
    })
    await ask(game, 2)
    const pal = game.tale.creatureOf('character.pal')!
    // "everything" is for the main character alone.
    expect(asks).toEqual([pal, { gold: 0, everything: false, peoples: [], newGear: true }])
    const { creatures, items } = game.tale.game.world.game
    expect(creatures[pal]).toMatchObject({ name: 'Pal', progressions: [{ id: 'class.ranger', level: 1 }] })
    expect(creatures[game.id]!.progressions[0]!.id).toBe('class.fighter')
    const worn = Object.values(items).filter((it) => it.where.at === 'worn' && it.where.creature === pal).map((it) => it.base)
    expect(worn).toContain('item.longbow')
    expect(worn).not.toContain('item.greatsword')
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
