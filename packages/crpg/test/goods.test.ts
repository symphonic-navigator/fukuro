// Loot, chests, the shared bag and trade. Prices, weights and what one can carry come from the rulebook.
import { describe, expect, it } from 'vitest'
import { addItem, BAG, change, container, execute, handsOf, itemsIn, look, reveal, setsOf, type ItemState } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import type { Shelf, Shop } from '@fukuro/story'
import {
  act, arrivals, Atlas, beginFight, bids, buy, categoryOf, chestOf, leaveParty, lookedAt, markNew, mustStay, storyItems, unsellable, coins, dropItems, endFight, filled, fits, forSale, groundOf, inspectScene, isForSale, kindsOf, showsAs, joinParty, keeping, load, lootState, measures, moneyIn, moveItems, pileInReach, pilesWith, playOut, prepare, quote, SceneSchema, sceneWorld, searched, sell,
  settlePlaces, sortStacks, STASH, stacksOf, statesShown, storyHost, takeAll, trade, tryOn, usesOf, wares, type StoryWorld,
} from '../src/index.ts'

const content = loadRules()
const scene = SceneSchema.parse({
  name: 'vault', size: [12, 10], creatures: [
    { key: 'brana', hero: hero('fighter', 3), at: [2, 5], money: 20 }, { key: 'pell', hero: hero('rogue', 3), at: [2, 6] },
    { key: 'thug', monster: 'creature.goblin', character: 'character.thug', at: [9, 5], money: 3.5, loot: [{ item: 'item.potion-of-cure-light-wounds' }] },
    { key: 'poor', monster: 'creature.goblin', character: 'character.poor', at: [9, 1], equipment: [] },
  ],
  objects: [{ kind: 'chest', key: 'strongbox', at: [6, 3], state: 'closed', money: 12, items: [{ item: 'item.dagger', enhancement: 1 }, { item: 'item.dagger' }, { item: 'item.dagger' }] }],
})
const deps = { scene, content, ground: groundOf(scene, () => ({ blocks: 'movement', x: 0.5, y: 0.35 })) }
const set = () => {
  const prepared = prepare(scene, content, { seed: 4 })
  return { ...prepared, world: sceneWorld(deps, prepared) }
}
const edit = (world: StoryWorld, run: Parameters<typeof change>[2]): StoryWorld => ({ ...world, game: change(world.game, content, run).state })
const names = (world: StoryWorld, id: string) => stacksOf(deps, itemsIn(world.game, id)).map((s) => [s.name, s.count])

describe('the shared bag', () => {
  it('holds the money and the things of everybody, and what they can lift', () => {
    const { world } = set()
    expect(moneyIn(world, BAG)).toBe(2000)
    // Brana: Strength 18, heavy load 300 pounds. Pell, a small halfling with Strength 10: three quarters of 100.
    expect(load(world, deps).most).toBe(375)
    expect(load(world, { ...deps, limit: false }).most).toBeNull()
  })
  it('takes only what fits, and leaves the rest', () => {
    let { world } = set()
    // Full plate weighs 50 pounds.
    world = edit(world, (w) => { container(w, 'box'); for (let i = 0; i < 9; i++) addItem(w, { item: 'item.full-plate' }, { at: 'in', container: 'box' }) })
    const before = load(world, deps)
    const room = Math.floor((before.most! - before.now) / 50)
    expect(fits(world, deps, 50)).toBe(room)
    const all = takeAll(world, deps, ['box'])
    expect(all.left).toBe(9 - room)
    expect(itemsIn(all.world.game, 'box')).toHaveLength(9 - room)
    expect(moveItems(all.world, deps, BAG, itemsIn(all.world.game, 'box').map((i) => i.id))).toEqual({ ok: false, because: 'the bag is full' })
    expect(takeAll(world, { ...deps, limit: false }, ['box']).left).toBe(0)
  })
  it('things of a companion who joins lie in it from then on, with their money', () => {
    const { world, ids } = set()
    const joined = edit(world, (w) => joinParty(w, ids['thug']!))
    expect(moneyIn(joined, BAG)).toBe(2350)
    // Pell has one too.
    expect(names(joined, BAG)).toContainEqual(['Potion of Cure Light Wounds', 2])
  })
  it('what matters for the story does not leave the party', () => {
    const { world } = set()
    const with_ = edit(world, (w) => { addItem(w, { item: 'item.dagger' }, { at: 'in', container: BAG }) })
    const [dagger] = itemsIn(with_.game, BAG).filter((i) => i.base === 'item.dagger')
    const quest = { ...deps, quest: (base: string) => base === 'item.dagger', stays: (base: string) => base === 'item.dagger' }
    expect(moveItems(with_, quest, chestOf('strongbox'), [dagger!.id]).ok).toBe(false)
    expect(moveItems(with_, quest, STASH, [dagger!.id]).ok).toBe(true)
    expect(stacksOf(quest, [dagger!])[0]!.category).toBe('quest')
    // One that may go is a quest item all the same.
    const loose = { ...quest, stays: () => false }
    expect([moveItems(with_, loose, chestOf('strongbox'), [dagger!.id]).ok, stacksOf(loose, [dagger!])[0]!.category, unsellable(loose, { item: 'item.dagger' })]).toEqual([true, 'quest', null])
    expect(unsellable(quest, { item: 'item.dagger' })).toBe('This may still be needed.')
  })
  it('the rules themselves can say that something is a quest item, and it stays when its bearer leaves', () => {
    const items = [{ id: 'item.vow-ring', quest: true }, { id: 'item.odd-ring', quest: 'may-go' }].map((it) => ({ data: { ...it, name: it.id, summary: 'A ring.' } }))
    const own = rulesContent(loadDefinitions(), storyItems(items, content))
    const mine = { ...deps, content: own }
    expect(items.map(({ data: { id } }) => [categoryOf(mine, id), mustStay(mine, id)])).toEqual([['quest', true], ['quest', false]])
    const { world, ids } = set()
    const pell = ids['pell']!
    const { state } = change(world.game, own, (w) => { for (const { data: { id } } of items) addItem(w, { item: id }, { at: 'carried', creature: pell }); leaveParty(w, pell) })
    expect(Object.values(state.items).filter((i) => i.base.endsWith('-ring')).map((i) => [i.base, i.where.at])).toEqual([['item.vow-ring', 'in'], ['item.odd-ring', 'carried']])
  })
  it('knows what is new in it until the player has looked at it', () => {
    const { world, ids } = set()
    const put = (w: StoryWorld, where: ItemState['where']) => edit(w, (it) => { addItem(it, { item: 'item.greataxe' }, where) })
    const axe = (w: StoryWorld) => Object.values(w.game.items).find((i) => i.base === 'item.greataxe')!.id
    const to = (w: StoryWorld, where: ItemState['where']) => markNew(w, edit(w, (it) => { it.itemState(axe(w)).where = where }))
    const bag = { at: 'in' as const, container: BAG }
    // Out of a chest, or out of nowhere.
    const found = to(put(world, { at: 'in', container: chestOf('strongbox') }), bag)
    expect([found.fresh, markNew(world, put(world, bag)).fresh.length]).toEqual([[axe(found)], 1])
    expect(lookedAt(found, [axe(found)]).fresh).toEqual([])
    // What somebody of the party takes off, or what lay at home, is not new.
    expect([to(put(world, { at: 'carried', creature: ids['brana']! }), bag).fresh, to(put(world, { at: 'in', container: STASH }), bag).fresh]).toEqual([[], []])
    // Whatever leaves the bag is not new any more.
    expect(to(found, { at: 'in', container: chestOf('strongbox') }).fresh).toEqual([])
    expect(world.fresh).toEqual([])
  })
})

describe('stacks', () => {
  it('only the same things lie together, and magic makes a difference', () => {
    const { world } = set()
    const stacks = stacksOf(deps, itemsIn(world.game, chestOf('strongbox')))
    // A dagger costs 2 gp. As a +1 weapon: + 300 for masterwork + 2,000.
    expect(stacks.map((s) => [s.name, s.count, s.price])).toEqual([['+1 Dagger', 1, 230200], ['Dagger', 2, 200]])
    expect([...filled(stacks)]).toEqual(['weapons'])
  })
  it('sorts by category, name, price and price of the stack', () => {
    const { world } = set()
    const box = edit(world, (w) => { for (const item of ['item.leather', 'item.longsword', 'item.potion-of-cure-light-wounds']) addItem(w, { item }, { at: 'in', container: chestOf('strongbox') }); for (let i = 0; i < 20; i++) addItem(w, { item: 'item.dagger' }, { at: 'in', container: chestOf('strongbox') }) })
    const stacks = stacksOf(deps, itemsIn(box.game, chestOf('strongbox')))
    const by = (...a: Parameters<typeof sortStacks> extends [unknown, ...infer R] ? R : never) => sortStacks(stacks, ...a).map((s) => s.name)
    expect(by('name')).toEqual(['+1 Dagger', 'Dagger', 'Leather Armor', 'Longsword', 'Potion of Cure Light Wounds'].sort())
    // Potion 50 gp, longsword 15, leather 10, dagger 2; 22 daggers together 44.
    expect(by('price').slice(1).map((n) => n.split(' ')[0])).toEqual(['Potion', 'Longsword', 'Leather', 'Dagger'])
    expect(by('stack').slice(1).map((n) => n.split(' ')[0])).toEqual(['Potion', 'Dagger', 'Longsword', 'Leather'])
    expect(by('price', true).at(-1)).toBe('+1 Dagger')
    expect(sortStacks(stacks, 'category').map((s) => s.category)).toEqual(['weapons', 'weapons', 'weapons', 'armor', 'usable'])
  })
  it('counts money in coins', () => expect([123456, 5, 0, 150].map((n) => coins(n, content))).toEqual(['1,234 gp 5 sp 6 cp', '5 cp', '0 gp', '1 gp 5 sp']))
})

describe('a hidden chest', () => {
  const cache = SceneSchema.parse({
    ...scene, creatures: scene.creatures.slice(0, 1), objects: [{ kind: 'chest', key: 'cache', at: [3, 5], money: 7, hidden: 'digging' }],
    secrets: [{ key: 'digging', name: 'Fresh earth', at: [3, 5], dc: 10, range: 30 }],
  })
  const there = { ...deps, scene: cache }
  it('is not there for anybody until its secret is found', () => {
    const prepared = prepare(cache, content, { seed: 4 })
    const world = sceneWorld(there, prepared)
    const who = prepared.ids['brana']!
    expect(usesOf(world, cache, 'cache')).toEqual([])
    expect(statesShown(world, cache)).toEqual({ cache: 'unseen' })
    expect(act(world, { do: 'use', who, object: 'cache', how: 'open' }, there)).toEqual({ ok: false, because: 'there is no such thing' })
    const found = edit(world, (w) => reveal(w, 'digging', who))
    expect(statesShown(found, cache)).toEqual({ cache: 'closed' })
    const opened = act(found, { do: 'use', who, object: 'cache', how: 'open' }, there)
    if (!opened.ok) throw new Error(opened.because)
    expect(moneyIn(takeAll(opened.world, there, ['chest:cache']).world, BAG)).toBe(2700)
  })
  it('names a secret that exists', () => {
    expect(inspectScene(new Atlas({ ...cache, secrets: [] }, there.ground, content, () => ({ blocks: 'movement', x: 0.5, y: 0.35 }))).map((f) => f.code)).toContain('unknown-secret')
  })
})
describe('a chest', () => {
  it('is opened, looked into and closed; and stands in the way', () => {
    const { world, ids } = set()
    expect(usesOf(world, scene, 'strongbox')).toEqual(['open'])
    expect(act(world, { do: 'use', who: ids['brana']!, object: 'strongbox', how: 'open' }, deps)).toEqual({ ok: false, because: 'too far away' })
    let moved = act(world, { do: 'go', who: ids['brana']!, to: { x: 6, y: 3, layer: 0 }, near: true }, deps)
    if (!moved.ok) throw new Error(moved.because)
    moved = act(moved.world, { do: 'pass', beats: 60 }, deps)
    if (!moved.ok) throw new Error(moved.because)
    const { x, y } = moved.world.places[ids['brana']!]!
    expect(Math.abs(x - 6) < 0.5 && Math.abs(y - 3) < 0.35).toBe(false)
    const opened = act(moved.world, { do: 'use', who: ids['brana']!, object: 'strongbox', how: 'open' }, deps)
    if (!opened.ok) throw new Error(opened.because)
    expect(opened.events).toContainEqual({ type: 'looks', container: 'chest:strongbox', who: ids['brana'] })
    expect(usesOf(opened.world, scene, 'strongbox')).toEqual(['look', 'close'])
    const { world: rich } = takeAll(opened.world, deps, ['chest:strongbox'])
    expect(moneyIn(rich, BAG)).toBe(3200)
    // An empty chest stays empty, also after loading.
    expect(itemsIn(settlePlaces(rich, deps).game, 'chest:strongbox')).toEqual([])
  })
  it('that is new in the scene is filled in an older save too', () => {
    const { world } = set()
    const { [chestOf('strongbox')]: _, ...containers } = world.game.containers
    const old = { ...world, game: { ...world.game, containers, items: Object.fromEntries(Object.entries(world.game.items).filter(([, i]) => i.where.at !== 'in' || i.where.container !== 'chest:strongbox')) } }
    expect(names(settlePlaces(old, deps), 'chest:strongbox')).toEqual([['+1 Dagger', 1], ['Dagger', 2]])
  })
})

describe('the fallen', () => {
  const beaten = () => {
    const { world, ids } = set()
    const begun = beginFight(world, ['character.thug', 'character.poor'], deps)
    if (!begun.ok) throw new Error(begun.reason)
    const { state } = playOut(begun.state, content)
    expect(state.encounter!.winner).toBe('heroes')
    const dead = change(state, content, (w) => { for (const key of ['thug', 'poor']) w.creature(ids[key]!).dead = true }).state
    return { ids, before: world, world: endFight(world, dead, deps) }
  }
  it('can be searched where they lie: full, then looted; or empty from the start', () => {
    const { world, ids } = beaten()
    const [thug, poor] = [`body:${ids['thug']}`, `body:${ids['poor']}`]
    expect([lootState(world, thug), lootState(world, poor)]).toEqual(['full', 'empty'])
    expect(names(world, thug)).toContainEqual(['Potion of Cure Light Wounds', 1])
    expect(moneyIn(world, thug)).toBe(350)
    expect(world.piles[thug]).toMatchObject({ x: world.places[ids['thug']!]!.x, of: ids['thug'], name: 'Goblin 1' })
    const all = takeAll(world, deps, pilesWith(world, deps.ground, thug))
    const { world: after, found } = searched(all.world, [thug])
    expect(lootState(after, thug)).toBe('looted')
    expect(found).toEqual([ids['thug']])
    expect(searched(after, [thug]).found).toEqual([])
    expect(moneyIn(after, BAG)).toBe(2350)
    // Bodies stay, and whoever only looks has not taken anything.
    expect(lootState(searched(world, [thug]).world, thug)).toBe('full')
  })
  it('open together as far as the game says, but not through a wall and not if they are empty', () => {
    const { world } = set()
    const pile = (x: number, y: number) => ({ x, y, layer: 0, height: 0, facing: 0, name: 'Things', of: null, searched: false })
    const lie = (piles: Record<string, ReturnType<typeof pile>>) => edit({ ...world, piles }, (w) => { for (const id of Object.keys(piles)) if (id !== 'bare') addItem(w, { item: 'item.dagger' }, { at: 'in', container: id }) })
    // Ten feet are two squares, thirty are six.
    const there = lie({ here: pile(2, 6), close: pile(4, 6), far: pile(8, 6), farther: pile(8.5, 6), bare: pile(3, 6) })
    expect(pilesWith(there, deps.ground, 'here')).toEqual(['here', 'close'])
    expect(pilesWith(there, deps.ground, 'here', 30)).toEqual(['here', 'close', 'far'])
    const walled = SceneSchema.parse({ name: 'wall', size: [12, 12], walls: [{ asset: 'wall.stone', from: [5, 0], to: [5, 12] }], creatures: [] })
    expect(pilesWith(there, groundOf(walled, () => ({ blocks: 'sight', x: 0.5, y: 0.5 })), 'here', 30)).toEqual(['here', 'close'])
  })
  it('can be searched too if they are only unconscious, and take back what is left when they come round', () => {
    const { world: before, ids } = set()
    const thug = ids['thug']!
    const begun = beginFight(before, ['character.thug'], deps)
    if (!begun.ok) throw new Error(begun.reason)
    const down = change(begun.state, content, (w) => { w.damage({ target: thug, source: ids['brana']!, parts: [{ amount: w.hp(thug) + 1, type: 'slashing', label: 'test' }] }); w.state.encounter!.winner = 'heroes' }).state
    expect(down.creatures[thug]!.dead).toBe(false)
    const worn = Object.values(before.game.items).filter((i) => i.where.at === 'worn' && i.where.creature === thug)
    expect(worn.length).toBeGreaterThan(0)
    const host = storyHost(content)
    const world = arrivals(host.setFate(endFight(before, down, deps), 'character.thug', 'unconscious'), deps, ids)
    expect(lootState(world, `body:${thug}`)).toBe('full')
    expect(moneyIn(world, `body:${thug}`)).toBe(350)
    const [potion] = itemsIn(world.game, `body:${thug}`).filter((i) => i.base === 'item.potion-of-cure-light-wounds')
    const taken = moveItems(world, deps, BAG, [potion!.id])
    if (!taken.ok) throw new Error(taken.because)
    const awake = arrivals(host.setFate(taken.world, 'character.thug', 'alive'), deps, ids)
    expect(awake.piles).toEqual({})
    expect(worn.map((i) => awake.game.items[i.id]!.where)).toEqual(worn.map((i) => i.where))
    expect(moneyIn(awake, `purse:${thug}`)).toBe(350)
    expect(awake.game.items[potion!.id]!.where).toEqual({ at: 'in', container: BAG })
  })
  it('nothing is left on the grid, and what the party threw is back in the bag', () => {
    const { world, ids } = set()
    const armed = edit(world, (w) => { addItem(w, { item: 'item.javelin' }, { at: 'in', container: BAG }) })
    const javelin = itemsIn(armed.game, BAG).find((i) => i.base === 'item.javelin')!.id
    const begun = beginFight(armed, ['character.thug'], deps)
    if (!begun.ok) throw new Error(begun.reason)
    const thrown = change(begun.state, content, (w) => {
      w.itemState(javelin).where = { at: 'ground', point: { x: 8, y: 5, layer: 0 } }
      w.creature(ids['thug']!).dead = true
      const theirs = Object.values(w.state.items).find((i) => i.where.at === 'worn' && i.where.creature === ids['thug'])!
      theirs.where = { at: 'ground', point: { x: 3, y: 3, layer: 0 } }
      w.state.encounter!.winner = 'heroes'
    }).state
    const after = endFight(armed, thrown, deps)
    expect(Object.values(after.game.items).filter((i) => i.where.at === 'ground')).toEqual([])
    expect(after.game.items[javelin]!.where).toEqual({ at: 'in', container: BAG })
    expect(Object.keys(after.piles)).toEqual([`body:${ids['thug']}`])
  })
  it('one can put things down, and pick them up again', () => {
    const { world, ids } = set()
    const with_ = edit(world, (w) => { addItem(w, { item: 'item.longsword' }, { at: 'in', container: BAG }) })
    const sword = itemsIn(with_.game, BAG).find((i) => i.base === 'item.longsword')!.id
    const down = dropItems(with_, deps, ids['pell']!, [sword])
    if (!down.ok) throw new Error(down.because)
    expect(pileInReach(down.world, ids['pell']!, 'pile:1')).toBe(true)
    const up = takeAll(down.world, deps, ['pile:1'])
    expect(up.world.piles).toEqual({})
    expect(up.world.game.items[sword]!.where).toEqual({ at: 'in', container: BAG })
  })
})

it('goods can be tried on before anybody owns them, and nothing stays behind', () => {
  const { world, ids } = set()
  const worn = tryOn(world.game, content, ids['pell']!, { spec: { item: 'item.full-plate' } })!
  const ac = (state: StoryWorld['game']) => measures(state, content, ids['pell']!).find((m) => m.key === 'ac')!.value
  expect(worn.slot).toBe('armor')
  expect(ac(worn.state)).not.toBe(ac(world.game))
  expect(names(world, BAG).map(([name]) => name)).not.toContain('Full Plate')
})

describe('trade', () => {
  const entry = (more: Partial<Shelf>): Shelf => ({ id: 'x', item: 'item.longsword', count: null, price: null, asks: null, ratio: null, as: {}, ...more })
  const shop = (more: Partial<Shop> = {}): Shop => ({ merchant: 'merchant.smith', name: 'Smith', character: null, asks: 1, ratio: 0.5, goods: 1, articles: [], restock: null, shelf: [entry({ id: 'sword', count: 2 }), entry({ id: 'fine', as: { enhancement: 1 } })], ...more })
  const rich = () => edit(set().world, (w) => { container(w, BAG).money = 1_000_000 })
  const sword = (world: StoryWorld, s: Shop) => wares(world, deps, s).find((w) => w.entry === 'sword')!
  const must = (deal: ReturnType<typeof buy>) => { if (!deal.ok) throw new Error(deal.because); return deal }

  it('asks the price of the rulebook and pays half of it', () => {
    let world = rich()
    expect(wares(world, deps, shop()).map((w) => [w.name, w.price, w.left])).toEqual([['Longsword', 1500, 2], ['+1 Longsword', 231500, null]])
    const bought = must(buy(world, deps, shop(), sword(world, shop()), 2))
    world = bought.world
    expect(bought.event).toEqual({ type: 'bought', merchant: 'merchant.smith', item: 'item.longsword', count: 2, gold: 30 })
    expect(moneyIn(world, BAG)).toBe(997000)
    expect(sword(world, shop())).toBeUndefined()
    const bid = bids(world, deps, shop()).find((b) => b.name === 'Longsword')!
    expect(bid.price).toBe(750)
    const sold = must(sell(world, deps, shop(), bid.key, 1))
    // Back on the shelf, for the usual price.
    expect(wares(sold.world, deps, shop()).find((w) => w.entry === null)).toMatchObject({ name: 'Longsword', price: 1500, left: 1 })
    const again = must(buy(sold.world, deps, shop(), { key: bid.key, entry: null }))
    expect(itemsIn(again.world.game, 'merchant.smith')).toEqual([])
  })
  it('follows the terms of the merchant, of the article, and of the entry', () => {
    const world = edit(rich(), (w) => { addItem(w, { item: 'item.greataxe' }, { at: 'in', container: BAG }); addItem(w, { item: 'item.dagger' }, { at: 'in', container: BAG }); addItem(w, { item: 'item.leather' }, { at: 'in', container: BAG }) })
    const s = shop({
      asks: 1.2, ratio: 0.25, articles: [{ items: ['item.greataxe'], price: null, asks: null, ratio: 0.9, refuses: null }, { items: ['item.dagger'], price: null, asks: null, ratio: null, refuses: 'Too small.' }],
      shelf: [entry({ id: 'cheap', price: 4 }), entry({ id: 'exact', price: 10, asks: 1 })],
    })
    expect(wares(world, deps, s).map((w) => w.price)).toEqual([480, 1000])
    const bid = (name: string) => bids(world, deps, s).find((b) => b.name === name)!
    // A greataxe is worth 20 gp, leather armor 10.
    expect([bid('Greataxe').price, bid('Leather Armor').price, bid('Dagger').price, bid('Dagger').because]).toEqual([2160, 300, null, 'Too small.'])
  })
  it('nobody gets rich with something that is on sale', () => {
    const s = shop({ shelf: [entry({ id: 'sale', price: 1 })] })
    const { world } = must(buy(rich(), deps, s, { key: wares(rich(), deps, s)[0]!.key, entry: 'sale' }))
    expect(bids(world, deps, s).find((b) => b.spec.item === 'item.longsword' && b.name === 'Longsword')!.price).toBe(50)
  })
  it('fills the shelves again after a while', () => {
    const s = shop({ restock: 60 })
    let { world } = must(buy(rich(), deps, s, sword(rich(), s), 2))
    expect(sword(world, s)).toBeUndefined()
    world = edit(world, (w) => { w.state.clock += 10 })
    expect(sword(world, s).left).toBe(2)
  })
  describe('over the counter', () => {
    const with_ = (money: number, ...items: string[]) => edit(set().world, (w) => { container(w, BAG).money = money; for (const item of items) addItem(w, { item }, { at: 'in', container: BAG }) })
    const bid = (world: StoryWorld, name: string) => bids(world, deps, shop()).find((b) => b.name === name)!.key
    it('counts both sides against each other before anybody moves a coin', () => {
      // A greataxe is worth 20 gp and brings 10. Two longswords cost 15 each, and there are only 20 gp.
      const world = with_(2000, 'item.greataxe')
      const offer = { buys: [{ ...sword(world, shop()), count: 2 }], sells: [{ key: bid(world, 'Greataxe'), count: 1 }] }
      expect(buy(world, deps, shop(), sword(world, shop()), 2)).toEqual({ ok: false, because: 'there is not enough money' })
      // A longsword weighs 4 pounds, a greataxe 12.
      expect(quote(world, deps, shop(), offer)).toMatchObject({ get: 3000, give: 1000, after: 0, weight: load(world, deps).now - 4, problem: null })
      const done = trade(world, deps, shop(), offer)
      if (!done.ok) throw new Error(done.because)
      expect(moneyIn(done.world, BAG)).toBe(0)
      expect(done.events.map((e) => [e.type, e['item'], e['count'], e['gold']])).toEqual([['sold', 'item.greataxe', 1, 10], ['bought', 'item.longsword', 2, 30]])
      expect(names(done.world, 'merchant.smith')).toEqual([['Greataxe', 1]])
      expect(names(done.world, BAG)).toContainEqual(['Longsword', 2])
    })
    it('does nothing at all if something of it is not possible', () => {
      const world = with_(1000, 'item.dagger')
      const offer = { buys: [{ ...sword(world, shop()), count: 1 }], sells: [{ key: bid(world, 'Dagger'), count: 1 }] }
      // The dagger brings 1 gp.
      expect(quote(world, deps, shop(), offer)).toMatchObject({ after: -400, problem: 'money' })
      expect(trade(world, deps, shop(), offer)).toEqual({ ok: false, because: 'there is not enough money' })
      expect(trade(world, deps, shop(), { buys: [], sells: [{ key: bid(world, 'Dagger'), count: 9 }] })).toEqual({ ok: false, because: 'there are not that many' })
      expect(trade(world, deps, shop(), { buys: [], sells: [] })).toEqual({ ok: false, because: 'nothing lies on the counter' })
    })
    it('looks at the weight after both sides have their things', () => {
      const plate = shop({ shelf: [entry({ id: 'plate', item: 'item.full-plate' })] })
      let world = with_(10_000_000)
      const room = fits(world, deps, 50)
      world = edit(world, (w) => { for (let i = 0; i < room; i++) addItem(w, { item: 'item.full-plate' }, { at: 'in', container: BAG }) })
      const more = { ...wares(world, deps, plate)[0]!, count: 1 }
      expect(quote(world, deps, plate, { buys: [more], sells: [] }).problem).toBe('weight')
      const old = bids(world, deps, plate).find((b) => b.name === 'Full Plate')!.key
      expect(trade(world, deps, plate, { buys: [more], sells: [{ key: old, count: 1 }] }).ok).toBe(true)
      // Whoever carries too much already can still get rid of something.
      const heavy = edit(world, (w) => { for (let i = 0; i < 3; i++) addItem(w, { item: 'item.full-plate' }, { at: 'in', container: BAG }) })
      expect(quote(heavy, deps, plate, { buys: [more], sells: [{ key: old, count: 2 }] }).problem).toBeNull()
    })
  })
  it('remembers what is for sale until it is gone', () => {
    let world = edit(rich(), (w) => { for (let i = 0; i < 2; i++) addItem(w, { item: 'item.greataxe' }, { at: 'in', container: BAG }) })
    const { key } = bids(world, deps, shop()).find((b) => b.name === 'Greataxe')!
    world = forSale(world, deps, [key], true)
    expect(world.sale).toEqual([key])
    expect(forSale(world, deps, [key], false).sale).toEqual([])
    expect((JSON.parse(JSON.stringify(world)) as StoryWorld).sale).toEqual([key])
    world = must(sell(world, deps, shop(), key, 1)).world
    expect(world.sale).toEqual([key])
    expect(must(sell(world, deps, shop(), key, 1)).world.sale).toEqual([])
    const home = moveItems(world, deps, STASH, itemsIn(world.game, BAG).filter((i) => i.base === 'item.greataxe').map((i) => i.id))
    expect(home.ok && home.world.sale).toEqual([])
  })
  describe('trade goods', () => {
    const bagWith = (...items: string[]) => edit(rich(), (w) => { for (const item of items) addItem(w, { item }, { at: 'in', container: BAG }) })
    const stackIn = (world: StoryWorld, name: string, by = deps as Parameters<typeof stacksOf>[0]) => stacksOf(by, itemsIn(world.game, BAG)).find((s) => s.name === name)!
    it('are for sale by themselves, until the player says no', () => {
      let world = bagWith('item.salt', 'item.dagger')
      const salt = stackIn(world, 'Salt')
      const sold = (w: StoryWorld) => stacksOf(deps, itemsIn(w.game, BAG)).filter((s) => isForSale(w, deps, s)).map((s) => s.name)
      expect([salt.category, sold(world), world.sale]).toEqual(['goods', ['Salt'], []])
      world = forSale(world, deps, [salt.key], false)
      expect(sold(world)).toEqual([])
      // It counts for more of it too, and after loading.
      world = edit(JSON.parse(JSON.stringify(world)) as StoryWorld, (w) => { addItem(w, { item: 'item.salt' }, { at: 'in', container: BAG }) })
      expect(sold(world)).toEqual([])
      expect(sold(forSale(world, deps, [salt.key], true))).toEqual(['Salt'])
    })
    it('stay with the party if the story needs them', () => {
      const world = bagWith('item.salt')
      const quest = { ...deps, quest: (base: string) => base === 'item.salt', stays: (base: string) => base === 'item.salt' }
      const salt = stackIn(world, 'Salt', quest)
      expect([salt.category, isForSale(world, quest, salt)]).toEqual(['quest', false])
    })
    it('show together with everything else that is for sale, which stays with its own kind as well', () => {
      let world = bagWith('item.salt', 'item.greataxe')
      const axe = stackIn(world, 'Greataxe')
      world = forSale(world, deps, [axe.key], true)
      const sale = (s: typeof axe) => isForSale(world, deps, s)
      expect([showsAs(axe, 'goods', sale(axe)), showsAs(axe, 'weapons', sale(axe)), showsAs(axe, 'armor', sale(axe)), showsAs(axe, 'goods', false), showsAs(axe, null, false)]).toEqual([true, true, false, false, true])
      expect(kindsOf([axe], sale)).toEqual(new Set(['weapons', 'goods']))
      expect(kindsOf([axe], () => false)).toEqual(new Set(['weapons']))
    })
    // "Trade goods are the exception to the half-price rule": they are as good as money.
    it('bring all they are worth, and never more', () => {
      const world = bagWith('item.salt', 'item.greataxe')
      const price = (name: string, more: Partial<Shop> = {}) => bids(world, deps, shop(more)).find((b) => b.name === name)!.price
      expect([price('Salt'), price('Greataxe')]).toEqual([500, 1000])
      expect(price('Salt', { asks: 1.2 })).toBe(500)
      expect(price('Salt', { asks: 0.8 })).toBe(400)
      expect(price('Salt', { goods: 0.6 })).toBe(300)
      expect(price('Salt', { articles: [{ items: ['item.salt'], price: null, asks: null, ratio: 0.1, refuses: null }] })).toBe(50)
      expect(price('Salt', { articles: [{ items: ['item.salt'], price: 9, asks: null, ratio: null, refuses: null }] })).toBe(900)
    })
  })
  it('refuses what cannot be paid, carried or sold', () => {
    const { world } = set()
    expect(buy(world, deps, shop(), { key: wares(world, deps, shop())[1]!.key, entry: 'fine' })).toEqual({ ok: false, because: 'there is not enough money' })
    const quest = { ...deps, stays: () => true }
    const with_ = edit(world, (w) => { addItem(w, { item: 'item.longsword' }, { at: 'in', container: BAG }) })
    expect(bids(with_, quest, shop()).every((b) => b.price === null)).toBe(true)
  })
})

describe('the story and money', () => {
  const host = storyHost(content)
  it('earns, pays and asks', () => {
    let { world } = set()
    world = host.apply(world, { do: 'earn', with: { gold: 5.5 } }, null)
    expect(host.fact(world, 'money', host.party(world).main)).toBe(25.5)
    world = host.apply(world, { do: 'pay', with: { gold: 100 } }, null)
    expect(moneyIn(world, BAG)).toBe(0)
  })
  it('lays down what somebody had who is beaten without a fight, once', () => {
    const { world, ids } = set()
    const thug = `body:${ids['thug']}`
    const leave = (from: StoryWorld) => host.apply(from, { do: 'leave-behind', with: { character: 'character.thug' } }, null)
    const left = leave(world)
    expect([lootState(left, thug), moneyIn(left, thug), moneyIn(left, `purse:${ids['thug']}`)]).toEqual(['full', 350, 0])
    expect(names(left, thug)).toContainEqual(['Potion of Cure Light Wounds', 1])
    expect(left.piles[thug]).toMatchObject({ x: world.places[ids['thug']!]!.x, of: null, name: 'Goblin 1' })
    expect(leave(left)).toBe(left)
    // Nobody stands anywhere when a story is only played through: then the party has it.
    const got = leave({ ...world, places: {} })
    expect([moneyIn(got, BAG), got.piles]).toEqual([2350, {}])
    expect(itemsIn(got.game, BAG)).toHaveLength(itemsIn(world.game, BAG).length + itemsIn(left.game, thug).length)
  })
  it('finds real things in the stash of older saves', () => {
    const { world } = set()
    const old = { ...(host.save(world) as Record<string, unknown>), stash: { 'item.greatsword': 2 } }
    delete old['sale' as never]
    delete old['kept' as never]
    delete old['fresh' as never]
    const loaded = host.load(old as never)
    // Nothing an old save holds is new.
    expect([loaded.sale, loaded.kept, loaded.fresh]).toEqual([[], [], []])
    expect(itemsIn(loaded.game, STASH)).toHaveLength(2)
    expect('stash' in loaded).toBe(false)
  })
})

describe('wands', () => {
  it('are one stack only if they have the same charges, and cost by what is left', () => {
    const { world } = set()
    const full = edit(world, (w) => { container(w, 'box'); for (const charges of [undefined, undefined, 25]) addItem(w, { item: 'item.wand-of-sleep', ...(charges ? { charges } : {}) }, { at: 'in', container: 'box' }) })
    expect(names(full, 'box')).toEqual([['Wand of Sleep', 2], ['Wand of Sleep (25 of 50)', 1]])
    // 750 gold pieces, and half of it.
    expect(stacksOf(deps, itemsIn(full.game, 'box')).map((s) => s.price)).toEqual([75000, 37500])
  })
})

describe('weapon sets and the bag', () => {
  const SMITH: Shop = { merchant: 'merchant.smith', name: 'Smith', character: null, asks: 1, ratio: 0.5, goods: 1, articles: [], restock: null, shelf: [] }
  /** Brana has one of two daggers in her second set. */
  const ready = () => {
    const { world: before, ids } = set()
    const brana = ids['brana']!
    let dagger = ''
    let world = edit(before, (w) => { dagger = addItem(w, { item: 'item.dagger' }, { at: 'in', container: BAG }); addItem(w, { item: 'item.dagger' }, { at: 'in', container: BAG }) })
    const { list } = look(world.game, content, (w) => setsOf(w, brana))
    const done = execute(world.game, { type: 'arrange', actor: brana, sets: [list[0]!, { 'main-hand': dagger }], active: 0 }, content)
    if (done.status !== 'done') throw new Error('not done')
    world = { ...world, game: done.state }
    return { world, brana, dagger, others: itemsIn(world.game, BAG).filter((i) => i.base === 'item.dagger' && i.id !== dagger).map((i) => i.id) }
  }
  const WHY = 'it belongs to set II of Brana'
  it('what is ready in a set lies on its own and does not leave the bag', () => {
    const { world, brana, dagger, others } = ready()
    const daggers = stacksOf(deps, itemsIn(world.game, BAG), keeping(world.game)).filter((s) => s.spec.item === 'item.dagger')
    expect(daggers.map((s) => [s.items, s.keeper])).toEqual(expect.arrayContaining([[[dagger], { creature: brana, sets: [1] }], [others, undefined]]))
    expect(dropItems(world, deps, brana, [dagger])).toEqual({ ok: false, because: WHY })
    expect(moveItems(world, deps, STASH, [dagger])).toEqual({ ok: false, because: WHY })
    expect(moveItems(world, deps, STASH, others)).toMatchObject({ ok: true })
  })
  it('no merchant is offered it', () => {
    const { world, dagger } = ready()
    const all = bids(world, deps, SMITH).filter((b) => b.spec.item === 'item.dagger')
    expect(all.find((b) => b.items.includes(dagger))).toMatchObject({ price: null, because: `I${WHY.slice(1)}.` })
    expect(all.find((b) => !b.items.includes(dagger))!.price).toBe(100)
  })
  it('a story takes what nobody has ready first', () => {
    const { world, dagger, others } = ready()
    const host = storyHost(content)
    const less = host.take(world, 'item.dagger', others.length)
    expect(itemsIn(less.game, BAG).filter((i) => i.base === 'item.dagger').map((i) => i.id)).toEqual([dagger])
  })
  it('what somebody has lost is in their hand again once it is picked up', () => {
    const { world, brana } = ready()
    const held = (it: StoryWorld) => look(it.game, content, (w) => handsOf(w, brana))
    const before = held(world)
    const sword = before['main-hand']!
    const lost = edit(world, (w) => { container(w, 'box'); w.itemState(sword).where = { at: 'in', container: 'box' }; w.touch() })
    expect(held(lost)['main-hand']).toBeUndefined()
    expect(held(takeAll(lost, deps, ['box']).world)).toEqual(before)
  })
})
