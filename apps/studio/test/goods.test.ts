// The bag, chests, the fallen and a shop as a player meets them.
import { bodyOf, containerOf, groundOf, layBodies, moneyIn, openStory, prepare, runSettingsOf, SceneSchema, stacksOf } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog } from '@fukuro/render'
import { BAG, change, itemsIn, scriptedDice, type Content } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { parseAllDocuments } from 'yaml'
import { Session } from '../src/game/session.ts'
import { bookKey } from '../src/game/book.ts'
import { waresOf } from '../src/gui/wares.ts'
import { taleKey } from '../src/story/keys.ts'
import { MONEY, placeName } from '../src/story/goods.ts'
import { itemsOfStories } from '../src/story/library.ts'
import { Tale, type SavedTale, type TaleScreen } from '../src/story/tale.ts'

const TOWN = `
id: character.smith
summary: Sells iron and says so.
name: Smith
dialogue: dialogue.smith
---
id: character.mute
summary: Sells the same iron and says nothing.
name: Mute
---
id: character.thief
summary: Has something in the pocket.
name: Thief
---
id: item.box-key
summary: Opens one old box.
name: Box key
fits: one
story: true
---
id: item.glass-eye
summary: It looks back.
name: Glass eye
---
id: item.torn-map
summary: Half of it is missing.
name: Torn map
price: 2
quest: true
---
id: item.old-ring
summary: A quest asks for it, and any jeweller would.
name: Old ring
price: 10
quest: may-go
---
id: item.fox-pelt
summary: Somebody will want it.
name: Fox pelt
price: 4
goods: true
---
id: state.box-opened
summary: Somebody has used the key.
owner: world
kind: flag
---
id: reaction.box-opened
summary: The key was used on the box.
when: { happened: used-item, with: { object: safe, item: item.box-key, gone: true } }
effects: [{ set: state.box-opened, to: true }]
---
id: state.thief-robbed
summary: Somebody has gone through the pockets of the thief.
owner: world
kind: flag
---
id: reaction.robbed
summary: The thief has been searched.
when: { happened: looted, with: { who: character.thief } }
effects: [{ set: state.thief-robbed, to: true }]
---
id: merchant.smith
summary: Iron, and a potion once the thief has been searched.
character: character.smith
ratio: 0.5
stock:
  - { id: sword, item: item.longsword, count: 2 }
  - { id: potion, item: item.potion-of-cure-light-wounds, count: 1, when: { state: state.thief-robbed } }
---
id: merchant.mute
summary: One dagger after the other.
character: character.mute
stock: [{ id: dagger, item: item.dagger }]
---
id: dialogue.smith
summary: Shows the goods.
voice: character.smith
start: [{ to: hello }]
nodes:
  - id: hello
    text: Iron?
    options:
      - { id: show, text: Show me., effects: [{ start: trade, with: { merchant: merchant.smith } }], then: { done: after } }
      - { id: bye, text: No., leave: true }
  - { id: after, text: Good iron., to: end }
`
const definitions = loadDefinitions()
const folder = { definitions: parseAllDocuments(TOWN).map((d) => ({ data: d.toJS() })) }
const content: Content = rulesContent(definitions, itemsOfStories({ town: folder }, definitions))
const story = openStory(content, folder)
const scene = SceneSchema.parse({
  name: 'town', story: 'town', size: [16, 12], creatures: [
    { key: 'brana', hero: hero('fighter', 3), at: [2, 5], money: 40 }, { key: 'pell', hero: hero('rogue', 3), at: [2, 6] },
    { key: 'smith', character: 'character.smith', hero: hero('fighter', 1), side: 'bystanders', at: [8, 2] }, { key: 'mute', character: 'character.mute', hero: hero('fighter', 1), side: 'bystanders', at: [12, 2] },
    { key: 'thief', character: 'character.thief', monster: 'creature.goblin', name: 'Thief', at: [10, 9], money: 3, loot: [{ item: 'item.dagger' }] },
  ],
  objects: [{ kind: 'chest', key: 'box', name: 'Old box', at: [5, 9], money: 12, items: [{ item: 'item.dagger', enhancement: 1 }, { item: 'item.leather' }] }, { kind: 'chest', key: 'home', stash: true, at: [2, 10] },
    { kind: 'chest', key: 'safe', name: 'Safe', at: [13, 9], state: 'locked', dc: 40, 'key-item': 'item.box-key', money: 7 },
    { kind: 'device', key: 'statue', name: 'Statue', asset: 'prop.crate', at: [8, 10], 'with-item': { item: 'item.glass-eye', words: 'Put the eye back', without: 'An eye is missing', does: [{ set: 'safe', to: 'open' }] } }],
})
const { footprint } = new Catalog(BASE_ASSETS)
function open(saved?: SavedTale, state?: Session['snapshot']['state'], at: typeof scene = scene, tries: 'rulebook' | 'once-a-level' | 'once' = 'rulebook') {
  const scene = at
  const told = tries === 'rulebook' ? story : openStory(content, { definitions: [...folder.definitions, { data: { id: 'settings', tries } }] })
  const prepared = prepare(scene, content, { seed: 5, settings: runSettingsOf(told.content.settings) })
  const states: Record<string, string> = {}
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates: (s) => { Object.assign(states, s) } }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: state ?? prepared.state } as never)
  const tale = new Tale({ story: told, scene, ids: prepared.ids, ground: groundOf(scene, footprint), content, session, screen, leader: () => null, changed: () => {}, random: () => 0.5, saved })
  session.subscribe(() => tale.follow())
  return { tale, session, ids: prepared.ids, states }
}
async function while_(tale: Tale, work: Promise<unknown>) {
  let done = false
  void work.then(() => { done = true })
  for (let i = 0; i < 2000 && !done; i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() }
  expect(done).toBe(true)
}
/** The book has the letters first, as in Table.tsx. */
const press = (tale: Tale, key: string) => bookKey({ tale, desk: { page: null } as never }, key) || taleKey({} as never, tale, { key, code: '', repeat: false, shiftKey: false, target: null } as never)
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve() }
const click = (tale: Tale, id: string) => while_(tale, tale.click(tale.hitAt(tale.middleOf(id)!)))
const names = (tale: Tale, id: string) => stacksOf({ content }, itemsIn(tale.game.world.game, id)).map((s) => s.name)
const line = (tale: Tale, side: 'there' | 'bag', name: string) => tale.goods!.lines(side).find((l) => l.name === name)!
const id = (tale: Tale, side: 'there' | 'bag', name: string) => line(tale, side, name).id
const robbed = (tale: Tale) => tale.game.story.values['world']?.['state.thief-robbed'] === true
/** The thief is dead, as after a fight. */
function kill(game: ReturnType<typeof open>) {
  const { tale, session, ids } = game
  const id = ids['thief']!
  const world = { ...tale.game.world, game: change(tale.game.world.game, content, (w) => { w.creature(id).dead = true }).state }
  tale.game = { ...tale.game, world: layBodies(world, content) }
  session.put(tale.game.world.game)
  return id
}

describe('a hidden chest', () => {
  it('appears as soon as somebody notices it', async () => {
    // Everybody notices this one, as soon as they come near.
    const { tale, states } = open(undefined, undefined, { ...scene, secrets: [{ key: 'digging', name: 'Fresh earth', text: '', at: [5, 9], dc: -20, range: 10, skill: 'perception' }], objects: scene.objects.map((o) => (o.key === 'box' ? { ...o, hidden: 'digging' } as typeof o : o)) })
    await tale.start()
    expect(states['box']).toBe('unseen')
    expect(tale.aim(tale.hitAt({ x: 5, y: 9, height: 0 }))?.do).not.toBe('use')
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 7, height: 0 })))
    expect(states['box']).toBe('closed')
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    expect(tale.goods!.name).toBe('Old box')
  })
})
describe('a chest', () => {
  it('opens with its key right away, even if its lock could be picked too', async () => {
    const carried = Object.values(open().tale.game.world.game.items).find((i) => i.where.at === 'worn' || i.where.at === 'carried')!.base
    const { tale, states } = open(undefined, undefined, { ...scene, objects: scene.objects.map((o) => (o.key === 'box' ? { ...o, state: 'locked', dc: 20, 'key-item': carried } as typeof o : o)) })
    await tale.start()
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    expect(tale.offer).toBeNull()
    expect(states['box']).toBe('open')
    expect(tale.goods!.name).toBe('Old box')
  })
  it('is walked to, opened and emptied; and its lid is up', async () => {
    const { tale, states } = open()
    await tale.start()
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    expect(tale.goods!.name).toBe('Old box')
    expect(tale.roaming).toBe(false)
    expect(states['box']).toBe('open')
    expect(tale.goods!.there).toBe(1200)
    const goods = tale.goods!
    // Kinds and order are the same for both sides.
    expect([...goods.kinds].sort()).toEqual([...new Set([...goods.lines('there'), ...goods.lines('bag')].map((l) => l.category))].sort())
    goods.look({ sort: 'price', turned: true })
    expect(goods.lines('there').map((l) => l.name)).toEqual(['Leather Armor', '+1 Dagger'])
    const seen = Array.from({ length: goods.kinds.size + 3 }, () => { goods.sift(1); return goods.view.kind })
    // All, the two filters beside it, and every kind there is.
    expect(new Set(seen).size).toBe(goods.kinds.size + 3)
    expect([seen[0], seen.at(-2)]).toEqual(['wearable', 'usables'])
    expect(seen.at(-1)).toBeNull()
    goods.sift(-1)
    expect(goods.view.kind).toBe(seen.at(-2))
    goods.sift(1)
    goods.resort(1)
    expect(goods.view).toMatchObject({ kind: null, sort: 'stack', turned: false })
    goods.resort(-1)
    expect(goods.view.sort).toBe('price')
    goods.press('there', id(tale, 'there', '+1 Dagger'))
    expect(names(tale, BAG)).toContain('+1 Dagger')
    // And back again.
    goods.press('bag', id(tale, 'bag', '+1 Dagger'))
    expect(names(tale, 'chest:box')).toContain('+1 Dagger')
    tale.goods!.takeAll()
    await settle()
    expect(tale.goods).toBeNull()
    expect(moneyIn(tale.game.world, BAG)).toBe(5200)
    expect(tale.roaming).toBe(true)
    // A second click looks inside again, instead of asking what to do.
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    expect(tale.goods!.lines('there')).toEqual([])
  })
  it('gives several things together, and only those', async () => {
    const { tale } = open()
    await tale.start()
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    const goods = tale.goods!
    goods.mark('there', MONEY)
    goods.mark('there', id(tale, 'there', 'Leather Armor'))
    expect(goods.marks).toEqual({ side: 'there', ids: [MONEY, id(tale, 'there', 'Leather Armor')] })
    goods.together()
    expect(moneyIn(tale.game.world, BAG)).toBe(5200)
    expect(names(tale, 'chest:box')).toEqual(['+1 Dagger'])
    expect(goods.marks.ids).toEqual([])
    expect(tale.said).toBe('Taken: 12 gp and Leather Armor')
    // Marks lie on one side at a time. A press on one of them moves all of them, one step back drops them.
    goods.mark('there', id(tale, 'there', '+1 Dagger'))
    const [first, second] = goods.lines('bag')
    goods.mark('bag', first!.id)
    goods.mark('bag', second!.id)
    expect(goods.marks).toEqual({ side: 'bag', ids: [first!.id, second!.id] })
    goods.leave()
    expect([goods.marks.ids, tale.goods === goods]).toEqual([[], true])
    goods.mark('bag', first!.id, true)
    goods.mark('bag', second!.id, true)
    goods.press('bag', second!.id)
    expect(names(tale, 'chest:box')).toEqual(expect.arrayContaining([first!.name, second!.name]))
    goods.leave()
    await settle()
    expect(tale.goods).toBeNull()
  })
  it('gives some of a stack, as many as one says', async () => {
    const { tale } = open(undefined, undefined, { ...scene, objects: scene.objects.map((o) => (o.key === 'box' ? { ...o, items: Array.from({ length: 5 }, () => ({ item: 'item.dagger' })) } as typeof o : o)) })
    await tale.start()
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    const goods = tale.goods!
    const count = (side: 'there' | 'bag') => line(tale, side, 'Dagger')?.count ?? 0
    const before = count('bag')
    goods.ask('there', id(tale, 'there', 'Dagger'))
    expect(goods.asking).toMatchObject({ n: 1, least: 1, most: 5 })
    goods.turn(10)
    expect(goods.asking!.n).toBe(5)
    goods.turn(-2)
    goods.settle()
    expect([goods.asking, count('there'), count('bag')]).toEqual([null, 2, before + 3])
  })
  it('gives everything from the road, without a window', async () => {
    const { tale } = open()
    await tale.start()
    const box = tale.hitAt({ x: 5, y: 9, height: 0 })
    expect(tale.canTakeAll(box)).toBe(true)
    await while_(tale, tale.takeAll(box))
    await settle()
    expect(tale.goods).toBeNull()
    expect(moneyIn(tale.game.world, BAG)).toBe(5200)
    expect(names(tale, BAG)).toContain('+1 Dagger')
    expect(tale.said).toBe('Taken: 12 gp, +1 Dagger and Leather Armor')
    expect(tale.canTakeAll(box)).toBe(false)
    // Nobody empties the chest at home by accident, and a lock is still a lock.
    expect(tale.canTakeAll(tale.hitAt({ x: 2, y: 10, height: 0 }))).toBe(false)
    expect(tale.canTakeAll(tale.hitAt({ x: 13, y: 9, height: 0 }))).toBe(false)
  })
  it('stays open from the road if not everything fits', async () => {
    const { tale } = open(undefined, undefined, { ...scene, objects: scene.objects.map((o) => (o.key === 'box' ? { ...o, items: Array.from({ length: 9 }, () => ({ item: 'item.full-plate' })) } as typeof o : o)) })
    await tale.start()
    await while_(tale, tale.takeAll(tale.hitAt({ x: 5, y: 9, height: 0 })))
    expect(tale.goods!.lines('there').length).toBe(1)
    expect(tale.complaint).toBe('The bag is full')
  })
  it('gives its money alone, and stays open', async () => {
    const { tale } = open()
    await tale.start()
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    tale.goods!.press('there', MONEY)
    expect(moneyIn(tale.game.world, BAG)).toBe(5200)
    expect(tale.goods!.there).toBe(0)
    expect(tale.goods!.lines('there')).toHaveLength(2)
  })
  describe('with a key in it', () => {
    const KEY = 'Box key'
    const withKey = (safe: object, more: object[] = []) => ({ ...scene, objects: scene.objects.map((o) => (o.key === 'box' ? { ...o, items: [{ item: 'item.box-key' }, ...more] } as typeof o : o.key === 'safe' ? { ...o, ...safe } as typeof o : o)) })
    const box = (tale: Tale) => tale.hitAt({ x: 5, y: 9, height: 0 })
    /** Somebody has picked the lock meanwhile. */
    const picked = (tale: Tale) => { tale.game = { ...tale.game, world: { ...tale.game.world, objects: { ...tale.game.world.objects, safe: 'open' } } } }
    const told = (tale: Tale) => tale.news.filter((it) => it.title === 'Found, but of no use any more').map((it) => it.text)
    it('gives the key as long as its lock is shut', async () => {
      const { tale } = open(undefined, undefined, withKey({}))
      await tale.start()
      await while_(tale, tale.takeAll(box(tale)))
      expect(names(tale, BAG)).toContain(KEY)
      expect(told(tale)).toEqual([])
    })
    it('does not fill the bag with a key whose lock is open, and says so', async () => {
      const { tale } = open(undefined, undefined, withKey({}, [{ item: 'item.leather' }]))
      await tale.start()
      picked(tale)
      await while_(tale, tale.takeAll(box(tale)))
      await settle()
      expect(names(tale, BAG)).not.toContain(KEY)
      expect(names(tale, 'chest:box')).toEqual([])
      expect(told(tale)).toEqual([KEY])
      expect(tale.said).toBe('Taken: 12 gp and Leather Armor')
      // The story has heard that they had it.
      expect(tale.game.story.log.filter((e) => e['item'] === 'item.box-key').map((e) => e.type)).toEqual(['gained', 'lost'])
      expect(tale.goods).toBeNull()
    })
    it('also if it is taken alone, out of the open window', async () => {
      const { tale } = open(undefined, undefined, withKey({}))
      await tale.start()
      picked(tale)
      await while_(tale, tale.click(box(tale)))
      tale.goods!.press('there', id(tale, 'there', KEY))
      expect([names(tale, BAG).includes(KEY), told(tale), tale.complaint]).toEqual([false, [KEY], 'Box key: of no use any more'])
      expect(tale.goods!.there).toBe(1200)
    })
    it('also if the story gives it, with one message', async () => {
      const { tale } = open()
      await tale.start()
      picked(tale)
      expect(tale.change([{ give: 'item.box-key', count: 1 }])).toBeNull()
      expect([names(tale, BAG).includes(KEY), told(tale)]).toEqual([false, [KEY]])
      expect(tale.news.some((it) => it.title === 'Received')).toBe(false)
    })
  })
  const locked = (more: object) => ({ ...scene, objects: scene.objects.map((o) => (o.key === 'box' ? SceneSchema.shape.objects.unwrap().element.parse({ ...o, state: 'locked', ...more }) : o)) })
  it('that is locked is never smashed without asking, and then its things may be in pieces', async () => {
    const { tale, states } = open(undefined, undefined, locked({ breakage: 1 }))
    await tale.start()
    const box = tale.hitAt({ x: 5, y: 9, height: 0 })
    await while_(tale, tale.click(box))
    expect(tale.offer!.uses).toEqual(['smash'])
    expect(tale.risk(tale.offer!.object)).toEqual(['If it is smashed, each thing in it may break: 100%'])
    expect(states['box']).toBe('locked')
    tale.use(tale.offer!.object, 'smash')
    for (let i = 0; i < 100 && !tale.goods; i++) { tale.tick(0.1); await settle() }
    expect(states['box']).toBe('broken')
    expect(names(tale, containerOf({ key: 'box' })).sort()).toEqual(['Broken +1 Dagger', 'Broken Leather Armor'])
    expect(tale.goods!.beside).toMatchObject({ note: 'Broken: +1 Dagger, Leather Armor. 12 gp scattered' })
    // Nobody carries splinters around without wanting to.
    expect(tale.goods!.canTakeAll).toBe(false)
  })
  it('is smashed with the attack button and one click, and opens the window with what has held', async () => {
    const { tale, states } = open(undefined, undefined, locked({ breakage: 0, dc: 15 }))
    await tale.start()
    tale.arm()
    const box = tale.hitAt({ x: 5, y: 9, height: 0 })
    tale.point(box)
    expect(tale.hint()).toMatchObject({ title: 'Old box', lines: ['Smash it open', 'What is in it survives a blow'] })
    await while_(tale, tale.click(box))
    expect(states['box']).toBe('broken')
    expect(tale.armed).toBe(false)
    tale.goods!.takeAll()
    expect(names(tale, BAG)).toContain('+1 Dagger')
  })
  it('lets the player choose between the lock and the hinges', async () => {
    const { tale } = open(undefined, undefined, locked({ dc: 15 }))
    await tale.start()
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    expect(tale.offer!.uses).toEqual(['pick', 'smash'])
  })
  it('is tried once by whoever is best at it, in games that want it so, and then there are the hinges', async () => {
    const { tale, ids, states } = open(undefined, undefined, locked({ dc: 25 }), 'once-a-level')
    const box = tale.hitAt({ x: 5, y: 9, height: 0 })
    await tale.start()
    await while_(tale, tale.click(box))
    const { object } = tale.offer!
    // Whoever goes first has never held a lockpick, and is not the one who tries.
    expect(tale.leader).toBe(ids['brana'])
    expect(tale.wordsFor(object, 'pick')).toMatch(/^Pick the lock \(Pell, \d+%\)$/)
    expect(tale.triedWords(object)).toEqual([])
    tale.game = { ...tale.game, world: { ...tale.game.world, game: { ...tale.game.world.game, dice: scriptedDice([1], 3) } } }
    tale.use(object, 'pick')
    for (let i = 0; i < 50 && !tale.complaint; i++) { tale.tick(0.1); await settle() }
    const said = 'Pell has tried it already, and can again after the next level'
    expect([states['box'], tale.complaint]).toEqual(['locked', `The lock holds. ${said}`])
    tale.point(box)
    expect(tale.hint()!.lines).toEqual(['Smash it open', said])
    await while_(tale, tale.click(box))
    expect([tale.offer!.uses, tale.triedWords(object)]).toEqual([['smash'], [said]])
  })
  it('that nobody can smash, and everybody has tried, says so', async () => {
    const { tale } = open(undefined, undefined, locked({ dc: 25, breaks: false }), 'once')
    const box = tale.hitAt({ x: 5, y: 9, height: 0 })
    await tale.start()
    tale.game = { ...tale.game, world: { ...tale.game.world, game: { ...tale.game.world.game, dice: scriptedDice([1], 3) } } }
    await while_(tale, tale.click(box))
    tale.point(box)
    expect(tale.hint()!.problem).toBe('It is locked. Pell has tried it already')
  })
  it('can be the one at home', () => expect(scene.objects.map((o) => o.kind === 'chest' && containerOf(o))).toEqual(['chest:box', 'stash', 'chest:safe', false]))
})

describe('what is new', () => {
  it('is new until the player looks at it, also in a saved game', async () => {
    const game = open()
    const { tale } = game
    await tale.start()
    expect(tale.game.world.fresh).toEqual([])
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    const page = windowOf(game)
    const isNew = () => page().data.bag.filter((it) => it.isNew).map((it) => it.name).sort()
    expect([isNew(), page().data.there.some((it) => it.isNew)]).toEqual([[], false])
    tale.goods!.press('there', id(tale, 'there', 'Leather Armor'))
    tale.goods!.press('there', id(tale, 'there', '+1 Dagger'))
    expect(isNew()).toEqual(['+1 Dagger', 'Leather Armor'])
    expect(open(tale.save()).tale.game.world.fresh).toHaveLength(2)
    // The mouse, a finger and a controller all choose, and that is what counts.
    tale.lookAt(placeName('bag', id(tale, 'bag', '+1 Dagger')))
    expect(isNew()).toEqual(['Leather Armor'])
    // The page of gear knows things by their IDs.
    tale.lookAt(line(tale, 'bag', 'Leather Armor').items[0]!)
    expect(isNew()).toEqual([])
  })
  it('stays looked at after a deal is taken back', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    give(game, 'item.greataxe')
    give(game, 'item.saffron')
    await click(tale, ids['smith']!)
    await tale.choose(tale.talk!.view.options[0]!)
    tale.goods!.press('bag', id(tale, 'bag', 'Greataxe'))
    tale.goods!.together()
    tale.lookAt(placeName('bag', id(tale, 'bag', 'Saffron')))
    tale.goods!.undo()
    expect(names(tale, BAG)).toContain('Greataxe')
    expect(tale.game.world.fresh).toEqual([])
  })
})

describe('quest items', () => {
  it('have a kind and a mark of their own, and no merchant gets them unless the game lets them go', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    for (const item of ['item.torn-map', 'item.old-ring', 'item.box-key']) give(game, item)
    expect([tale.keeps('item.torn-map'), tale.keeps('item.old-ring')]).toEqual(['this may still be needed', null])
    await click(tale, ids['smith']!)
    await tale.choose(tale.talk!.view.options[0]!)
    const page = windowOf(game)
    page().orders.sift('quest')
    // The key says "story: true", which means the same.
    expect(page().data.bag.filter((it) => !it.out).map((it) => [it.name, it.quest, it.problem]).sort()).toEqual([['Box key', true, 'This may still be needed.'], ['Old ring', true, null], ['Torn map', true, 'This may still be needed.']])
    expect(page().data.bag.filter((it) => it.out).some((it) => it.quest)).toBe(false)
    page().orders.press(placeName('bag', id(tale, 'bag', 'Torn map')))
    expect(tale.complaint).toBe('This may still be needed.')
  })
})

describe('a thing that waits for an item', () => {
  const at = (x: number, y: number) => ({ x, y, height: 0 })
  it('a locked chest opens at one click with the key, and the key is gone', async () => {
    const game = open()
    const { tale } = game
    await tale.start()
    tale.point(tale.hitAt(at(13, 9)))
    expect(tale.hint()!.lines).toEqual(['Pick the lock (Pell, 0%)', 'Smash it open'])
    give(game, 'item.box-key')
    expect(tale.hint()!.lines).toEqual(['Unlock', 'Pick the lock (Pell, 0%)'])
    await while_(tale, tale.click(tale.hitAt(at(13, 9))))
    expect(tale.offer).toBeNull()
    expect(tale.goods!.name).toBe('Safe')
    expect(names(tale, BAG)).not.toContain('Box key')
    await settle()
    expect(tale.news.map((n) => [n.title, n.text])).toContainEqual(['Used up', 'Box key'])
    expect(tale.game.story.values['world']?.['state.box-opened']).toBe(true)
  })
  it('says what is missing, and then does it', async () => {
    const game = open()
    const { tale } = game
    await tale.start()
    const statue = tale.hitAt(at(8, 10))
    tale.point(statue)
    expect(tale.hint()).toMatchObject({ title: 'Statue', lines: [], problem: 'An eye is missing' })
    give(game, 'item.glass-eye')
    expect(tale.hint()!.lines).toEqual(['Put the eye back'])
    await while_(tale, tale.click(statue))
    expect(tale.game.world.objects['safe']).toBe('open')
    expect(names(tale, BAG)).not.toContain('Glass eye')
    expect(tale.aim(statue)?.do).not.toBe('use')
  })
})

/** Into the bag, as a story does it. */
const give = ({ tale, session }: ReturnType<typeof open>, item: string) => { tale.game = tale.story.report(tale.game, { world: tale.story.host.give(tale.game.world, item, 1), events: [] }).game; session.put(tale.game.world.game) }
/** What the window of goods is given: as much as a window of a game. */
const windowOf = ({ tale, session }: { tale: Tale; session: Session }) => () => waresOf({ recap: { fight: null }, tale, session, desk: { selected: null, chosen: null, page: null } } as never)
describe('the window of goods', () => {
  it('gets plain data, and its orders empty a chest', async () => {
    const game = open()
    await game.tale.start()
    await while_(game.tale, game.tale.click(game.tale.hitAt({ x: 5, y: 9, height: 0 })))
    const page = windowOf(game)
    const { data, orders } = page()
    expect(JSON.parse(JSON.stringify(data))).toEqual(data)
    expect([data.name, data.trades, data.counter, data.money!.words]).toEqual(['Old box', false, null, '12 gp'])
    orders.mark(data.money!.id)
    orders.mark(data.there.find((it) => it.name === 'Leather Armor')!.id)
    expect(page().data.marked).toEqual({ side: 'there', count: 2 })
    orders.press('nowhere')
    orders.together()
    expect([page().data.money, page().data.there.map((it) => it.name)]).toEqual([null, ['+1 Dagger']])
  })
  it('says what the counter comes to', async () => {
    const game = open()
    await game.tale.start()
    await click(game.tale, game.ids['smith']!)
    await game.tale.choose(game.tale.talk!.view.options[0]!)
    const page = windowOf(game)
    const [sword] = page().data.there
    expect([page().data.keeper, sword!.price, sword!.most]).toEqual([game.ids['smith'], '15 gp', 2])
    page().orders.press(sword!.id)
    page().orders.press(sword!.id)
    const { data } = page()
    expect(JSON.parse(JSON.stringify(data))).toEqual(data)
    expect(data.counter).toMatchObject({ get: '30 gp', pays: { you: true, words: '30 gp' }, purse: { now: '40 gp', then: '10 gp', short: false }, empty: false, problem: null })
    page().orders.together()
    expect(page().data).toMatchObject({ purse: '10 gp', canUndo: true })
  })
})

describe('the fallen', () => {
  it('are searched, and then say so', async () => {
    const game = open()
    const { tale } = game
    await tale.start()
    const body = kill(game)
    tale.tick(0.1)
    const [mark] = tale.piles
    expect(mark).toMatchObject({ id: bodyOf(body), state: 'full' })
    await while_(tale, tale.turnTo({ do: 'search', pile: mark!.id }))
    expect(tale.goods!.name).toBe('Thief')
    expect(robbed(tale)).toBe(true)
    // Whoever only looks can come back.
    tale.goods!.close()
    await settle()
    expect(tale.piles[0]!.state).toBe('full')
    await while_(tale, tale.turnTo({ do: 'search', pile: mark!.id }))
    tale.goods!.takeAll()
    await settle()
    expect(tale.piles[0]!.state).toBe('looted')
    expect(tale.aim({ actor: body, point: null, square: null, thing: null })).toEqual({ do: 'nothing', id: body, because: 'looted' })
    // Nothing left to fetch there: a click on it is a click on the ground below.
    expect(tale.aim({ actor: body, point: mark!.at, square: null, thing: null })).toMatchObject({ do: 'walk' })
  })
})

describe('the bag', () => {
  it('puts things down, and they can be picked up again', async () => {
    const { tale } = open()
    await tale.start()
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    tale.goods!.takeAll()
    await settle()
    tale.goods?.close()
    await settle()
    const armor = itemsIn(tale.game.world.game, BAG).filter((i) => i.base.includes('leather'))
    expect(tale.putDown(armor.map((i) => i.id))).toBeNull()
    await settle()
    const [pile] = tale.piles
    expect(pile!.state).toBe('full')
    await while_(tale, tale.turnTo({ do: 'search', pile: pile!.id }))
    tale.goods!.takeAll()
    await settle()
    expect(tale.piles).toEqual([])
    expect(names(tale, BAG)).toContain('Leather Armor')
  })
})

describe('a shop', () => {
  it('opens out of a conversation, trades, takes back, and the conversation goes on', async () => {
    const { tale, ids } = open()
    await tale.start()
    await click(tale, ids['smith']!)
    await tale.choose(tale.talk!.view.options[0]!)
    expect(tale.goods!.name).toBe('Smith')
    expect(tale.goods!.lines('there').map((l) => [l.name, l.price, l.left])).toEqual([['Longsword', 1500, 2]])
    const goods = tale.goods!
    const sword = id(tale, 'there', 'Longsword')
    // A press lays it on the counter. Nobody has paid anything yet.
    goods.press('there', sword)
    goods.press('there', sword)
    expect(goods.laid('there')).toMatchObject([{ n: 2, line: { name: 'Longsword' } }])
    expect(goods.sum).toMatchObject({ get: 3000, give: 0, after: 1000, problem: null })
    expect(moneyIn(tale.game.world, BAG)).toBe(4000)
    // All of it lies there: one more press takes it back.
    goods.press('there', sword)
    expect(goods.laid('there')).toEqual([])
    goods.mark('there', sword)
    expect(goods.on('there', sword)).toBe(2)
    goods.together()
    expect(moneyIn(tale.game.world, BAG)).toBe(1000)
    expect(tale.said).toBe('You pay 30 gp.')
    expect(goods.lines('there')).toEqual([])
    expect(line(tale, 'bag', 'Longsword').price).toBe(750)
    goods.undo()
    expect(moneyIn(tale.game.world, BAG)).toBe(4000)
    expect(goods.canUndo).toBe(false)
    // The window with the conversation is made anew after the shop, and still knows what has been read.
    expect(tale.firstUnread()!.text).toBe('Iron?')
    tale.goods!.close()
    await settle()
    expect(tale.goods).toBeNull()
    expect(tale.lines.at(-1)!.text).toBe('Good iron.')
    expect(tale.firstUnread()!.text).toBe('Good iron.')
    expect(tale.firstUnread()).toBeUndefined()
  })
  const visit = async () => {
    const game = open()
    await game.tale.start()
    await click(game.tale, game.ids['smith']!)
    await game.tale.choose(game.tale.talk!.view.options[0]!)
    return { ...game, goods: game.tale.goods! }
  }
  it('asks before it closes over a full counter', async () => {
    const { tale, goods } = await visit()
    goods.press('there', id(tale, 'there', 'Longsword'))
    goods.leave()
    expect([goods.leaving, tale.goods === goods]).toEqual([true, true])
    goods.stay()
    expect(goods.leaving).toBe(false)
    goods.leave()
    goods.leave()
    await settle()
    expect(tale.goods).toBeNull()
    expect(moneyIn(tale.game.world, BAG)).toBe(4000)
  })
  it('says what is missing, and keeps the counter as it is', async () => {
    const { tale, goods } = await visit()
    tale.game = { ...tale.game, world: { ...tale.game.world, game: change(tale.game.world.game, content, (w) => { w.state.containers[BAG]!.money = 100 }).state } }
    goods.press('there', id(tale, 'there', 'Longsword'))
    expect(goods.sum).toMatchObject({ after: -1400, problem: 'money' })
    goods.together()
    expect(tale.complaint).toBe('14 gp short')
    expect(goods.on('there', id(tale, 'there', 'Longsword'))).toBe(1)
  })
  it('lays out what was marked for sale on the road, with one press', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    await while_(tale, tale.takeAll(tale.hitAt({ x: 5, y: 9, height: 0 })))
    await settle()
    const leather = stacksOf({ content }, itemsIn(tale.game.world.game, BAG)).find((s) => s.name === 'Leather Armor')!.key
    expect(tale.forSale([leather])).toBeNull()
    expect(tale.sale).toEqual([leather])
    // It is part of the saved game.
    expect(open(tale.save()).tale.sale).toEqual([leather])
    await click(tale, ids['smith']!)
    await tale.choose(tale.talk!.view.options[0]!)
    const goods = tale.goods!
    expect(goods.waiting).toBe(1)
    goods.layOut()
    // Leather armor costs 10 gp and brings half.
    expect(goods.sum).toMatchObject({ give: 500, get: 0 })
    expect(goods.waiting).toBe(0)
    goods.together()
    expect(tale.said).toBe('Smith pays 5 gp.')
    expect(tale.sale).toEqual([])
    goods.undo()
    expect(tale.sale).toEqual([leather])
  })
  it('lays out trade goods that nobody has marked, but not those the player wants to keep', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    give(game, 'item.fox-pelt')
    give(game, 'item.saffron')
    const key = (name: string) => stacksOf({ content }, itemsIn(tale.game.world.game, BAG)).find((s) => s.name === name)!.key
    expect(new Set(tale.sale)).toEqual(new Set([key('Fox pelt'), key('Saffron')]))
    expect(tale.forSale([key('Saffron')])).toBeNull()
    expect(tale.said).toBe('Not for sale any more: Saffron')
    expect(open(tale.save()).tale.sale).toEqual([key('Fox pelt')])
    await click(tale, ids['smith']!)
    await tale.choose(tale.talk!.view.options[0]!)
    const page = windowOf(game)
    expect(page().data.bag.filter((it) => it.kind === 'goods').map((it) => [it.name, it.forSale]).sort()).toEqual([['Fox pelt', true], ['Saffron', false]])
    tale.goods!.layOut()
    // A pelt is worth 4 gp, and goods bring all of it.
    expect(tale.goods!.sum).toMatchObject({ give: 400, get: 0 })
    expect(tale.goods!.waiting).toBe(0)
  })
  it('shows what is for sale as a kind of its own', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    give(game, 'item.greataxe')
    give(game, 'item.leather')
    tale.forSale([stacksOf({ content }, itemsIn(tale.game.world.game, BAG)).find((s) => s.name === 'Greataxe')!.key])
    await click(tale, ids['smith']!)
    await tale.choose(tale.talk!.view.options[0]!)
    const page = windowOf(game)
    expect(page().data.sifting.kinds.find((it) => it.id === 'goods')).toMatchObject({ name: 'Goods', there: true })
    page().orders.sift('goods')
    expect(page().data.bag.filter((it) => !it.out).map((it) => it.name)).toEqual(['Greataxe'])
    page().orders.sift('weapons')
    expect(page().data.bag.filter((it) => !it.out).map((it) => it.name)).toContain('Greataxe')
  })
  it('opens at a click if its merchant has nothing to say', async () => {
    const { tale, ids } = open()
    await tale.start()
    await click(tale, ids['mute']!)
    expect(tale.goods!.name).toBe('Mute')
    expect(line(tale, 'there', 'Dagger').left).toBeNull()
    tale.goods!.close()
    await settle()
    expect(tale.roaming).toBe(true)
  })
  it('has more to sell once the story has gone on', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    const body = kill(game)
    tale.tick(0.1)
    await while_(tale, tale.turnTo({ do: 'search', pile: bodyOf(body) }))
    tale.goods!.close()
    await settle()
    await click(tale, ids['smith']!)
    await tale.choose(tale.talk!.view.options[0]!)
    expect(tale.goods!.lines('there').map((l) => l.name)).toEqual(['Longsword', 'Potion of Cure Light Wounds'])
  })
  it('is still open after loading', async () => {
    const { tale, ids } = open()
    await tale.start()
    await click(tale, ids['smith']!)
    await tale.choose(tale.talk!.view.options[0]!)
    tale.goods!.press('there', id(tale, 'there', 'Longsword'))
    tale.goods!.together()
    const again = open(tale.save())
    await again.tale.start()
    expect(again.tale.goods!.name).toBe('Smith')
    expect(names(again.tale, BAG)).toContain('Longsword')
    again.tale.goods!.close()
    await settle()
    expect(again.tale.lines.at(-1)!.text).toBe('Good iron.')
  })
})
