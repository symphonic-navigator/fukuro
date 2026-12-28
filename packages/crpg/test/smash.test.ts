// Chests that somebody strikes instead of opening them. A wooden chest has hardness 5 and 15 hit points in the rulebook.
import { describe, expect, it } from 'vitest'
import { addItem, BAG, blowOf, change, itemsIn, look, type ItemSpec } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { act, breakageOf, chestOf, groundOf, moneyIn, nameOfItem, prepare, SceneSchema, sceneWorld, specOf, strongest, takeAll, usesOf, type Order, type RunEvent, type RunSettings, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const POTION = { item: 'item.potion-of-haste' }
const play = (chest: object, { settings = {}, seed = 4, bag = [], matters = () => false, creatures = [] }: { settings?: Partial<RunSettings>; seed?: number; bag?: ItemSpec[]; matters?: (item: string) => boolean; creatures?: object[] } = {}) => {
  const scene = SceneSchema.parse({ name: 'smash', size: [14, 8], creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [3, 4] }, { key: 'pell', hero: hero('wizard', 1), at: [2, 2] }, ...creatures], objects: [{ kind: 'chest', key: 'box', name: 'Old box', at: [3, 3], state: 'locked', ...chest }] })
  const deps = { scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0.5, y: 0.5 })), settings, matters }
  const prepared = prepare(scene, content, { seed })
  let world: StoryWorld = sceneWorld(deps, prepared)
  let events: RunEvent[] = []
  world = { ...world, game: change(world.game, content, (w) => { for (const item of bag) addItem(w, item, { at: 'in', container: BAG }) }).state }
  const [mira, pell] = [prepared.ids['mira']!, prepared.ids['pell']!]
  return {
    scene, deps, mira, pell, get world() { return world }, get events() { return events }, uses: () => usesOf(world, scene, 'box'),
    order(order: Order): string | null { const done = act(world, order, deps); if (!done.ok) return done.because; [world, events] = [done.world, [...events, ...done.events]]; return null },
    smash(who = mira) { return this.order({ do: 'use', who, object: 'box', how: 'smash' }) },
    inside: () => itemsIn(world.game, chestOf('box')).map((i) => nameOfItem(content, specOf(i))),
    money: () => moneyIn(world, chestOf('box')),
  }
}

describe('a locked chest', () => {
  it('can be smashed open, and then one looks into it', () => {
    const t = play({ items: [POTION], breakage: 0, money: 3 })
    const before = t.world.game.clock
    expect(t.uses()).toEqual(['smash'])
    expect(t.smash()).toBeNull()
    expect(t.world.objects['box']).toBe('broken')
    expect(t.uses()).toEqual(['look'])
    expect(t.inside()).toEqual(['Potion of Haste'])
    expect(t.money()).toBe(300)
    expect(t.events).toContainEqual({ type: 'object', object: 'box', state: 'broken', by: t.mira })
    expect(t.events).toContainEqual({ type: 'looks', container: 'chest:box', who: t.mira })
    // Every blow takes a round, and one alone cannot do 20 points: 2d6 + 6 at most.
    const blows = t.events.find((e) => e.type === 'smashed')!.blows
    expect(blows).toBeGreaterThan(1)
    expect(t.world.game.clock - before).toBe(blows)
  })
  it('is not smashed by whoever has the key, nor when it is not locked, nor when the scene says no', () => {
    expect(play({ 'key-item': 'item.brass-key' }, { bag: [{ item: 'item.brass-key' }] }).uses()).toEqual(['unlock'])
    expect(play({ state: 'closed' }).uses()).toEqual(['open'])
    expect(play({ breaks: false }).uses()).toEqual([])
    expect(play({ stash: true }).uses()).toEqual([])
    expect(play({ breaks: false }).smash()).toBe('it is locked')
  })
  it('makes the key needless', () => {
    const t = play({ 'key-item': 'item.brass-key', dc: 20 })
    expect(t.uses()).toEqual(['pick', 'smash'])
  })
  it('holds against somebody too weak for it', () => {
    const t = play({ breaks: { hardness: 30 } })
    expect(t.smash()).toBe('nobody gets through that')
    expect(t.world.objects['box']).toBe('locked')
  })
  it('takes the strongest one', () => {
    const t = play({})
    expect(strongest(t.world, t.deps)).toBe(t.mira)
    const { least, most } = look(t.world.game, content, (w) => blowOf(w, t.mira))
    expect(least).toBeLessThan(most)
  })
  it('round by round it is one blow, and the marks of it stay', () => {
    const t = play({ breaks: { hp: 100 } })
    t.order({ do: 'rounds', on: true })
    expect(t.smash()).toBeNull()
    expect(t.world.objects['box']).toBe('locked')
    expect(t.world.worn['box']!.hp).toBeLessThan(100)
    expect(t.smash()).toBe('no time left in this round')
  })
  it('stops when somebody notices the party', () => {
    const t = play({ breaks: { hp: 5000 } }, { creatures: [{ key: 'g', monster: 'creature.goblin', at: [8, 4] }] })
    expect(t.smash()).toBeNull()
    expect(t.events.some((e) => e.type === 'noticed')).toBe(true)
    expect(t.world.objects['box']).toBe('locked')
  })
})

describe('what is in it', () => {
  it('breaks by the chance of the thing, else of the chest, else of the game', () => {
    const chest = (more: object) => SceneSchema.parse({ name: 'x', size: [4, 4], objects: [{ kind: 'chest', key: 'box', at: [1, 1], items: [{ ...POTION, breakage: 0.9 }, { item: 'item.dagger' }], ...more }] }).objects[0] as Parameters<typeof breakageOf>[0]
    const of = (more: object, spec?: ItemSpec) => breakageOf(chest(more), { breakage: 0.2 }, spec)
    expect(of({})).toBe(0.2)
    expect(of({ breakage: 0.6 })).toBe(0.6)
    expect(of({ breakage: 0 }, { item: 'item.dagger' })).toBe(0)
    expect(of({ breakage: 0.6 }, POTION)).toBe(0.9)
    expect(of({}, { item: 'item.longsword' })).toBe(0.2)
    expect(breakageOf(chest({}), undefined)).toBe(0.35)
  })
  it('leaves pieces with its name, worth nothing, and "take all" leaves them lying', () => {
    const t = play({ breakage: 1, money: 50, items: [{ item: 'item.dagger', enhancement: 1 }, POTION] })
    t.smash()
    expect(t.inside().sort()).toEqual(['Broken +1 Dagger', 'Broken Potion of Haste'])
    expect(t.money()).toBe(0)
    expect(t.events.find((e) => e.type === 'smashed')).toMatchObject({ broken: true, lost: ['+1 Dagger', 'Potion of Haste'], money: 5000 })
    const before = itemsIn(t.world.game, BAG).length
    const all = takeAll(t.world, t.deps, [chestOf('box')])
    expect(all.left).toBe(0)
    expect(itemsIn(all.world.game, BAG)).toHaveLength(before)
  })
  it('is safe if the story needs it, or if it is a key', () => {
    const t = play({ breakage: 1, items: [POTION, { item: 'item.brass-key' }, { item: 'item.dagger' }] }, { matters: (item) => item === 'item.potion-of-haste' })
    t.smash()
    expect(t.inside().sort()).toEqual(['Brass Key', 'Broken Dagger', 'Potion of Haste'])
  })
  it('is decided by the dice of the game: about as often as it says, coins in tenths', () => {
    let [lost, copper] = [0, 0]
    for (let seed = 1; seed <= 60; seed++) {
      const t = play({ breakage: 0.3, money: 10, items: Array.from({ length: 5 }, () => POTION) }, { seed })
      t.smash()
      const smashed = t.events.find((e) => e.type === 'smashed')!
      lost += smashed.lost.length
      copper += smashed.money
      expect(smashed.money % 100).toBe(0)
      expect(t.money()).toBe(1000 - smashed.money)
    }
    expect(lost / 300).toBeGreaterThan(0.2)
    expect(lost / 300).toBeLessThan(0.4)
    expect(copper / 60000).toBeGreaterThan(0.2)
    expect(copper / 60000).toBeLessThan(0.4)
  })
  it('comes out the same after loading', () => {
    const run = () => { const t = play({ breakage: 0.5, money: 10, items: [POTION, POTION, POTION] }); t.smash(); return [t.inside(), t.money()] }
    expect(run()).toEqual(run())
  })
})
