// A spell that harms, cast before anybody fights: aiming it on the road, and what comes of it.
import { readFileSync } from 'node:fs'
import { groundOf, kit, openStory, prepare, SceneSchema, type Scene } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog } from '@fukuro/render'
import { addItem, change, currentActor, hopedDice } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { describe, expect, it, vi } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { Session } from '../src/game/session.ts'
import { readScene } from '../src/scene-file.ts'
import { itemsOfStories, Library } from '../src/story/library.ts'
import { Tale, type TaleScreen } from '../src/story/tale.ts'

/** As a game could have it: Cleave is a button of its own that is aimed, and no switch. */
const definitions = loadDefinitions().map((it) => { const data = it.data as { id: string }; return data.id === 'feature.cleave' ? { ...it, data: { ...data, actions: ['action.cleaving-blow'] } } : it })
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
  tale.casts = (who, what, atOnce, at) => commander.expect(who, what, atOnce, at)
  const said: string[] = []
  tale.strikes = (who, at, what) => commander.strike(who, at, (why) => said.push(why), what)
  tale.did = (who, what) => desk.did(who, what)
  desk.road = tale
  session.subscribe(() => tale.follow())
  await tale.start()
  const me = prepared.ids[wizard]!
  const scroll = (name: typeof SPELLS[number]) => kit(session.snapshot.state, content, me).find((a) => a.shortcut.kind === 'device' && a.shortcut.base === `item.scroll-of-${name}`)
  return { tale, session, commander, desk, me, ids: prepared.ids, scroll, said }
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

describe('a blow on the road', () => {
  /** The fighter stands so many squares away from the orc, who looks the other way. */
  const yard = (squares: number, orc = {}) => SceneSchema.parse({ name: 'T', size: [40, 16], creatures: [
    { key: 'brana', hero: hero('fighter', 3), at: [14 - squares, 6] }, { key: 'orc', monster: 'creature.orc', at: [14, 6], ...orc }, { key: 'dog', monster: 'creature.dog', as: 'neutral', at: [6, 12] },
  ] })
  async function ready(squares: number, name: string) {
    const game = await open(yard(squares), 'brana')
    const orders: { type: string; actor?: string }[] = []
    const order = game.session.order.bind(game.session)
    game.session.order = (command) => { orders.push(command as never); return order(command) }
    const skill = () => kit(game.tale.game.world.game, content, game.me).find((a) => a.name === name)!
    const strike = async () => { void game.tale.click(on(game, game.ids['orc']!)); await settle() }
    return { ...game, game, skill, strike, own: () => orders.filter((o) => o.actor === game.me).map((o) => o.type) }
  }
  it.each(['Greatsword', 'Charge', 'Trip', 'Disarm', 'Bull rush', 'Cleave'])('%s is chosen first and then aimed: enemies are offered', async (name) => {
    const { game, tale, me, ids, skill } = await ready(name === 'Charge' ? 4 : 1, name)
    expect(tale.begin(me, skill())).toBeNull()
    expect([tale.aims, tale.isReady(skill()), tale.targets(), tale.strike!.commander.aimsFirst()?.x]).toEqual([true, true, [ids['orc']], 14.5])
    expect(tale.nobodyFor(me, skill())).toBeNull()
    expect(tale.hint()!.title).toBe(`${name}: at whom?`)
    tale.point(on(game, ids['orc']!))
    expect(tale.aim(tale.hit)).toEqual({ do: 'attack', id: ids['orc'], character: null })
    // Nobody can say in one number how likely a blow is that goes on to the next.
    expect([tale.hint()!.problem, typeof tale.hint()!.chance]).toEqual([undefined, name === 'Cleave' ? 'undefined' : 'number'])
    // The same thing once more, or Escape, puts it away.
    tale.begin(me, skill())
    expect([tale.aims, tale.armed]).toEqual([false, false])
    tale.begin(me, skill())
    expect([tale.cancel(), tale.aims, tale.armed, tale.fighting]).toEqual([true, false, false, false])
  })
  it.each([['Trip', 'trip'], ['Disarm', 'disarm'], ['Bull rush', 'bull-rush'], ['Cleave', 'use'], ['Greatsword', 'attack']])('%s falls at once on whoever has noticed nothing', async (name, type) => {
    const { tale, me, skill, strike, own, desk, said } = await ready(1, name)
    tale.begin(me, skill())
    await strike()
    expect([tale.fighting, own()[0], said, desk.last?.name]).toEqual([true, type, [], name])
  })
  it('a charge runs there with the one action', async () => {
    const { tale, me, skill, strike, own } = await ready(5, 'Charge')
    tale.begin(me, skill())
    await strike()
    expect(own()[0]).toBe('charge')
  })
  // In a round of surprise one charges as far as the speed, here 30 feet, and twice as far with a whole turn.
  it.each([[9, 'Charge', /^too far to charge: 40 feet, and 30 are possible$/], [8, 'Charge', /^too far to charge: 35 feet, and 30 are possible$/], [6, 'Trip', /^out of reach with that one action$/], [6, 'Cleave', /^out of reach/], [9, 'Full attack', /^too far|^out of reach/]])('from %i squares away it is off: %s. It, says why, and begins no fight', async (squares, name, why) => {
    const scene = yard(squares)
    const game = await open(name === 'Full attack' ? { ...scene, creatures: scene.creatures.map((c) => (c.key === 'brana' ? { ...c, hero: hero('fighter', 6) } : c)) } as Scene : scene, 'brana')
    const { tale, desk, me, ids, said } = game
    const skill = kit(tale.game.world.game, content, me).find((a) => a.name === name)!
    expect(tale.nobodyFor(me, skill)).toMatch(why)
    const cell = desk.cells(me).find((c) => c?.all.some((a) => a.key === skill.key))
    if (name === 'Charge') expect(cell!.front.nobody).toMatch(why)
    // Whoever takes it all the same reads why at the enemy.
    tale.begin(me, skill)
    expect(tale.targets()).toEqual([ids['orc']])
    tale.point(on(game, ids['orc']!))
    expect(tale.hint()!.problem).toMatch(why)
    await tale.click(on(game, ids['orc']!))
    await settle()
    expect([tale.fighting, said, tale.strike?.ability.name]).toEqual([false, [], name])
  })
  it('a charge lights up as soon as it is near enough, and only the enemies it reaches are offered', async () => {
    const scene = yard(9)
    const two = { ...scene, creatures: [...scene.creatures, ...yard(9).creatures.filter((c) => c.key === 'orc').map((c) => ({ ...c, key: 'far', at: [24, 6] as [number, number] }))] }
    const { tale, me, ids } = await open(two, 'brana')
    const charge = kit(tale.game.world.game, content, me).find((a) => a.name === 'Charge')!
    expect(tale.nobodyFor(me, charge)).not.toBeNull()
    const { world } = tale.game
    tale.game = { ...tale.game, world: { ...world, beat: world.beat + 50, places: { ...world.places, [me]: { ...world.places[me]!, x: world.places[me]!.x + 2 } } } }
    expect(tale.nobodyFor(me, charge)).toBeNull()
    tale.begin(me, charge)
    expect(tale.targets()).toEqual([ids['orc']])
  })
  it('against enemies on their guard a charge goes as far as in a whole turn', async () => {
    const { tale, ids, me, skill } = await ready(10, 'Charge')
    tale.game = { ...tale.game, world: { ...tale.game.world, notices: { [ids['orc']!]: { [me]: { level: 'suspicious', at: tale.places[me]!, since: 0 } } } } }
    expect(tale.nobodyFor(me, skill())).toBeNull()
  })
  it('without an enemy in sight the blows are off, but not the plain attack', async () => {
    const scene = yard(6)
    const { tale, me } = await open({ ...scene, creatures: scene.creatures.filter((c) => c.key !== 'orc') }, 'brana')
    const of = (name: string) => tale.nobodyFor(me, kit(tale.game.world.game, content, me).find((a) => a.name === name)!)
    expect([of('Charge'), of('Trip'), of('Greatsword')]).toEqual(['no enemy in sight', 'no enemy in sight', null])
  })
  it.each(['Greatsword', 'Trip', 'Charge', 'Cleave'])('nobody is offered behind a wall: %s', async (name) => {
    const game = await open(yard(9), 'brana')
    const { tale, me, ids } = game
    const strike = kit(tale.game.world.game, content, me).find((a) => a.name === name)!
    tale.begin(me, strike)
    const { state } = tale.strike!.snapshot
    const walls = Array.from({ length: 16 }, (_, y) => `10,${y}`)
    tale.strike!.snapshot = { ...tale.strike!.snapshot, state: { ...state, encounter: { ...state.encounter!, map: { ...state.encounter!.map, walls } } } }
    tale.strike!.commander.arm(null)
    expect(tale.strike!.commander.use(strike.shortcut)).toBeNull()
    expect(tale.targets()).not.toContain(ids['orc'])
  })
  it('a plain attack may begin a fight from afar: the card says so before', async () => {
    const { game, tale, me, ids, skill, strike } = await ready(9, 'Greatsword')
    tale.begin(me, skill())
    tale.point(on(game, ids['orc']!))
    expect(tale.hint()!.lines.join()).toMatch(/Too far for that one action/)
    expect(tale.hint()!.lines.join()).not.toMatch(/strikes before/)
    await strike()
    expect(tale.fighting).toBe(true)
  })
  it('a full attack opens with a single attack, and is ready after the surprise, for the same enemy', async () => {
    const game = await open(SceneSchema.parse({ name: 'T', size: [40, 16], creatures: [{ key: 'brana', hero: hero('fighter', 6), at: [13, 6] }, { key: 'ogre', monster: 'creature.ogre', at: [14, 6] }] }), 'brana')
    const { tale, session, commander, me, ids } = game
    const full = kit(session.snapshot.state, content, me).find((a) => a.name === 'Full attack')!
    expect(tale.begin(me, full)).toBeNull()
    tale.point(on(game, ids['ogre']!))
    expect(tale.hint()!.lines.join()).toMatch(/takes a whole turn: a single attack opens the fight/)
    const orders = vi.spyOn(session, 'order')
    void tale.click(on(game, ids['ogre']!))
    await settle()
    expect([session.snapshot.state.encounter!.surprise, commander.armed]).toEqual([true, null])
    expect(orders.mock.calls.map(([it]) => it as { type: string; actor?: string }).filter((it) => it.actor === me)).toMatchObject([{ type: 'attack', target: ids['ogre'] }])
    void session.order({ type: 'end-turn', actor: me })
    for (let i = 0; i < 40 && !(commander.actor === me && !session.snapshot.state.encounter!.surprise); i++) await settle()
    await settle()
    expect([commander.armed, commander.eyed]).toEqual([{ kind: 'full-attack', style: [] }, ids['ogre']])
  })
  it('against enemies on their guard the skill waits for its turn', async () => {
    const { game, tale, session, commander, me, ids, skill, strike } = await ready(1, 'Trip')
    tale.game = { ...tale.game, world: { ...tale.game.world, notices: { [ids['orc']!]: { [me]: { level: 'suspicious', at: tale.places[me]!, since: 0 } } } } }
    tale.begin(me, skill())
    tale.point(on(game, ids['orc']!))
    expect(tale.hint()!.lines.join()).toMatch(/on their guard/)
    await strike()
    for (let i = 0; i < 20 && commander.actor !== me; i++) await settle()
    await settle()
    // Whoever is first trips at once, whoever is not has it in hand.
    expect(session.snapshot.state.encounter!.surprise).toBe(false)
    expect(commander.armed !== null || session.snapshot.state.encounter!.turns[me]!.standard < 1).toBe(true)
  })
  it('somebody who is no enemy is never offered, and can be struck all the same', async () => {
    const { game, tale, me, ids, skill } = await ready(9, 'Trip')
    tale.begin(me, skill())
    expect(tale.targets()).not.toContain(ids['dog'])
    expect(tale.strike!.commander.reachable()).toContain(ids['dog'])
    expect(tale.aim(on(game, ids['dog']!))).toMatchObject({ do: 'attack', id: ids['dog'] })
  })
  it('whoever cannot be tripped at all is refused, and no fight begins', async () => {
    const game = await open(SceneSchema.parse({ name: 'T', size: [40, 16], creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [8, 6] }, { key: 'wolf', monster: 'creature.wolf', at: [14, 6] }] }), 'brana')
    const { tale, me, ids } = game
    tale.begin(me, kit(tale.game.world.game, content, me).find((a) => a.name === 'Disarm')!)
    expect(tale.aim(on(game, ids['wolf']!))).toEqual({ do: 'nothing', id: ids['wolf'], because: 'holds nothing' })
    await tale.click(on(game, ids['wolf']!))
    expect(tale.fighting).toBe(false)
  })
  it('the order "Attack somebody" aims the weapon in hand', async () => {
    const { tale, ids } = await ready(9, 'Greatsword')
    tale.arm()
    expect([tale.armed, tale.strike?.ability.name, tale.targets()]).toEqual([true, 'Greatsword', [ids['orc']]])
    tale.arm()
    expect([tale.armed, tale.strike]).toEqual([false, null])
  })
})
