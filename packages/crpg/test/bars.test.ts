import type { GameState } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import {
  atHand, begin, below, blank, choose, everything, familiesOf, freshPages, front, familyGroup, idOf, isGroup, keyOf, kit, lower, lowerBar, membersOf, nameOfPage, prepare, readBars, resolve, SceneSchema, shows, strikesSlowly, takeIn, titleOf, used, type Ability, type Bar, type Shortcut,
} from '../src/index.ts'

const content = loadRules()
const NAMES = ['brana', 'pell', 'dagna', 'iselin']
function party(level: number): GameState {
  const scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: [...['fighter', 'rogue', 'cleric', 'wizard'].map((c, i) => ({ key: `k${i}`, hero: hero(c as 'fighter', level), at: [2, 2 + 2 * i] })), { key: 'o', monster: 'creature.ogre', at: [9, 4] }] })
  const begun = begin(scene, prepare(scene, content, { seed: 3 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  return begun.state
}
const calm = (state: GameState): GameState => ({ ...state, encounter: null })
const places = (state: GameState, id: string, turns = true) => lower(kit(state, content, id), content, { turns, slow: strikesSlowly(state, content, id) })
const names = (of: readonly Shortcut[]) => of.map((s) => (s.kind === 'spell' ? s.spell : s.kind === 'action' ? s.action : s.kind === 'order' ? s.order : s.kind))
/** A spell somebody has. `left`: null as often as they like. */
const spell = (id: string, level: number, left: number | null = 1): Ability => {
  const shortcut: Shortcut = { kind: 'spell', book: 'b', spell: `action.${id}`, level }
  return { key: keyOf(shortcut), shortcut, group: 'spell', name: content.action(`action.${id}`).name, text: '', cost: 'standard', left, problem: left === 0 ? 'no such spell left today' : null, nobody: null, on: null, range: 0, action: `action.${id}`, weapon: null, item: null, spell: { book: 'b', level, dc: 12, failure: 0 } }
}
const potion = (name: string): Ability => { const shortcut: Shortcut = { kind: 'potion', base: `item.${name}` }; return { ...spell('bless', 1), key: keyOf(shortcut), shortcut, group: 'potion', spell: null } }
const titles = (bar: Bar) => bar.filter(Boolean).map((it) => titleOf(it, content) ?? idOf(front(it)!))

// ---- the lower row ----

test('the same thing lies at the same place for everybody', () => {
  const state = party(5)
  for (const id of NAMES) {
    const row = places(state, id)
    expect(row, id).toHaveLength(12)
    expect(row[0]![0], id).toMatchObject({ kind: 'attack', hand: 'main-hand' })
    expect(names(row[2]!), id).toEqual(expect.arrayContaining(['trip', 'disarm', 'bull-rush']))
    expect(names(row[7]!), id).toEqual(expect.arrayContaining(['total-defense', 'withdraw', 'delay', 'search']))
    expect(names(row[8]!), id).toContain('action.fight-defensively')
    const keys = row.flat().map(keyOf)
    expect(new Set(keys).size, id).toBe(keys.length)
  }
})
test('whatever belongs below lies there, and everything else is offered for the upper row', () => {
  const state = party(5)
  for (const id of NAMES) {
    const all = kit(state, content, id)
    const low = new Set(places(state, id).flat().map(idOf))
    for (const a of all) expect(low.has(idOf(a.shortcut)), `${id} ${a.name}`).toBe(below(a.shortcut, content))
  }
})
test('Charge is the second place; who strikes slowly and has attack cantrips finds these there', () => {
  const state = party(5)
  for (const id of ['brana', 'pell', 'dagna']) expect(names(places(state, id)[1]!), id).toEqual(['charge'])
  expect(names(places(state, 'iselin')[1]!)).toContain('action.ray-of-frost')
  expect(names(places(state, 'iselin')[2]!)).toContain('charge')
})
test('what is paid from one store shares a place, and an empty place stays empty', () => {
  const state = party(5)
  const cleric = places(state, 'dagna')
  expect(names(cleric[4]!)).toEqual(['action.channel-healing-selective', 'action.channel-destruction'])
  expect(names(cleric[3]!)).toContain('action.stabilize')
  expect(places(state, 'pell')[10]).toEqual([])
  expect(places(state, 'brana')[4]).toEqual([])
})
test('switches lie by what they do: more armor here, harder blows there', () => {
  const state = party(5)
  // The second one has a place of its own, one press away, as long as one is free.
  expect(places(state, 'brana').slice(9, 12).map(names)).toEqual([['action.power-attack'], ['action.cleave'], []])
  expect(names(places(state, 'iselin')[9]!)).toEqual(['cast-defensively'])
})
test('all little blessings at once, but only while nobody counts turns', () => {
  const abilities = [spell('guidance', 0, null), spell('resistance', 0, null)]
  const all: Ability = { ...abilities[0]!, shortcut: { kind: 'order', order: 'little-blessings' }, group: 'ability' }
  const of = (turns: boolean) => names(lower([...abilities, all], content, { turns, slow: false })[6]!)
  expect(of(false)).toEqual(['little-blessings', 'action.guidance', 'action.resistance'])
  expect(of(true)).toEqual(['action.guidance', 'action.resistance'])
})
test('what helps skills alone is no use in a fight and lies behind the other blessings', () => {
  const abilities = [spell('enhanced-diplomacy', 0, null), spell('guidance', 0, null), spell('virtue', 0, null)]
  expect(names(lower(abilities, content, { turns: true, slow: false })[6]!)).toEqual(['action.guidance', 'action.virtue', 'action.enhanced-diplomacy'])
})
test('the place of the little blessings remembers one for real time and one for turns', () => {
  const [a, b] = [spell('guidance', 0, null).shortcut, spell('resistance', 0, null).shortcut]
  const row = [...Array.from({ length: 6 }, () => []), [a, b], ...Array.from({ length: 5 }, () => [])]
  const fronts = { '6 turns': keyOf(b) }
  expect(front(lowerBar(row, fronts, true)[6])).toEqual(b)
  expect(front(lowerBar(row, fronts, false)[6])).toEqual(a)
})

// ---- groups that fill themselves ----

test('everybody begins with one page of groups, and nothing lies there twice', () => {
  for (const level of [1, 4, 9]) for (const id of NAMES) {
    const all = kit(party(level), content, id)
    const pages = freshPages(all, content)
    expect(pages).toHaveLength(1)
    const lies = pages[0]!.slots.flatMap(everything).map(idOf)
    expect(new Set(lies).size).toBe(lies.length)
    expect(new Set(lies)).toEqual(new Set(all.filter((a) => !below(a.shortcut, content)).map((a) => idOf(a.shortcut))))
    expect(pages[0]!.slots.every((it) => it === null || isGroup(it))).toBe(true)
  }
  expect(freshPages([], content)).toEqual([{ slots: blank() }])
})
test('themes follow from what a spell does', () => {
  const abilities = [spell('grease', 1), spell('hungry-pit', 5), spell('web', 2), spell('create-pit', 2), spell('fireball', 3), spell('scorching-ray', 2), spell('sleep', 1), spell('bane', 1), spell('bless', 1), spell('haste', 3), spell('shield', 1), spell('summon-monster-1', 1), spell('spiritual-weapon', 2), spell('prayer', 3), spell('dispel-magic', 3)]
  const of = (id: string) => membersOf(id, abilities, content).map((a) => a.name)
  expect(of('ground')).toEqual(['Grease', 'Web', 'Create Pit', 'Hungry Pit'])
  expect(of('many')).toEqual(['Fireball'])
  expect(of('one')).toEqual(['Scorching Ray', 'Spiritual Weapon'])
  expect(of('hold')).toEqual(['Sleep', 'Bane'])
  expect(of('all')).toEqual(['Bless', 'Haste', 'Prayer'])
  expect(of('each')).toEqual(['Shield'])
  expect(of('use')).toEqual(['Summon Monster I', 'Dispel Magic'])
})
test('variants of one spell are found by what they do, and have a group from two on', () => {
  const cures = [spell('cure-light-wounds', 1), spell('cure-moderate-wounds', 2), spell('cure-serious-wounds', 3)]
  expect(familiesOf(cures.slice(0, 1), content).map((f) => f.name)).toEqual(['Healing'])
  expect(familiesOf(cures, content).map((f) => f.name)).toContain('Cure Wounds')
  expect(titles(freshPages(cures, content)[0]!.slots)).toEqual(['Cure Wounds'])
  // One word in common is not enough: a bull has nothing to do with an eagle, nor a web with a pit.
  expect(familiesOf([spell('bulls-strength', 2), spell('eagles-splendor', 2)], content).map((f) => f.name)).toEqual(['Blessings for one'])
})
test('a spell that can be cast at several levels is there once', () => {
  const abilities = [spell('sleep', 2, 3), spell('sleep', 1, 4), spell('sleep', 3, 2)]
  expect(everything(freshPages(abilities, content)[0]!.slots[0])).toEqual([abilities[1]!.shortcut])
})
test('something new goes into its group, and nothing else moves', () => {
  const old = [spell('grease', 1), spell('fireball', 3)]
  const pages = freshPages(old, content)
  const now = [...old, spell('web', 2)]
  expect(takeIn(pages, now[2]!, now, content)).toBe(pages)
  expect(everything(resolve(pages[0]!.slots[1]!, now, content))).toEqual([old[0], now[2]].map((a) => a!.shortcut))
  // The first of its kind begins its group on a free place.
  const more = [...now, spell('bless', 1)]
  expect(titles(takeIn(pages, more[3]!, more, content)[0]!.slots)).toEqual(['Hurts many', 'Ground that holds them', 'Blessings for all'])
})
test('a theme that was taken off does not come back: a new spell comes alone, and a potion not at all', () => {
  const old = [spell('grease', 1), potion('potion-of-cure-light-wounds')]
  const pages = [{ slots: blank() }]
  const web = spell('web', 2)
  expect(takeIn(pages, web, [...old, web], content)[0]!.slots[0]).toEqual(web.shortcut)
  const drink = potion('potion-of-bless')
  expect(takeIn(pages, drink, [...old, drink], content)).toBe(pages)
})
test('without a free place there is another page', () => {
  const [sleep, web] = [spell('sleep', 1), spell('web', 2)]
  const pages = takeIn([{ slots: blank().map(() => sleep.shortcut) }], web, [sleep, web], content)
  expect(pages).toHaveLength(2)
  expect(everything(pages[1]!.slots[0])).toEqual([web.shortcut])
})
test('the order of the player stays, and a group with nobody left stays where it is', () => {
  const [a, b, c] = [spell('grease', 1), spell('web', 2), spell('create-pit', 2)]
  const mine = { ...familyGroup('ground', [a, b], content)!, of: [b.shortcut, a.shortcut], last: 1 }
  expect(resolve(mine, [a, b, c], content)).toEqual({ ...mine, of: [b, a, c].map((it) => it.shortcut) })
  expect(resolve(mine, [], content)).toBe(mine)
})
test('a page is called what most of it is', () => {
  const abilities = [spell('grease', 1), spell('web', 2), spell('sleep', 1)]
  expect(nameOfPage({ slots: [...abilities.map((a) => a.shortcut), ...blank()].slice(0, 12) }, abilities, content)).toBe('Ground that holds them')
  expect(nameOfPage({ slots: blank() }, abilities, content)).toBe('Empty')
})

// ---- the player's choice, and who stands in ----

const cures = (light: number, moderate: number, serious: number) => [spell('cure-light-wounds', 1, light), spell('cure-moderate-wounds', 2, moderate), spell('cure-serious-wounds', 3, serious)]
const chosen = (i: number) => ({ ...familyGroup('=action.cure-light-wounds', cures(1, 1, 1), content)!, last: i })
test('used up, the closest weaker variant stands in, and after a rest the choice is back', () => {
  const [light, moderate, serious] = cures(2, 2, 0).map((a) => a.shortcut)
  expect(shows(chosen(2), cures(2, 2, 0), content)).toEqual({ front: moderate, wanted: serious })
  expect(shows(chosen(2), cures(2, 0, 0), content)).toEqual({ front: light, wanted: serious })
  expect(shows(chosen(0), cures(0, 1, 1), content)).toEqual({ front: moderate, wanted: light })
  expect(shows(chosen(2), cures(2, 2, 1), content)).toEqual({ front: serious, wanted: null })
  expect(shows(chosen(2), cures(0, 0, 0), content)).toEqual({ front: serious, wanted: null })
})
test('using what stands in changes no choice, using something else by choice does', () => {
  const bar: Bar = [chosen(2), ...blank().slice(1)]
  const light = cures(1, 1, 1)[0]!.shortcut
  expect(used(bar, light, cures(1, 1, 0))).toBe(bar)
  expect(used(bar, light, cures(1, 1, 1))[0]).toMatchObject({ last: 0 })
  expect(choose(bar, 0, 1)[0]).toMatchObject({ last: 1 })
})
test('in a theme nobody stands in for anybody: a web is no pit', () => {
  const abilities = [spell('web', 2, 0), spell('create-pit', 2, 1)]
  const group = familyGroup('ground', abilities, content)!
  expect(shows(group, abilities, content)).toEqual({ front: abilities[0]!.shortcut, wanted: null })
})
test('without a slot of its level a spell takes the next higher one', () => {
  const abilities = [spell('sleep', 1, 0), spell('sleep', 2, 3)]
  const group = familyGroup('hold', abilities, content)!
  expect(shows(group, abilities, content)).toEqual({ front: abilities[1]!.shortcut, wanted: abilities[0]!.shortcut })
  expect(atHand(group, abilities)).toEqual([abilities[1]!.shortcut])
})

// ---- what things bring ----

test('what only a worn thing brings lies in the upper row, and its switches stay below', () => {
  const said = [
    { id: 'action.cinch', name: 'Cinch', cost: 'swift', target: { kind: 'self' }, uses: 'cinch', heal: { dice: '1d8', bonus: 1 } },
    { id: 'action.hop', name: 'Hop', cost: 'swift', target: { kind: 'self' }, heal: { dice: '1d4', bonus: 0 } },
    { id: 'feature.cinch', name: 'Cinch', text: 'T.', kind: 'item-property', resources: { cinch: { max: 1, per: 'rest' } }, actions: ['action.cinch', 'action.power-attack'] },
    { id: 'feature.hop', name: 'Hop', text: 'T.', kind: 'item-property', actions: ['action.hop'] },
    { id: 'item.cinch', name: 'Cinch', slot: 'belt', features: ['feature.cinch'], price: 1, weight: 1 },
    { id: 'item.hop', name: 'Hop', slot: 'feet', features: ['feature.hop'], price: 1, weight: 1 },
  ]
  const own = rulesContent([...loadDefinitions(), ...said.map((data) => ({ data, source: 'test' }))])
  const wearing = (...items: string[]) => {
    const brana = hero('fighter', 1)
    const scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: [{ key: 'k', hero: { ...brana, equipment: [...(brana.equipment ?? []), ...items.map((item) => ({ item }))] }, at: [2, 2] }, { key: 'o', monster: 'creature.ogre', at: [9, 4] }] })
    const begun = begin(scene, prepare(scene, own, { seed: 3 }), own, () => ({ blocks: 'none', x: 0, y: 0 }))
    if (!begun.ok) throw new Error(begun.reason)
    return kit(begun.state, own, 'brana')
  }
  const [bare, one, two] = [wearing(), wearing('item.cinch'), wearing('item.cinch', 'item.hop')]
  const cinch: Shortcut = { kind: 'action', action: 'action.cinch' }
  const hop: Shortcut = { kind: 'action', action: 'action.hop' }
  expect(below(cinch, own)).toBe(false)
  expect(below({ kind: 'action', action: 'action.power-attack' }, own)).toBe(true)
  expect(lower(one, own, { turns: true, slow: false })).toEqual(lower(bare, own, { turns: true, slow: false }))
  // Nothing of her own: the row begins with the belt, and boots find their way to it.
  const empty = freshPages(bare, own)
  expect(empty[0]!.slots.every((it) => it === null)).toBe(true)
  const pages = takeIn(empty, one.find((a) => a.key === keyOf(cinch))!, one, own)
  expect(pages).toEqual(freshPages(one, own))
  expect(front(pages[0]!.slots[0]!)).toEqual(cinch)
  expect(titleOf(pages[0]!.slots[0], own)).toBe('What you wear')
  expect(everything(resolve(pages[0]!.slots[0]!, two, own))).toEqual([cinch, hop])
})

// ---- what was kept ----

test('a row from before there were two: the upper things stay in place, the others lie below now', () => {
  const [sleep, web, mend] = [spell('sleep', 1).shortcut, spell('web', 2).shortcut, spell('guidance', 0).shortcut]
  const row: Bar = [{ kind: 'attack', hand: 'main-hand', thrown: false }, sleep, { kind: 'group', of: [{ kind: 'trip' }, web, mend], last: 0 }, ...blank().slice(3)]
  const { x, y } = readBars({ x: row, y: [{ kind: 'charge' }, ...blank().slice(1)] }, content) as Record<string, { pages: { slots: Bar }[] | null; known: string[] | null }>
  expect(x!.pages![0]!.slots.slice(0, 4)).toEqual([null, sleep, web, null])
  expect(x!.known).toBeNull()
  expect(y).toEqual({ pages: null, known: [], fronts: {} })
})
test('bars of today are read as they were kept, and nonsense is left out', () => {
  const now = { pages: [{ slots: [chosen(1), ...blank().slice(1)], mark: 'fight' }], known: ['a'], fronts: { 2: 'x' } }
  expect(readBars(JSON.parse(JSON.stringify({ x: now, y: 3, z: { pages: [] } })), content)).toEqual({ x: now })
  expect(readBars(null, content)).toEqual({})
})
test('between fights a cleric can give all little blessings at once', () => {
  const state = calm(party(1))
  const all = kit(state, content, 'dagna')
  const small = all.filter((a) => ['action.guidance', 'action.resistance'].includes(a.action ?? '') && a.shortcut.kind === 'spell')
  expect(all.some((a) => a.key === keyOf({ kind: 'order', order: 'little-blessings' }))).toBe(small.length > 1)
})
