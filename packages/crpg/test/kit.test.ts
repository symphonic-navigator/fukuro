import { currentActor, execute } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { begin, BarSchema, clearSlot, defaultBar, freeSlot, keyOf, kit, prepare, putInBar, SceneSchema, type Ability } from '../src/index.ts'

const content = loadRules()
const fight = (...creatures: object[]) => {
  const scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: creatures.map((c, i) => ({ key: `k${i}`, ...c })) })
  const begun = begin(scene, prepare(scene, content, { seed: 3 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  return begun.state
}
const party = () => fight({ hero: hero('fighter', 4), at: [2, 2] }, { hero: hero('rogue', 4), at: [2, 4] }, { hero: hero('cleric', 4), at: [2, 6] }, { hero: hero('wizard', 4), at: [2, 8] }, { monster: 'creature.ogre', at: [9, 4] })
const names = (list: Ability[], group: Ability['group']) => list.filter((a) => a.group === group).map((a) => a.name)

test('everybody can be asked what they can do, whoever has the turn', () => {
  const state = party()
  for (const id of ['brana', 'pell', 'dagna', 'iselin', 'ogre']) {
    const all = kit(state, content, id)
    expect(all.length, id).toBeGreaterThan(8)
    expect(new Set(all.map((a) => a.key)).size, id).toBe(all.length)
  }
  // At level 4: a greatsword, Power Attack and Cleave.
  const brana = kit(state, content, 'brana')
  expect(names(brana, 'attack')).toContain('Greatsword')
  expect(names(brana, 'stance')).toContain('Power Attack')
  expect(names(brana, 'ability')).toContain('Cleave')
  expect(names(kit(state, content, 'iselin'), 'spell')).toContain('Magic Missile')
  expect(kit(state, content, 'nobody')).toEqual([])
})
test('one who waits for the turn sees what the next turn brings, not what the last one left', () => {
  let state = party()
  const actor = currentActor(state.encounter!)!
  const defend = (id: string) => kit(state, content, id).find((a) => a.name === 'Total defense')!
  const result = execute(state, { type: 'total-defense', actor }, content)
  if (result.status !== 'done') throw new Error('no')
  state = result.state
  expect(defend(actor).problem).toBe('the standard action is used')
  const ended = execute(state, { type: 'end-turn', actor }, content)
  if (ended.status !== 'done') throw new Error('no')
  state = ended.state
  expect(defend(actor).problem).toBeNull()
})
test('searching is a tactic that costs a move action', () => {
  const state = party()
  const actor = currentActor(state.encounter!)!
  const search = () => kit(state, content, actor).find((a) => a.name === 'Search')!
  expect(search()).toMatchObject({ group: 'tactic', cost: 'move', problem: null, shortcut: { kind: 'order', order: 'search' } })
  // Without a move action and without a standard action to give up for one, there is no time left.
  Object.assign(state.encounter!.turns[actor]!, { move: 0, standard: 0 })
  expect(search().problem).toMatch(/move action/)
})
test('a shortcut to the main hand means whatever is in it', () => {
  const state = party()
  const attack = kit(state, content, 'brana').find((a) => a.name === 'Greatsword')!
  expect(attack.shortcut).toEqual({ kind: 'attack', hand: 'main-hand', thrown: false })
  expect(state.items[attack.weapon!]!.base).toBe('item.greatsword')
})
test('potions of a kind are one entry with a number', () => {
  const potion = { item: 'item.potion-of-cure-light-wounds' }
  const spec = hero('fighter', 1)
  const state = fight({ hero: { ...spec, equipment: [...spec.equipment!, potion, potion] }, at: [2, 2] }, { monster: 'creature.orc', at: [9, 4] })
  expect(kit(state, content, 'brana').filter((a) => a.group === 'potion')).toMatchObject([{ left: 2, shortcut: { kind: 'potion', base: potion.item } }])
})
test('the first bar has attacks above and spells below, the strongest first, and nothing twice', () => {
  const state = party()
  for (const id of ['brana', 'pell', 'dagna', 'iselin']) {
    const bar = defaultBar(kit(state, content, id))
    expect(BarSchema.safeParse(bar).success).toBe(true)
    const keys = bar.flatMap((s) => (s ? [keyOf(s)] : []))
    expect(new Set(keys).size).toBe(keys.length)
    expect(bar[0]).toMatchObject({ kind: 'attack', hand: 'main-hand' })
  }
  // The wheel is the first eight: a wizard finds the strongest spells there.
  const spells = defaultBar(kit(state, content, 'iselin')).slice(0, 5).flatMap((s) => (s?.kind === 'spell' ? [s.level] : []))
  expect(spells).toHaveLength(4)
  expect(spells[0]).toBe(2)
  expect(spells).toEqual([...spells].sort((a, b) => b - a))
})
test('on the road everybody still knows what they can do, and what of it is of use there', () => {
  const state = { ...party(), encounter: null }
  for (const id of ['brana', 'iselin']) {
    const before = kit(party(), content, id).map((a) => a.key)
    expect(kit(state, content, id).map((a) => a.key).sort()).toEqual(before.sort())
  }
  const why = (id: string) => Object.fromEntries(kit(state, content, id).map((a) => [a.name, a.problem]))
  // An attack begins a fight. A charge needs one.
  expect(why('brana')).toMatchObject({ Greatsword: null, 'Power Attack': null, Charge: 'only in a fight', Cleave: 'only in a fight', 'Total defense': 'only in a fight' })
  expect(why('dagna')).toMatchObject({ Bless: null, 'Shield of Faith': null, 'Cure Light Wounds': null, 'Hold Person': 'only in a fight', 'Spiritual Weapon': 'only in a fight' })
  expect(why('iselin')).toMatchObject({ 'Magic Missile': 'only in a fight' })
  expect(kit(state, content, 'nobody')).toEqual([])
})
test('slots take, change places and let go', () => {
  const bar = defaultBar([]).map(() => null) as ReturnType<typeof defaultBar>
  const [a, b] = [{ kind: 'charge' }, { kind: 'trip' }] as const
  const one = putInBar(putInBar(bar, 3, a), 4, b)
  expect([one[3], one[4], freeSlot(one)]).toEqual([a, b, 0])
  const swapped = putInBar(one, 4, a, 3)
  expect([swapped[3], swapped[4]]).toEqual([b, a])
  expect(clearSlot(swapped, 4)[4]).toBeNull()
  expect(putInBar(one, 99, a)).toBe(one)
})
test('keys do not depend on the order in which a shortcut was written', () => {
  expect(keyOf({ kind: 'spell', book: 'b', spell: 's', level: 1 })).toBe(keyOf({ level: 1, spell: 's', kind: 'spell', book: 'b' }))
})
test('scrolls and wands of a kind are one entry, with the chance to make them work', () => {
  const iselin = hero('wizard', 1)
  const state = fight({ hero: { ...iselin, equipment: [...iselin.equipment!, { item: 'item.scroll-of-fireball' }, { item: 'item.scroll-of-fireball' }, { item: 'item.wand-of-sleep', charges: 7 }] }, at: [2, 2] }, { monster: 'creature.ogre', at: [9, 4] })
  const all = kit(state, content, 'iselin')
  // Caster level 1 against 5 + 1: a 5 or more.
  expect(all.find((a) => a.name === 'Scroll of Fireball')).toMatchObject({ group: 'device', left: 2, chance: 80, cost: 'standard', shortcut: { kind: 'device', base: 'item.scroll-of-fireball' } })
  expect(all.find((a) => a.name === 'Wand of Sleep')).toMatchObject({ left: 7, chance: null, cost: '1-round' })
  // What may fail does not go into the row by itself.
  const bar = defaultBar(all).filter((s) => s?.kind === 'device')
  expect(bar).toEqual([{ kind: 'device', base: 'item.wand-of-sleep' }])
  expect(BarSchema.parse(defaultBar(all))).toEqual(defaultBar(all))
})
