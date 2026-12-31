// Items that belong to a thing in the world: keys, and whatever else is put somewhere.
import { describe, expect, it } from 'vitest'
import { addItem, BAG, change, itemsIn, type ItemSpec } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import type { Shop } from '@fukuro/story'
import { act, bids, groundOf, inspectScene, isNeedless, Atlas, prepare, SceneSchema, sceneWorld, storyItems, usesOf, type ObjectState, type Order, type OtherScenes, type RunEvent, type StoryWorld } from '../src/index.ts'

const ITEMS = storyItems([
  { data: { id: 'item.rusty-key', name: 'Rusty key', summary: 'For one lock.', fits: 'one' } },
  { data: { id: 'item.master-key', name: 'Master key', summary: 'For every lock of the house.', fits: 'many', price: 5 } },
  { data: { id: 'item.ruby', name: 'Ruby', summary: 'It looks back.', price: 100 } },
], { has: () => false })
const content = rulesContent(loadDefinitions(), ITEMS)
const footprint = (asset: string) => ({ blocks: asset.startsWith('wall') ? 'sight' as const : 'none' as const, x: 0.5, y: 0.5 })

const play = (objects: object[], bag: ItemSpec[], more: object = {}) => {
  const scene = SceneSchema.parse({ name: 'links', size: [14, 8], creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [3, 4] }, { key: 'pell', hero: hero('rogue', 9), at: [2, 2] }], objects, ...more })
  const ground = groundOf(scene, footprint)
  const deps = { scene, ground, content }
  const prepared = prepare(scene, content, { seed: 4 })
  let world: StoryWorld = sceneWorld(deps, prepared)
  let events: RunEvent[] = []
  const give = (item: ItemSpec) => { world = { ...world, game: change(world.game, content, (w) => { addItem(w, item, { at: 'in', container: BAG }) }).state } }
  bag.forEach(give)
  const [mira, pell] = [prepared.ids['mira']!, prepared.ids['pell']!]
  return {
    scene, ground, mira, pell, give, get world() { return world }, get events() { return events },
    uses: (key: string) => usesOf(world, scene, key),
    has: (base: string) => itemsIn(world.game, BAG).filter((i) => i.base === base).length,
    order(order: Order): string | null {
      const done = act(world, order, deps)
      if (!done.ok) return done.because
      ;[world, events] = [done.world, [...events, ...done.events]]
      return null
    },
    walk(who: string, x: number, y: number) {
      const no = this.order({ do: 'go', who, to: ground.locate(x, y, 0)! })
      for (let i = 0; i < 600 && world.walks[who]; i++) this.order({ do: 'pass', beats: 1 })
      return no
    },
  }
}
const chest = (more: object = {}) => ({ kind: 'chest', key: 'box', name: 'Old box', at: [3, 3], state: 'locked', 'key-item': 'item.rusty-key', ...more })
const KEY = { item: 'item.rusty-key' }

describe('a key', () => {
  it('opens its chest, and is gone', () => {
    const t = play([chest()], [KEY])
    expect(t.uses('box')).toEqual(['unlock'])
    expect(t.order({ do: 'use', who: t.mira, object: 'box', how: 'unlock' })).toBeNull()
    expect(t.world.objects['box']).toBe('open')
    expect(t.has('item.rusty-key')).toBe(0)
    expect(t.events).toContainEqual({ type: 'used-item', who: t.mira, object: 'box', item: 'item.rusty-key', gone: true })
    expect(t.events).toContainEqual({ type: 'looks', container: 'chest:box', who: t.mira })
  })
  it('without it, the chest stays shut, unless somebody smashes it', () => {
    const t = play([chest()], [])
    expect(t.uses('box')).toEqual(['smash'])
    expect(play([chest({ breaks: false })], []).uses('box')).toEqual([])
    expect(t.order({ do: 'use', who: t.mira, object: 'box', how: 'unlock' })).toBe('it is locked')
  })
  it('only one goes, if there are two of them', () => {
    const t = play([chest(), chest({ key: 'other', at: [3, 6] })], [KEY, KEY])
    t.order({ do: 'use', who: t.mira, object: 'box', how: 'unlock' })
    expect(t.has('item.rusty-key')).toBe(1)
  })
  it('that fits many stays', () => {
    const t = play([chest({ 'key-item': 'item.master-key' })], [{ item: 'item.master-key' }])
    t.order({ do: 'use', who: t.mira, object: 'box', how: 'unlock' })
    expect(t.world.objects['box']).toBe('open')
    expect(t.has('item.master-key')).toBe(1)
    expect(t.events).toContainEqual({ type: 'used-item', who: t.mira, object: 'box', item: 'item.master-key', gone: false })
  })
  it('is not carried on when the lock has been picked', () => {
    const t = play([chest({ dc: 1 })], [KEY])
    expect(t.uses('box')).toEqual(['unlock', 'pick'])
    for (let i = 0; i < 20 && t.world.objects['box'] === 'locked'; i++) expect(t.order({ do: 'use', who: t.pell, object: 'box', how: 'pick' })).toBeNull()
    expect(t.world.objects['box']).toBe('closed')
    expect(t.has('item.rusty-key')).toBe(0)
  })
  it('that turns up too late is gone at the next look into the chest', () => {
    const t = play([chest({ state: 'open' })], [KEY])
    t.order({ do: 'use', who: t.mira, object: 'box', how: 'look' })
    expect(t.has('item.rusty-key')).toBe(0)
  })
  it('stays as long as another lock here still waits for it', () => {
    const t = play([chest({ state: 'open' }), chest({ key: 'other', at: [3, 6] })], [KEY])
    t.order({ do: 'use', who: t.mira, object: 'box', how: 'look' })
    expect(t.has('item.rusty-key')).toBe(1)
  })
  it('opens a door on the way, and one key does not open two', () => {
    const wall = (x: number) => [{ asset: 'wall.stone', from: [x, 0], to: [x, 3] }, { asset: 'wall.stone', from: [x, 5], to: [x, 8] }]
    const door = (key: string, x: number) => ({ kind: 'door', key, from: [x, 3], to: [x, 5], state: 'locked', 'key-item': 'item.rusty-key' })
    const t = play([door('first', 6), door('second', 10)], [KEY], { walls: [...wall(6), ...wall(10)] })
    t.walk(t.mira, 13, 4)
    expect([t.world.objects['first'], t.world.objects['second']]).toEqual(['open', 'locked'])
    expect(t.has('item.rusty-key')).toBe(0)
    expect(t.world.places[t.mira]!.x).toBeLessThan(10)
  })
})

describe('a key that is found', () => {
  const later = (objects: object[], states: StoryWorld['objects'], item = 'item.rusty-key', others?: OtherScenes, left: object = {}) => {
    const t = play(objects, [])
    return isNeedless({ ...t.world, objects: { ...t.world.objects, ...states }, left: left as never }, { scene: t.scene, content }, item, others)
  }
  it('is of no use once its lock is open, whoever has opened it, or broken it', () => {
    expect(later([chest()], {})).toBe(false)
    for (const state of ['closed', 'open', 'broken'] as const) expect(later([chest()], { box: state })).toBe(true)
  })
  it('is of use as long as one of its locks is shut', () => expect(later([chest(), chest({ key: 'other', at: [3, 6] })], { box: 'open' })).toBe(false))
  it('is kept if nobody knows what it is for', () => expect(later([], {})).toBe(false))
  it('is kept if its lock was never shut: the story may still lock it', () => expect(later([chest({ state: 'open' })], {})).toBe(false))
  it('is kept if it fits many, or is no key', () => {
    expect(later([chest({ 'key-item': 'item.master-key' })], { box: 'open' }, 'item.master-key')).toBe(false)
    expect(later([chest({ 'key-item': 'item.ruby' })], { box: 'open' }, 'item.ruby')).toBe(false)
  })
  it('may belong to a lock in another scene', () => {
    const mill = SceneSchema.parse({ name: 'mill', size: [8, 8], creatures: [], objects: [chest()] })
    const others: OtherScenes = { names: ['mill'], find: () => mill }
    const been = (state: ObjectState) => ({ mill: { run: { objects: { box: state } } } })
    expect(later([], {}, 'item.rusty-key', others)).toBe(false)
    expect(later([], {}, 'item.rusty-key', others, been('locked'))).toBe(false)
    expect(later([], {}, 'item.rusty-key', others, been('open'))).toBe(true)
    expect(later([chest({ key: 'here' })], { here: 'open' }, 'item.rusty-key', others)).toBe(false)
  })
})

describe('something that is put to a thing', () => {
  const statue = (more: object = {}) => ({ kind: 'device', key: 'statue', name: 'Statue', asset: 'prop.statue', at: [3, 3], 'with-item': { item: 'item.ruby', words: 'Put the ruby in', does: [{ set: 'crypt', to: 'open' }] }, ...more })
  const crypt = { kind: 'door', key: 'crypt', from: [9, 3], to: [9, 5], state: 'locked' }
  it('does what it says, once, and is used up', () => {
    const t = play([statue(), crypt], [{ item: 'item.ruby' }, { item: 'item.ruby' }])
    expect(t.uses('statue')).toEqual(['put'])
    expect(t.order({ do: 'use', who: t.mira, object: 'statue', how: 'put' })).toBeNull()
    expect(t.world.objects['crypt']).toBe('open')
    expect(t.has('item.ruby')).toBe(1)
    expect(t.uses('statue')).toEqual([])
  })
  it('an ordinary thing is not taken away because the door is open anyway', () => {
    const t = play([{ ...crypt, from: [3, 3], to: [4, 3], state: 'open', 'with-item': { item: 'item.ruby', does: [{ set: 'crypt', to: 'open' }] } }], [{ item: 'item.ruby' }])
    t.order({ do: 'use', who: t.mira, object: 'crypt', how: 'close' })
    expect(t.has('item.ruby')).toBe(1)
  })
  it('comes before what the thing does otherwise', () => {
    const t = play([{ kind: 'lever', key: 'lever', at: [3, 3], does: [], 'with-item': { item: 'item.ruby' } }], [{ item: 'item.ruby' }])
    expect(t.uses('lever')).toEqual(['put', 'pull'])
  })
})

it('no merchant buys what belongs to a thing', () => {
  const t = play([chest()], [KEY, { item: 'item.master-key' }, { item: 'item.ruby' }])
  // Even one who has set a price for everything.
  const shop: Shop = { merchant: 'merchant.m', name: 'M', asks: 1, ratio: 0.5, goods: 1, restock: null, shelf: [], articles: [{ items: ['item.rusty-key', 'item.master-key'], price: 5, asks: null, ratio: null, refuses: null }] } as never
  const of = (name: string) => bids(t.world, { content }, shop).find((b) => b.name === name)
  expect(of('Rusty key')).toMatchObject({ price: null, because: 'Nobody would pay for this.' })
  expect(of('Master key')).toMatchObject({ price: null, because: 'Nobody would pay for this.' })
  expect(of('Ruby')!.price).toBeGreaterThan(0)
})

describe('the check of a scene', () => {
  const faults = (objects: object[]) => {
    const t = play(objects, [])
    return inspectScene(new Atlas(t.scene, t.ground, content, footprint)).filter((f) => f.where.startsWith('objects.')).map((f) => [f.severity, f.code, f.where])
  }
  it('says when the item does not exist', () => expect(faults([chest({ 'key-item': 'item.nothing' })])).toEqual([['fault', 'unknown-item', 'objects.box']]))
  it('says when a key can be sold', () => expect(faults([chest({ 'key-item': 'item.ruby' })])).toEqual([['hint', 'key-for-sale', 'objects.box']]))
  it('says when something made for one thing belongs to two', () => expect(faults([chest(), chest({ key: 'other', at: [3, 6] })])).toEqual([['hint', 'key-for-two', 'objects.other']]))
  it('says when it sets something that is not there, or cannot be so', () => {
    expect(faults([{ kind: 'lever', key: 'lever', at: [3, 3], 'with-item': { item: 'item.ruby', does: [{ set: 'gone', to: 'open' }, { set: 'lever', to: 'open' }] } }]))
      .toEqual([['fault', 'unknown-object', 'objects.lever'], ['fault', 'no-such-state', 'objects.lever']])
  })
})
