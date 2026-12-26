import { describe, expect, it } from 'vitest'
import { hero, rulesContent } from '../src/index.ts'
import { loadDefinitions } from '../src/node.ts'
import { addHero, addItem, addMonster, atHand, BAG, bagSize, change, container, equip, inSlot, itemsIn, loadGame, look, newGame, putInto, removeContainer, saveGame, stow, unequip, weightIn, worthOf, type World } from '@fukuro/rules'

const content = rulesContent(loadDefinitions())
const set = () => change(newGame({ fingerprint: content.fingerprint }), content, (w) => {
  const brana = addHero(w, hero('fighter', 3))
  const iselin = addHero(w, hero('wizard', 3))
  w.state.party.push({ creature: brana, as: 'active' }, { creature: iselin, as: 'reserve' })
  const orc = addMonster(w, 'creature.orc')
  return { brana, iselin, orc }
})
const run = <T>(state: ReturnType<typeof set>['state'], edit: (w: World) => T) => change(state, content, edit)

describe('the shared bag', () => {
  it('takes what a member of the party puts away, and everybody of the party reaches it', () => {
    const { state, result: { brana, iselin, orc } } = set()
    const after = run(state, (w) => {
      const sword = inSlot(w, brana, 'main-hand')!.id
      unequip(w, sword)
      const axe = inSlot(w, orc, 'main-hand')!.id
      unequip(w, axe)
      return { sword, axe, mine: atHand(w, iselin).map((i) => i.id), theirs: atHand(w, orc).map((i) => i.id) }
    })
    const { sword, axe, mine, theirs } = after.result
    expect(after.state.items[sword]!.where).toEqual({ at: 'in', container: BAG })
    expect(after.state.items[axe]!.where).toEqual({ at: 'carried', creature: orc })
    expect(mine).toContain(sword)
    expect(theirs).toContain(axe)
    expect(theirs).not.toContain(sword)
  })
  it('gives back what somebody puts on, and gets what was in the way', () => {
    const { state, result: { brana } } = set()
    const { state: after, result: [old, rapier] } = run(state, (w) => {
      const [old, rapier] = [inSlot(w, brana, 'main-hand')!.id, addItem(w, { item: 'item.rapier' }, { at: 'in', container: BAG })]
      equip(w, brana, rapier, 'main-hand')
      return [old, rapier]
    })
    expect(after.items[rapier]!.where).toMatchObject({ at: 'worn', creature: brana })
    expect(after.items[old]!.where).toEqual({ at: 'in', container: BAG })
  })
  it('holds what the whole roster can lift, with the numbers of the rulebook', () => {
    // Heavy load: Strength 10 is 100 pounds, 18 is 300. Above 29 every ten points make it four times as much.
    const lift = (str: number, size: 'medium' | 'small' | 'large' = 'medium') => run(set().state, (w) => { const id = addMonster(w, 'creature.orc'); Object.assign(w.creature(id), { size, scores: { ...w.creature(id).scores, str } }); w.touch(); return w.stat(id, 'carry').total }).result
    expect([lift(10), lift(18), lift(29), lift(30), lift(10, 'small'), lift(10, 'large')]).toEqual([100, 300, 1400, 1600, 75, 200])
    const { state, result: { brana, iselin } } = set()
    const [both, one, dead] = run(state, (w) => {
      const both = [bagSize(w), w.stat(brana, 'carry').total + w.stat(iselin, 'carry').total]
      const one = w.stat(brana, 'carry').total
      w.creature(iselin).dead = true
      return [both, one, bagSize(w)] as const
    }).result
    expect(both[0]).toBe(both[1])
    expect(dead).toBe(one)
  })
})
describe('containers', () => {
  it('hold things and money, keep magic, and go away with all that is in them', () => {
    const { state } = set()
    const { state: full, result: id } = run(state, (w) => {
      const id = addItem(w, { item: 'item.longsword', enhancement: 1, properties: ['feature.flaming'] }, { at: 'ground', point: null })
      container(w, 'chest:a').money = 1250
      putInto(w, 'chest:a', id)
      return id
    })
    expect(itemsIn(full, 'chest:a')).toMatchObject([{ id, enhancement: 1, properties: ['feature.flaming'] }])
    expect(weightIn(full, content, 'chest:a')).toBe(4)
    const loaded = loadGame(saveGame(full), content)
    expect(loaded.ok && loaded.state).toEqual(full)
    const { state: gone } = run(full, (w) => removeContainer(w, 'chest:a'))
    expect(gone.containers).toEqual({ [BAG]: { money: 0 } })
    expect(gone.items[id]).toBeUndefined()
    expect(Object.values(gone.instances).some((i) => i.bearer.id === id)).toBe(false)
  })
  it('of saves in format 3: what heroes carried lies in the bag, monsters keep theirs', () => {
    const { state, result: { brana, orc } } = set()
    const ids = run(state, (w) => { const [a, b] = [brana, orc].map((creature) => addItem(w, { item: 'item.dagger' }, { at: 'carried', creature })); return [a!, b!] })
    const old = JSON.parse(saveGame(ids.state))
    old.version = old.state.formatVersion = 3
    delete old.state.containers
    const loaded = loadGame(JSON.stringify(old), content)
    if (!loaded.ok) throw new Error(loaded.problems.join())
    expect(ids.result.map((id) => loaded.state.items[id]!.where)).toEqual([{ at: 'in', container: 'bag' }, { at: 'carried', creature: orc }])
    expect(loaded.state.containers).toEqual({ bag: { money: 0 } })
  })
  it('stow puts things where they belong', () => {
    const { state, result: { brana, orc } } = set()
    const places = run(state, (w) => [brana, orc].map((who) => { const id = addItem(w, { item: 'item.club' }, { at: 'ground', point: null }); stow(w, who, id); return w.itemState(id).where })).result
    expect(places).toEqual([{ at: 'in', container: BAG }, { at: 'carried', creature: orc }])
  })
})
describe('worth, by the rulebook, in gold', () => {
  const gold = (spec: Parameters<typeof worthOf>[1]) => worthOf(content, spec)! / 100
  it.each([
    ['a longsword', { item: 'item.longsword' }, 15],
    ['a masterwork longsword', { item: 'item.longsword', masterwork: true }, 315],
    ['a +1 longsword', { item: 'item.longsword', enhancement: 1 }, 2315],
    ['a +2 longsword', { item: 'item.longsword', enhancement: 2 }, 8315],
    ['a +1 flaming longsword', { item: 'item.longsword', enhancement: 1, properties: ['feature.flaming'] }, 8315],
    ['a +1 holy longsword', { item: 'item.longsword', enhancement: 1, properties: ['feature.holy'] }, 18315],
    ['a +1 full plate', { item: 'item.full-plate', enhancement: 1 }, 2650],
    ['a masterwork heavy shield', { item: 'item.heavy-shield', masterwork: true }, 170],
    ['a potion', { item: 'item.potion-of-cure-light-wounds' }, 50],
  ])('%s', (_, spec, price) => expect(gold(spec)).toBe(price))
})
it('look can read the bag', () => { const { state } = set(); expect(look(state, content, (w) => bagSize(w))).toBeGreaterThan(0) })
