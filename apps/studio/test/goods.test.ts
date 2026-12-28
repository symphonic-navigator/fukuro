// The bag, chests, the fallen and a shop as a player meets them.
import { bodyOf, containerOf, groundOf, layBodies, moneyIn, openStory, prepare, SceneSchema, stacksOf } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog } from '@fukuro/render'
import { BAG, change, itemsIn, type Content } from '@fukuro/rules'
import { hero, rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { parseAllDocuments } from 'yaml'
import { Session } from '../src/game/session.ts'
import { bookKey } from '../src/game/book.ts'
import { taleKey } from '../src/story/keys.ts'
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
function open(saved?: SavedTale, state?: Session['snapshot']['state'], at: typeof scene = scene) {
  const scene = at
  const prepared = prepare(scene, content, { seed: 5 })
  const states: Record<string, string> = {}
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates: (s) => { Object.assign(states, s) } }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: state ?? prepared.state } as never)
  const tale = new Tale({ story, scene, ids: prepared.ids, ground: groundOf(scene, footprint), content, session, screen, leader: () => null, changed: () => {}, random: () => 0.5, saved })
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
    expect([...tale.goods!.filled('there')].sort()).toEqual(['armor', 'weapons'])
    tale.goods!.look('there', { filter: 'armor' })
    expect(tale.goods!.lines('there').map((l) => l.name)).toEqual(['Leather Armor'])
    tale.goods!.look('there', { filter: null, sort: 'price', turned: true })
    expect(tale.goods!.lines('there').map((l) => l.name)).toEqual(['Leather Armor', '+1 Dagger'])
    // With a controller one goes through the kinds that are there, and through the orders.
    tale.goods!.look('there', { filter: null })
    const kinds = [1, 1, 1].map(() => { tale.goods!.sift('there', 1); return tale.goods!.views.there.filter })
    expect([...kinds].sort()).toEqual(['armor', 'weapons', null].sort())
    expect(kinds[2]).toBeNull()
    tale.goods!.sift('there', -1)
    expect(tale.goods!.views.there.filter).toBe(kinds[1])
    tale.goods!.sift('there', 1)
    const order = tale.goods!.views.there.sort
    tale.goods!.resort('there')
    expect(tale.goods!.views.there).toMatchObject({ filter: null, turned: false })
    expect(tale.goods!.views.there.sort).not.toBe(order)
    tale.goods!.press('there', line(tale, 'there', '+1 Dagger'))
    expect(names(tale, BAG)).toContain('+1 Dagger')
    // And back again.
    tale.goods!.press('bag', line(tale, 'bag', '+1 Dagger'))
    expect(names(tale, 'chest:box')).toContain('+1 Dagger')
    tale.goods!.takeAll()
    await settle()
    expect(tale.goods).toBeNull()
    expect(moneyIn(tale.game.world, BAG)).toBe(5200)
    expect(tale.roaming).toBe(true)
    // A second click looks inside again, instead of asking what to do.
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    expect(tale.goods!.all('there')).toEqual([])
  })
  it('gives its money alone, and stays open', async () => {
    const { tale } = open()
    await tale.start()
    await while_(tale, tale.click(tale.hitAt({ x: 5, y: 9, height: 0 })))
    tale.goods!.takeMoney()
    expect(moneyIn(tale.game.world, BAG)).toBe(5200)
    expect(tale.goods!.there).toBe(0)
    expect(tale.goods!.all('there')).toHaveLength(2)
  })
  it('can be the one at home', () => expect(scene.objects.map((o) => o.kind === 'chest' && containerOf(o))).toEqual(['chest:box', 'stash', 'chest:safe', false]))
})

describe('a thing that waits for an item', () => {
  const give = ({ tale, session }: ReturnType<typeof open>, item: string) => { tale.game = tale.story.report(tale.game, { world: tale.story.host.give(tale.game.world, item, 1), events: [] }).game; session.put(tale.game.world.game) }
  const at = (x: number, y: number) => ({ x, y, height: 0 })
  it('a locked chest opens at one click with the key, and the key is gone', async () => {
    const game = open()
    const { tale } = game
    await tale.start()
    tale.point(tale.hitAt(at(13, 9)))
    expect(tale.hint()!.lines).toEqual(['Pick the lock'])
    give(game, 'item.box-key')
    expect(tale.hint()!.lines).toEqual(['Unlock', 'Pick the lock'])
    await while_(tale, tale.click(tale.hitAt(at(13, 9))))
    expect(tale.offer).toBeNull()
    expect(tale.goods!.name).toBe('Safe')
    expect(names(tale, BAG)).not.toContain('Box key')
    await settle()
    expect(tale.news.map((n) => [n.title, n.text])).toContainEqual(['Gone', 'Box key'])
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

describe('the fallen', () => {
  it('are searched, and then say so', async () => {
    const game = open()
    const { tale } = game
    await tale.start()
    const id = kill(game)
    tale.tick(0.1)
    const [mark] = tale.piles
    expect(mark).toMatchObject({ id: bodyOf(id), state: 'full' })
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
    expect(tale.aim({ actor: id, point: null, square: null, thing: null })).toEqual({ do: 'nothing', id, because: 'looted' })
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
    tale.goods!.press('there', line(tale, 'there', 'Longsword'))
    expect(moneyIn(tale.game.world, BAG)).toBe(2500)
    expect(line(tale, 'bag', 'Longsword').price).toBe(750)
    tale.goods!.undo()
    expect(moneyIn(tale.game.world, BAG)).toBe(4000)
    expect(tale.goods!.canUndo).toBe(false)
    tale.goods!.press('there', line(tale, 'there', 'Longsword'))
    tale.goods!.press('bag', line(tale, 'bag', 'Longsword'))
    expect(moneyIn(tale.game.world, BAG)).toBe(3250)
    // Too expensive now for three at once: only what the money allows.
    expect(tale.goods!.lines('there').every((l) => l.most <= 2)).toBe(true)
    tale.goods!.close()
    await settle()
    expect(tale.goods).toBeNull()
    expect(tale.lines.at(-1)!.text).toBe('Good iron.')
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
    const id = kill(game)
    tale.tick(0.1)
    await while_(tale, tale.turnTo({ do: 'search', pile: bodyOf(id) }))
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
    tale.goods!.press('there', line(tale, 'there', 'Longsword'))
    const again = open(tale.save())
    await again.tale.start()
    expect(again.tale.goods!.name).toBe('Smith')
    expect(names(again.tale, BAG)).toContain('Longsword')
    again.tale.goods!.close()
    await settle()
    expect(again.tale.lines.at(-1)!.text).toBe('Good iron.')
  })
})
