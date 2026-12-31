// A spell that harms, cast before anybody fights: aiming it on the road, and what comes of it.
import { readFileSync } from 'node:fs'
import { groundOf, kit, openStory, prepare, SceneSchema, type Scene } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog } from '@fukuro/render'
import { addItem, change, currentActor, hopedDice } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { describe, expect, it } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { Session } from '../src/game/session.ts'
import { readScene } from '../src/scene-file.ts'
import { itemsOfStories, Library } from '../src/story/library.ts'
import { Tale, type TaleScreen } from '../src/story/tale.ts'

const definitions = loadDefinitions()
const folders = { tavern: { definitions: loadFolder(new URL('../../../stories/tavern', import.meta.url).pathname) } }
const content = rulesContent(definitions, itemsOfStories(folders, definitions))
const library = new Library(folders, content)
const read = readScene(readFileSync(new URL('../../../scenes/dry-cellar-tavern.yaml', import.meta.url), 'utf8'), content)
if (!read.ok) throw new Error(read.problem)
const tavern = read.scene
const { footprint, land } = new Catalog(BASE_ASSETS)
const SPELLS = ['magic-missile', 'fireball', 'web', 'sleep', 'summon-monster-1'] as const

async function open(scene: Scene, wizard: string) {
  const prepared = prepare(scene, content, { seed: 5 })
  const state = change(prepared.state, content, (w) => { for (const s of SPELLS) for (let i = 0; i < 2; i++) addItem(w, { item: `item.scroll-of-${s}` }, { at: 'carried', creature: prepared.ids[wizard]! }) }).state
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state } as never)
  const commander = new Commander(session)
  const desk = new Desk(commander)
  const tale = new Tale({ story: scene.story ? library.find(scene.story)! : openStory(content, { definitions: [] }), scene, ids: prepared.ids, ground: groundOf(scene, footprint, land), content, session, screen, leader: () => prepared.ids[wizard]!, changed: () => {}, random: () => 0.5 })
  tale.casts = (who, what, atOnce) => commander.expect(who, what, atOnce)
  tale.did = (who, what) => desk.did(who, what)
  desk.road = tale
  session.subscribe(() => tale.follow())
  await tale.start()
  const me = prepared.ids[wizard]!
  const scroll = (name: typeof SPELLS[number]) => kit(session.snapshot.state, content, me).find((a) => a.shortcut.kind === 'device' && a.shortcut.base === `item.scroll-of-${name}`)
  return { tale, session, commander, desk, me, ids: prepared.ids, scroll }
}
const settle = async () => { for (let i = 0; i < 200; i++) await Promise.resolve() }
const field = () => SceneSchema.parse({ name: 'T', size: [40, 16], creatures: [
  { key: 'wizard', hero: hero('wizard', 5), at: [4, 6] }, { key: 'orc', monster: 'creature.orc', at: [14, 6] }, { key: 'dog', monster: 'creature.dog', as: 'neutral', at: [6, 12] },
] })
type Game = Awaited<ReturnType<typeof open>>
const on = ({ tale }: Game, id: string) => tale.hitAt(tale.middleOf(id)!)

describe('a harmful spell on the road', () => {
  it('is aimed as in a fight: enemies are offered, and the die stands beside them', async () => {
    const game = await open(field(), 'wizard')
    const { tale, scroll, ids, me } = game
    expect(tale.begin(me, scroll('magic-missile')!)).toBeNull()
    expect([tale.aims, tale.isReady(scroll('magic-missile')!), tale.targets()]).toEqual([true, true, [ids['orc']]])
    tale.point(on(game, ids['orc']!))
    expect(tale.hint()!.title).toContain('Magic Missile')
    expect(tale.hint()!.lines.join()).toMatch(/Begins a fight\. They have noticed nothing/)
    // Whoever has done nothing can be meant, with a warning.
    tale.point(on(game, ids['dog']!))
    expect(tale.hint()!.warning).toMatch(/is no enemy of yours!$/)
    // The same thing once more, or Escape, puts it away, and nothing has been used up.
    tale.begin(me, scroll('magic-missile')!)
    expect(tale.strike).toBeNull()
    tale.begin(me, scroll('magic-missile')!)
    expect([tale.cancel(), tale.strike, tale.cancel()]).toEqual([true, null, false])
    expect([tale.fighting, scroll('magic-missile')!.left]).toEqual([false, 2])
  })
  it('strikes before anybody can do anything, if they have noticed nothing', async () => {
    const game = await open(field(), 'wizard')
    const { tale, session, scroll, ids, me, desk } = game
    tale.begin(me, scroll('magic-missile')!)
    void tale.click(on(game, ids['orc']!))
    expect(tale.fighting).toBe(true)
    await settle()
    const { state } = session.snapshot
    // 1d4 + 1 from a scroll of the first level.
    expect(state.creatures[ids['orc']!]!.damage).toBeGreaterThanOrEqual(2)
    expect(scroll('magic-missile')!.left).toBe(1)
    expect(desk.last?.name).toBe('Scroll of Magic Missile')
  })
  it('waits for the turn of its caster, if they are on their guard', async () => {
    const game = await open(field(), 'wizard')
    const { tale, session, commander, scroll, ids, me } = game
    tale.game = { ...tale.game, world: { ...tale.game.world, notices: { [ids['orc']!]: { [me]: { level: 'suspicious', at: tale.places[me]!, since: 0 } } } } }
    tale.begin(me, scroll('magic-missile')!)
    tale.point(on(game, ids['orc']!))
    expect(tale.hint()!.lines.join()).toMatch(/on their guard/)
    void tale.click(on(game, ids['orc']!))
    for (let i = 0; i < 20 && commander.actor !== me; i++) await settle()
    await settle()
    expect(session.snapshot.state.encounter!.surprise).toBe(false)
    expect(currentActor(session.snapshot.state.encounter!)).toBe(me)
    expect([commander.armed, scroll('magic-missile')!.left]).toEqual([{ kind: 'device', base: 'item.scroll-of-magic-missile' }, 2])
  })
  it('that takes a whole turn is ready in the first round after the surprise', async () => {
    const game = await open(field(), 'wizard')
    const { tale, session, commander, scroll, ids, me } = game
    tale.begin(me, scroll('sleep')!)
    void tale.click(on(game, ids['orc']!))
    await settle()
    expect([session.snapshot.state.encounter!.surprise, commander.actor, commander.armed, scroll('sleep')!.left]).toEqual([true, me, null, 2])
    void session.order({ type: 'end-turn', actor: me })
    for (let i = 0; i < 40 && !(commander.actor === me && !session.snapshot.state.encounter!.surprise); i++) await settle()
    await settle()
    expect(commander.armed).toEqual({ kind: 'device', base: 'item.scroll-of-sleep' })
  })
  it('that strikes nobody is over at once, and a web stays on the ground', async () => {
    const game = await open(field(), 'wizard')
    const { tale, scroll, me } = game
    tale.begin(me, scroll('web')!)
    expect(tale.aimsAtCorner()).toBe(true)
    const far = tale.hitAt({ x: 24, y: 6 })
    tale.point(far)
    expect([...tale.overlays().squares!.area!].length).toBe(44)
    expect(tale.hint()!.lines.join()).not.toMatch(/fight/)
    await tale.click(far)
    await settle()
    expect([tale.fighting, tale.strike, tale.roaming]).toEqual([false, null, true])
    expect(tale.overlays().ground!.map(({ look, squares }) => [look, squares.length])).toEqual([['web', 44]])
  })
  it('somebody who comes with a call stands there and walks along', async () => {
    const game = await open(field(), 'wizard')
    const { tale, scroll, me } = game
    tale.begin(me, scroll('summon-monster-1')!)
    await tale.click(tale.hitAt({ x: 6.5, y: 5.5 }))
    await settle()
    const beast = Object.values(tale.game.world.game.creatures).find((c) => c.link?.as === 'summon')!
    expect(tale.people).toContain(beast.id)
  })
  it('while it is aimed the world goes on, and the squares go with it', async () => {
    const game = await open(field(), 'wizard')
    const { tale, scroll, ids, me } = game
    tale.begin(me, scroll('magic-missile')!)
    const before = tale.strike!.commander.middleOf(ids['orc']!)
    tale.game = { ...tale.game, world: { ...tale.game.world, places: { ...tale.places, [ids['orc']!]: { ...tale.places[ids['orc']!]!, x: 18.5 } } } }
    for (let i = 0; i < 12; i++) tale.tick(0.1)
    expect([before!.x, tale.strike!.commander.middleOf(ids['orc']!)!.x]).toEqual([14.5, 18.5])
  })
  it('at somebody of the story is an attack on them, and there is no way back', async () => {
    const game = await open(tavern, 'iselin')
    const { tale, session, scroll, ids, me } = game
    tale.begin(me, scroll('magic-missile')!)
    expect(tale.targets()).toEqual([])
    tale.point(on(game, ids['odo']!))
    expect(tale.hint()!.lines.join()).toMatch(/There is no way back/)
    void tale.click(on(game, ids['odo']!))
    await settle()
    expect(tale.fighting).toBe(true)
    expect(session.snapshot.state.creatures[ids['odo']!]!.side).toBe('monsters')
    expect(scroll('magic-missile')!.left).toBe(1)
  })
})

describe('something peaceful on the road', () => {
  const wood = () => SceneSchema.parse({ name: 'T', size: [40, 16], terrain: ['forest'], creatures: [{ key: 'joren', hero: hero('ranger', 5), at: [4, 6] }, { key: 'wolf', monster: 'creature.wolf', at: [9, 6] }] })
  it.each([[true, 20], [false, 1]])('an animal is asked, and no fight begins: calm %s', async (calm, die) => {
    const game = await open(wood(), 'joren')
    const { tale, session, ids, me } = game
    const wolf = ids['wolf']!
    const ask = kit(session.snapshot.state, content, me).find((a) => a.shortcut.kind === 'action' && a.shortcut.action === 'action.wild-empathy')!
    expect(ask.problem).toBeNull()
    session.put({ ...tale.game.world.game, dice: hopedDice(tale.game.world.game.creatures[me]!.side, die) }, [])
    expect(tale.begin(me, ask)).toBeNull()
    void tale.click(on(game, wolf))
    await settle()
    const has = (feature: string) => Object.values(tale.game.world.game.instances).some((i) => i.bearer.id === wolf && i.feature === feature)
    expect([has('feature.trusting'), has('feature.not-impressed')]).toEqual([calm, !calm])
    expect(tale.fighting).toBe(false)
  })
})
