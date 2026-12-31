// Nights and companions as a player meets them: the window, the night, and what the story makes of it.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { change, type Content } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { parseAllDocuments } from 'yaml'
import { Session } from '../src/game/session.ts'
import { bookKey } from '../src/game/book.ts'
import { taleKey } from '../src/story/keys.ts'
import { Tale, type SavedTale, type TaleScreen } from '../src/story/tale.ts'

const ROAD = `
id: character.pell
summary: Would rather stay at the fire.
name: Pell
---
id: character.runa
summary: Waits at home and has something to say.
name: Runa
dialogue: dialogue.runa
---
id: state.nights
summary: How often the party has slept.
owner: world
kind: number
---
id: state.sworn
summary: Pell has sworn to come along.
owner: world
kind: flag
---
id: reaction.night
summary: Every night counts.
when: { happened: rested, with: { camp: fire } }
again: true
effects: [{ change: state.nights, by: 1 }]
---
id: contribution.sworn
summary: Pell keeps the word given.
when: { state: state.sworn }
preflight: { on: swap, with: character.pell, forbid: Pell has sworn to come along. }
---
id: dialogue.runa
summary: Says good evening.
voice: character.runa
start: [{ to: hello }]
nodes: [{ id: hello, text: Good evening., to: end }]
`
const definitions = loadDefinitions()
const content: Content = rulesContent(definitions)
const { footprint } = new Catalog(BASE_ASSETS)
function open(more: Record<string, unknown> = {}, text = ROAD, first: string | null = null, saved?: SavedTale, options: Partial<ConstructorParameters<typeof Tale>[0]> = {}) {
  const folder = { definitions: parseAllDocuments(text).map((d) => ({ data: d.toJS() })) }
  const story = openStory(content, folder)
  const scene = SceneSchema.parse({
    name: 'road', story: 'road', size: [30, 12], camps: [{ key: 'fire', name: 'The fire', at: [5, 5] }], creatures: [
      { key: 'brana', hero: hero('fighter', 3), name: 'Brana', at: [3, 5] }, { key: 'pell', character: 'character.pell', side: 'heroes', hero: hero('rogue', 3), name: 'Pell', at: [3, 7] },
      { key: 'runa', character: 'character.runa', side: 'heroes', hero: hero('cleric', 3), name: 'Runa', reserve: true, at: [7, 5] }, { key: 'ossi', hero: hero('wizard', 3), name: 'Ossi', reserve: true, at: [5, 8] },
    ], ...more,
  })
  const prepared = prepare(scene, content, { seed: 5 })
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: prepared.state } as never)
  const tale = new Tale({ story, scene, ids: prepared.ids, ground: groundOf(scene, footprint), content, session, screen, leader: () => (first === null ? null : prepared.ids[first]!), ...(saved ? { saved } : {}), changed: () => {}, random: () => 0.5, ...options })
  session.subscribe(() => tale.follow())
  return { tale, session, ids: prepared.ids }
}
async function while_(tale: Tale, work: Promise<unknown>) {
  let done = false
  void work.then(() => { done = true })
  for (let i = 0; i < 2000 && !done; i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() }
  expect(done).toBe(true)
}
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve() }
/** The book has the letters first, as in Table.tsx. */
const press = (tale: Tale, key: string) => bookKey({ tale, desk: { page: null, spells: { isThere: false }, preparing: { isThere: false } } as never }, key) || taleKey({} as never, tale, { key, code: '', repeat: false, shiftKey: false, target: null } as never)
const as = (tale: Tale, id: string) => tale.game.world.game.party.find((m) => m.creature === id)!.as
const value = (tale: Tale, id: string) => tale.game.story.values['world']?.[id]
function hurt({ tale, session }: ReturnType<typeof open>, id: string, damage: number) {
  tale.game = { ...tale.game, world: { ...tale.game.world, game: change(tale.game.world.game, content, (w) => { w.creature(id).damage = damage }).state } }
  session.put(tale.game.world.game)
}

describe('the company', () => {
  it('opens at the fire, and those at home are to be seen there', async () => {
    const { tale, ids } = open()
    await tale.start()
    expect(tale.places[ids['runa']!]).toBeDefined()
    const { at } = tale.camps[0]!
    expect(tale.hint()).toBeNull()
    tale.point(tale.hitAt(at))
    expect(tale.hint()?.title).toBe('The fire')
    await while_(tale, tale.click(tale.hitAt(at)))
    expect(tale.company).toBe(true)
    expect(tale.roaming).toBe(false)
    expect(tale.roster.map((c) => c.as)).toEqual(['active', 'active', 'reserve', 'reserve'])
    press(tale, 'escape')
    expect(tale.company).toBe(false)
    expect(tale.roaming).toBe(true)
  })
  it('talks to somebody at home who has something to say, and opens for somebody who has not', async () => {
    const { tale, ids } = open()
    await tale.start()
    expect(tale.aim(tale.hitAt(tale.middleOf(ids['runa']!)!))).toMatchObject({ do: 'talk', id: ids['runa'] })
    expect(tale.aim(tale.hitAt(tale.middleOf(ids['ossi']!)!))).toMatchObject({ do: 'company', name: 'Ossi' })
  })
  it('changes places, unless the story says no', async () => {
    const { tale, ids } = open()
    await tale.start()
    press(tale, 'n')
    expect(tale.company).toBe(true)
    tale.swap(ids['runa']!)
    await settle()
    expect(as(tale, ids['runa']!)).toBe('active')
    tale.swap(ids['runa']!)
    await settle()
    expect(as(tale, ids['runa']!)).toBe('reserve')
    tale.game = { ...tale.game, story: { ...tale.game.story, values: { ...tale.game.story.values, world: { ...tale.game.story.values['world'], 'state.sworn': true } } } }
    tale.swap(ids['pell']!)
    expect(as(tale, ids['pell']!)).toBe('active')
    expect(tale.complaint).toBe('Pell has sworn to come along.')
  })
  it('asks before, if the story wants it, and "no" changes nothing', async () => {
    const { tale, ids } = open({}, `${ROAD}\n---\nid: contribution.sure\nsummary: Asks first.\npreflight: { on: swap, with: character.runa, ask: { text: Runa?, no: Not her } }\n`)
    await tale.start()
    press(tale, 'n')
    tale.swap(ids['runa']!)
    expect(tale.asking?.question).toMatchObject({ text: 'Runa?', options: [{ text: 'Go on' }, { text: 'Not her' }] })
    expect(tale.company).toBe(false)
    press(tale, 'escape')
    await settle()
    expect([as(tale, ids['runa']!), tale.company, tale.asking]).toEqual(['reserve', true, null])
    tale.swap(ids['runa']!)
    await tale.answer('yes')
    await settle()
    expect([as(tale, ids['runa']!), tale.company]).toEqual(['active', true])
  })
  it('changes nobody away from a camp', async () => {
    const { tale, ids } = open({ camps: [{ key: 'fire', name: 'The fire', at: [25, 5] }] })
    await tale.start()
    press(tale, 'n')
    expect(tale.swapProblem).toBe('only at a camp: The fire')
    tale.swap(ids['runa']!)
    expect(as(tale, ids['runa']!)).toBe('reserve')
  })
})

describe('a night', () => {
  it('heals, is shown, and the story hears of every one', async () => {
    const game = open()
    const { tale, ids, session } = game
    await tale.start()
    hurt(game, ids['brana']!, 7)
    for (const nights of [1, 2]) {
      press(tale, 'n')
      tale.rest()
      expect(tale.company).toBe(false)
      expect(tale.roaming).toBe(false)
      expect(tale.night).toHaveLength(2)
      expect(tale.night!.find((m) => m.id === ids['brana'])!.healed).toBe(nights === 1 ? 7 : 0)
      expect(session.snapshot.state.creatures[ids['brana']!]!.damage).toBe(0)
      press(tale, 'enter')
      await settle()
      expect(tale.night).toBeNull()
      expect(tale.roaming).toBe(true)
      expect(value(tale, 'state.nights')).toBe(nights)
    }
  })
  it('changes nothing before the picture is dark, and nobody can do anything meanwhile', async () => {
    let dark = () => {}
    const game = open({}, undefined, undefined, undefined, { dream: () => new Promise<void>((done) => { dark = done }) })
    const { tale, ids } = game
    await tale.start()
    hurt(game, ids['brana']!, 7)
    press(tale, 'n')
    tale.rest()
    await settle()
    expect([tale.night, tale.busy, tale.roaming, value(tale, 'state.nights') ?? 0]).toEqual([null, true, false, 0])
    expect(tale.game.world.game.creatures[ids['brana']!]!.damage).toBe(7)
    dark()
    await settle()
    expect([tale.night?.length, tale.busy, value(tale, 'state.nights')]).toEqual([2, false, 1])
    expect(tale.game.world.game.creatures[ids['brana']!]!.damage).toBe(0)
    await tale.wake()
    expect([tale.roaming, value(tale, 'state.nights')]).toEqual([true, 1])
  })
  it('goes to the camp and back where a scene wants that', async () => {
    const { tale, ids } = open({ rest: 'camps', camps: [{ key: 'fire', name: 'The fire', at: [25, 5] }] })
    await tale.start()
    const before = { ...tale.places[ids['brana']!]! }
    press(tale, 'n')
    expect(tale.restProblem).toBe('only at a camp: The fire')
    expect(tale.mayVisit).toBe(true)
    tale.visit(true)
    expect(tale.visiting).toBe(true)
    expect(tale.places[ids['brana']!]!.x).toBeGreaterThan(20)
    expect(tale.restProblem).toBeNull()
    tale.rest()
    press(tale, ' ')
    await settle()
    press(tale, 'n')
    tale.visit(false)
    expect(tale.company).toBe(false)
    expect(tale.places[ids['brana']!]).toMatchObject({ x: before.x, y: before.y })
  })
})

const TALKERS = `${ROAD}---
id: character.ossi
summary: Has questions, all day long.
name: Ossi
---
id: state.seen-star
summary: The party has seen the falling star.
owner: world
kind: flag
---
id: state.star-gone
summary: Nobody speaks of the star any more.
owner: world
kind: flag
---
id: state.order
summary: How often somebody was heard out.
owner: world
kind: number
---
id: state.cooked
summary: There was something warm to eat.
owner: world
kind: flag
---
id: dialogue.star
summary: Pell has thought about the star.
voice: character.pell
wants-to-talk: { when: { state: state.seen-star }, until: { state: state.star-gone } }
start: [{ to: star }]
nodes: [{ id: star, text: Did you see it?, options: [{ id: "yes", text: "Yes.", summary: You saw the star., effects: [{ change: state.order, by: 1 }], to: end }] }]
---
id: dialogue.wish
summary: Runa has made a wish, and tells of it at the fire only.
voice: character.runa
wants-to-talk: { when: { state: state.seen-star }, only-at-rest: true }
start: [{ to: wish }]
nodes: [{ id: wish, text: I have made a wish., to: end }]
---
id: dialogue.dream
summary: Pell has slept badly.
voice: character.pell
wants-to-talk: { when: { state: state.nights, at-least: 1 }, at: morning, urgent: 5 }
start: [{ to: dream }]
nodes: [{ id: dream, text: I dreamt of it., to: end }]
`
const COOKING = `
---
id: reaction.supper
summary: Somebody cooks before the party sleeps.
when: { happened: rest-begins, with: { kind: night } }
effects: [{ start: dialogue.supper }]
---
id: dialogue.supper
summary: What goes into the pot.
start: [{ to: pot }]
nodes: [{ id: pot, text: The pot boils., options: [{ id: eat, text: Eat., summary: You ate., effects: [{ set: state.cooked, to: true }], to: end }, { id: up, text: Listen., summary: You heard something., effects: [{ do: stay-awake }], to: end }] }]
`
const set = (tale: Tale, id: string, value: unknown = true) => { expect(tale.change([{ set: id, to: value } as never])).toBeNull() }
const talking = (tale: Tale) => tale.talk?.at.dialogue ?? null
const say = async (tale: Tale, id?: string) => { const { options } = tale.talk!.view; await tale.choose(options.find((o) => o.id === id || o.id.startsWith(`${id}~`)) ?? options[0]!); await settle() }
const rest = async (tale: Tale) => { press(tale, 'n'); tale.rest(); await settle() }

const VILLAGE = `
---
{ id: state.sent, summary: The party has been sent to the mill., owner: world, kind: flag }
---
id: dialogue.runa-too
summary: Runa has a task.
voice: character.runa
speech-bubble: { until: { state: state.sent }, over: [character.runa, character.pell] }
start: [{ to: task }]
nodes: [{ id: task, text: Will you go?, options: [{ id: go, text: "Yes.", summary: You go., effects: [{ set: state.sent, to: true }], to: end }, { id: later, text: Later., leave: true }] }]
---
{ id: contribution.runa, summary: The task comes first., when: { state: state.sent, is: false }, preflight: { on: talk, with: character.runa, redirect: dialogue.runa-too } }
---
{ id: contribution.pell, summary: The task comes first., when: { state: state.sent, is: false }, preflight: { on: talk, with: character.pell, redirect: dialogue.runa-too } }
`
describe('speech bubbles', () => {
  it('are over whoever has something to say until it is settled, and nobody begins by themselves at a rest', async () => {
    const { tale, ids } = open({}, ROAD + VILLAGE)
    await tale.start()
    expect(tale.signs.map((it) => it.id)).toEqual([ids['runa'], ids['pell']])
    const pell = tale.hitAt(tale.middleOf(ids['pell']!)!)
    tale.point({ ...pell, actor: ids['pell']! })
    expect(tale.hint()?.lines).toEqual(['Wants to talk to you'])
    await while_(tale, tale.click({ ...pell, actor: ids['pell']! }))
    expect(talking(tale)).toBe('dialogue.runa-too')
    await say(tale, 'later')
    expect(tale.hasSign(ids['pell']!)).toBe(true)
    await rest(tale)
    expect(talking(tale)).toBeNull()
    await tale.wake()
    await while_(tale, tale.turnTo({ do: 'talk', id: ids['runa']!, character: 'character.runa' }))
    await say(tale, 'go')
    expect(tale.signs).toEqual([])
  })
})
describe('those who want to talk', () => {
  it('one speaks up before the sleep, and the others wait with a sign', async () => {
    const { tale, ids } = open({}, TALKERS)
    await tale.start()
    expect(tale.wanting).toEqual([])
    set(tale, 'state.seen-star')
    expect(tale.wanting.map((w) => [w.id, w.dialogue, w.beside])).toEqual([[ids['pell'], 'dialogue.star', true], [ids['runa'], 'dialogue.wish', true]])
    expect(tale.speakUp.map((w) => w.dialogue)).toEqual(['dialogue.star'])
    await rest(tale)
    expect(talking(tale)).toBe('dialogue.star')
    expect(tale.night).toBeNull()
    await say(tale)
    expect(tale.night).toHaveLength(2)
    // The night is counted once, and nobody speaks up a second time in the morning.
    await tale.wake()
    expect(value(tale, 'state.nights')).toBe(1)
    expect(tale.roaming).toBe(true)
    expect(tale.game.world.resting).toBeNull()
    expect(tale.wanting.map((w) => w.dialogue)).toEqual(['dialogue.dream', 'dialogue.wish'])
    // The next night it is the turn of Runa, and not of the dream, which belongs to a morning.
    await rest(tale)
    expect(talking(tale)).toBe('dialogue.wish')
  })
  it('somebody speaks up after the night if nobody has before it', async () => {
    const { tale } = open({}, TALKERS)
    await tale.start()
    set(tale, 'state.nights', 1)
    await rest(tale)
    expect(talking(tale)).toBeNull()
    expect(tale.night).toHaveLength(2)
    await tale.wake()
    expect(talking(tale)).toBe('dialogue.dream')
    await say(tale)
    expect(tale.roaming).toBe(true)
    expect(tale.game.world.resting).toBeNull()
  })
  it('is heard on the road with a press on them, unless it belongs to the fire', async () => {
    const { tale, ids } = open({}, TALKERS)
    await tale.start()
    set(tale, 'state.seen-star')
    const pell = tale.hitAt(tale.middleOf(ids['pell']!)!)
    tale.point({ ...pell, actor: ids['pell']! })
    expect(tale.hint()?.lines).toEqual(['Wants to talk to you'])
    expect(tale.targets()).toContain(ids['pell'])
    // Runa says good evening, and keeps the wish to herself.
    await while_(tale, tale.turnTo({ do: 'talk', id: ids['runa']!, character: 'character.runa' }))
    expect(talking(tale)).toBe('dialogue.runa')
    await say(tale)
    await while_(tale, tale.click({ ...pell, actor: ids['pell']! }))
    expect(talking(tale)).toBe('dialogue.star')
    await say(tale)
    expect(tale.wishOf(ids['pell']!)).toBeNull()
    expect(tale.night).toBeNull()
  })
  it('is heard from the page about the camp, without a night', async () => {
    const { tale } = open({}, TALKERS)
    await tale.start()
    set(tale, 'state.seen-star')
    press(tale, 'n')
    tale.hearOut('dialogue.wish')
    await settle()
    expect(tale.company).toBe(false)
    expect(talking(tale)).toBe('dialogue.wish')
    await say(tale)
    expect(tale.night).toBeNull()
    expect(tale.roaming).toBe(true)
  })
  it('somebody else listens if the one who goes first wants to talk', async () => {
    const { tale, ids } = open({}, TALKERS, 'pell')
    await tale.start()
    expect(tale.leader).toBe(ids['pell'])
    set(tale, 'state.seen-star')
    await rest(tale)
    expect(tale.talk?.speaker).toBe(ids['brana'])
  })
  it('those who are far away wait until the party is with them', async () => {
    const { tale, ids } = open({ camps: [{ key: 'fire', name: 'The fire', at: [25, 5] }], creatures: [
      { key: 'brana', hero: hero('fighter', 3), name: 'Brana', at: [3, 5] }, { key: 'pell', character: 'character.pell', side: 'heroes', hero: hero('rogue', 3), name: 'Pell', reserve: true, at: [25, 7] }, { key: 'runa', character: 'character.runa', side: 'heroes', hero: hero('cleric', 3), name: 'Runa', reserve: true, at: [24, 5] },
    ] }, TALKERS)
    await tale.start()
    set(tale, 'state.seen-star')
    expect(tale.wanting.map((w) => [w.id, w.beside])).toEqual([[ids['pell'], false], [ids['runa'], false]])
    await rest(tale)
    expect(talking(tale)).toBeNull()
    expect(tale.night).toHaveLength(1)
    await tale.wake()
    expect(tale.wanting.map((w) => w.dialogue)).toContain('dialogue.star')
  })
  it('wait for the player in a game that wants no scene by itself, and two speak up in one that wants two', async () => {
    const none = open({}, `${TALKERS}---\nid: settings\nscenes-at-rest: 0\n`).tale
    await none.start()
    set(none, 'state.seen-star')
    expect(none.speakUp).toEqual([])
    await rest(none)
    expect(none.night).toHaveLength(2)
    const { tale } = open({}, `${TALKERS}---\nid: settings\nscenes-at-rest: 2\n`)
    await tale.start()
    set(tale, 'state.seen-star')
    await rest(tale)
    expect(talking(tale)).toBe('dialogue.star')
    await say(tale)
    expect(talking(tale)).toBe('dialogue.wish')
    await say(tale)
    expect(tale.night).toHaveLength(2)
  })
})

describe('the beginning of a rest', () => {
  it('can open a dialogue, and it does not take the turn of those who want to talk', async () => {
    const { tale } = open({}, TALKERS + COOKING)
    await tale.start()
    set(tale, 'state.seen-star')
    await rest(tale)
    expect(talking(tale)).toBe('dialogue.supper')
    await say(tale, 'eat')
    expect(value(tale, 'state.cooked')).toBe(true)
    expect(talking(tale)).toBe('dialogue.star')
    await say(tale)
    expect(tale.night).toHaveLength(2)
  })
  it('can call the rest off', async () => {
    const { tale } = open({}, TALKERS + COOKING)
    await tale.start()
    set(tale, 'state.seen-star')
    await rest(tale)
    await say(tale, 'up')
    expect(tale.night).toBeNull()
    expect(tale.roaming).toBe(true)
    expect(tale.game.world.resting).toBeNull()
    expect(value(tale, 'state.nights') ?? 0).toBe(0)
    // Nothing is lost by it.
    expect(tale.wanting.map((w) => w.dialogue)).toContain('dialogue.star')
  })
  it('is over when a fight breaks out', async () => {
    const raid = `${TALKERS}---\nid: character.orc\nsummary: Has waited for the fire to burn low.\nname: Orc\n---\nid: reaction.raid\nsummary: The orc comes.\nwhen: { happened: rest-begins }\neffects: [{ hostile: character.orc }]\n`
    const { tale } = open({ creatures: [
      { key: 'brana', hero: hero('fighter', 3), name: 'Brana', at: [3, 5] }, { key: 'pell', character: 'character.pell', side: 'heroes', hero: hero('rogue', 3), name: 'Pell', at: [3, 7] },
      { key: 'orc', character: 'character.orc', monster: 'creature.orc', at: [28, 5] },
    ] }, raid)
    await tale.start()
    set(tale, 'state.seen-star')
    await rest(tale)
    expect(tale.fighting).toBe(true)
    expect(tale.night).toBeNull()
    expect(tale.game.world.resting).toBeNull()
    expect(tale.wanting.map((w) => w.dialogue)).toContain('dialogue.star')
  })
  it('goes on if what it starts cannot begin', async () => {
    const { tale } = open({}, `${TALKERS}---\n${COOKING.split('\n---\n')[1]!.replace('dialogue.supper', 'dialogue.nowhere')}`)
    await tale.start()
    await rest(tale)
    expect(tale.night).toHaveLength(2)
  })
  it('costs food, if the game wants it: the player says who eats, and that still counts after a talk in the evening', async () => {
    const it = open({}, `${TALKERS}---\nid: settings\nrations: item.trail-ration\n`)
    const { tale, ids } = it
    const [brana, pell] = [ids['brana']!, ids['pell']!]
    await tale.start()
    hurt(it, brana, 20)
    hurt(it, pell, 5)
    // Nothing to eat: nobody is told to sleep, and pressing on a name says why.
    expect([tale.supper!.have, tale.tired]).toEqual([0, false])
    tale.game = { ...tale.game, world: tale.story.host.give(tale.game.world, 'item.trail-ration', 1) }
    it.session.put(tale.game.world.game)
    expect(tale.tired).toBe(true)
    set(tale, 'state.seen-star')
    press(tale, 'n')
    expect(tale.supper!.people).toEqual([{ id: brana, eats: true }, { id: pell, eats: false }])
    tale.feed(pell)
    expect(tale.supper!.people).toEqual([{ id: brana, eats: false }, { id: pell, eats: true }])
    expect(tale.tonight.map((m) => [m.id, m.healed, m.hungry ?? false])).toEqual([[brana, 0, true], [pell, 5, false]])
    tale.rest()
    await settle()
    expect(talking(tale)).toBe('dialogue.star')
    await say(tale)
    expect(tale.night!.map((m) => [m.id, m.healed, m.hungry ?? false])).toEqual([[brana, 0, true], [pell, 5, false]])
    expect([tale.supper!.have, tale.game.world.game.creatures[brana]!.damage]).toEqual([0, 20])
  })
  it('goes on after a save in the middle of it', async () => {
    const first = open({}, TALKERS)
    await first.tale.start()
    set(first.tale, 'state.seen-star')
    await rest(first.tale)
    const saved = { story: first.tale.story.save(first.tale.game), fighting: false, calm: null }
    const { tale } = open({}, TALKERS, undefined, saved)
    await tale.start()
    await settle()
    expect(talking(tale)).toBe('dialogue.star')
    await say(tale)
    expect(tale.night).toHaveLength(2)
  })
})

describe('a night with somebody who comes', () => {
  const RAID = `${TALKERS}---\nid: settings\nnights: { risk: 1 }\nrations: item.trail-ration\n---\nid: state.woken\nsummary: How long the party has slept that night.\nowner: world\nkind: number\n---\nid: reaction.woken\nsummary: They remember it.\nwhen: { happened: raided }\nagain: true\neffects: [{ change: state.woken, by: 1 }]\n`
  const wild = { size: [60, 12], creatures: [
    { key: 'brana', hero: hero('fighter', 3), name: 'Brana', at: [30, 5] }, { key: 'pell', character: 'character.pell', side: 'heroes', hero: hero('rogue', 3), name: 'Pell', at: [30, 7] },
    { key: 'orc', monster: 'creature.orc', at: [57, 6], away: true },
  ], nights: [{ raiders: ['orc'] }] }
  it('is cut short: they read what they got back, and then they have to fight', async () => {
    const it = open(wild, RAID)
    const { tale, ids } = it
    await tale.start()
    tale.game = { ...tale.game, world: tale.story.host.give(tale.game.world, 'item.trail-ration', 2) }
    hurt(it, ids['brana']!, 16)
    expect(tale.nightHere).toMatchObject({ camp: null, risk: 1 })
    await rest(tale)
    const { hours } = tale.raid!
    expect(tale.night![0]).toMatchObject({ id: ids['brana'], healed: hours * 2 })
    expect([value(tale, 'state.woken'), value(tale, 'state.nights') ?? 0, tale.fighting]).toEqual([1, 0, false])
    expect(tale.game.world.places[ids['orc']!]).toBeDefined()
    await tale.wake()
    await settle()
    expect([tale.fighting, tale.raid, tale.game.world.resting]).toEqual([true, null, null])
    expect(Object.keys(it.session.real.state.encounter!.positions)).toContain(ids['orc'])
    // Nobody had breakfast.
    expect(tale.supper!.have).toBe(2)
  })
  it('goes on with the fight after a save on that page', async () => {
    const first = open(wild, RAID)
    await first.tale.start()
    await rest(first.tale)
    expect(first.tale.raid).not.toBeNull()
    const { tale } = open(wild, RAID, undefined, { story: first.tale.story.save(first.tale.game), fighting: false, calm: null })
    await tale.start()
    await settle()
    expect(tale.fighting).toBe(true)
  })
  it('names those who come once', async () => {
    const { tale } = open({ ...wild, creatures: [...wild.creatures, { key: 'orc-2', monster: 'creature.orc', at: [57, 8], away: true }], groups: [{ key: 'orcs', as: 'foe', members: ['orc', 'orc-2'] }], nights: [{ raiders: ['orcs'] }] }, RAID)
    await tale.start()
    await rest(tale)
    await tale.wake()
    await settle()
    expect(tale.begun!.sub).toBe('Orc (2)')
  })
  it('sends whoever is at home in such a country, and says where nobody has said how dangerous it is', async () => {
    const it = open({ ...wild, nights: [], tags: ['forest'], territories: [{ key: 'wood', danger: 3, shapes: [{ at: [55, 6], size: [10, 12] }] }] }, RAID)
    const { tale } = it
    await tale.start()
    await rest(tale)
    await tale.wake()
    await settle()
    const { state } = it.session.real
    const foes = Object.keys(state.encounter!.positions).map((id) => state.creatures[id]!).filter((c) => c.side === 'monsters')
    expect([tale.fighting, foes.length >= 2, foes.every((c) => ['creature.wolf', 'creature.goblin'].includes(c.definition!))]).toEqual([true, true, true])
    expect(it.session.snapshot.log.map((l) => l.text)).toContain('Nobody has said how dangerous it is here. The lowest danger beside it counts: 3.')
  })
  it('does not happen at a camp', async () => {
    const { tale } = open({ nights: [{ raiders: ['orc'] }], creatures: [{ key: 'brana', hero: hero('fighter', 3), name: 'Brana', at: [3, 5] }, { key: 'orc', monster: 'creature.orc', at: [28, 6], away: true }] }, RAID)
    await tale.start()
    await rest(tale)
    expect([tale.raid, tale.night!.length]).toEqual([null, 1])
  })
})
