import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { begin, BarSchema, bundle, defaultBar, everything, front, isGroup, join, keyOf, kit, lay, leap, prepare, PLACES, readBar, SceneSchema, stepIn, stepOn, takeIn, used, whatAt, offBar, type Bar, type Shortcut, type What } from '../src/index.ts'

// Letters stand for skills: each is an action of that name.
const s = (name: string): Shortcut => ({ kind: 'action', action: name })
const G = (...names: string[]): What => bundle(names.map(s))!
const bar = (...its: (What | null)[]): Bar => [...its, ...Array<null>(PLACES - its.length).fill(null)]
const [a, b, x] = [s('a'), s('b'), s('x')]
const group = (names: string, last: string): What => bundle([...names].map(s), s(last))!

test('two places change', () => expect(lay(bar(a, null, b), a, { slot: 2 }, { slot: 0 })).toEqual({ bar: bar(b, null, a), hand: null }))
test('from the book onto a full place: the old one is in the hand', () => expect(lay(bar(a), b, { slot: 0 }, null)).toEqual({ bar: bar(b), hand: a }))
test('two become a group, the first stays in front', () => expect(join(bar(a, b), b, { slot: 0 }, { slot: 1 })).toEqual(bar(group('ab', 'a'))))
test('groups lie in no group: they flow together', () => expect(join(bar(G('a', 'b'), G('b', 'c')), G('b', 'c'), { slot: 0 }, { slot: 1 })).toEqual(bar(G('a', 'b', 'c'))))
test('thirteen are too many, and what is in there already changes nothing', () => {
  const full = bar(G(...'abcdefghijkl'))
  expect(join(full, s('m'), { slot: 0 }, null)).toBeNull()
  expect(join(bar(G('a', 'b')), a, { slot: 0 }, null)).toBeNull()
})
test('one alone is no group', () => expect(offBar(bar(G('a', 'b')), { slot: 0, i: 0 })).toEqual(bar(b)))
test('out of a group onto an empty place', () => expect(lay(bar(G('a', 'b', 'c')), b, { slot: 1 }, { slot: 0, i: 1 })).toEqual({ bar: bar(G('a', 'c'), b), hand: null }))
test('out of a group onto a full place: what lay there is in the hand', () => expect(lay(bar(G('a', 'b', 'c'), x), b, { slot: 1 }, { slot: 0, i: 1 })).toEqual({ bar: bar(G('a', 'c'), b), hand: x }))
test('inside a group two change places, and the same one stays in front', () => {
  const done = lay(bar(G('a', 'b', 'c')), a, { slot: 0, i: 2 }, { slot: 0, i: 0 })!.bar
  expect(everything(done[0]!)).toEqual([s('c'), b, a])
  expect(front(done[0]!)).toEqual(a)
})
test('from outside into a group, at that place', () => expect(lay(bar(G('a', 'b'), x), x, { slot: 0, i: 1 }, { slot: 1 })).toEqual({ bar: bar(group('axb', 'a')), hand: null }))
test('what was used lies in front', () => {
  const next = used(bar(G('a', 'b'), x), b)
  expect(front(next[0]!)).toEqual(b)
  // Nothing changed: the same bar.
  expect(used(next, b)).toBe(next)
  expect(used(next, x)).toBe(next)
  expect(whatAt(next, { slot: 0, i: 0 })).toEqual(a)
})
test('up and down in one column, out at the bottom', () => {
  expect([stepIn(4, 0, 'up'), stepIn(4, 3, 'up'), stepIn(4, 0, 'down'), stepIn(4, 1, 'right')]).toEqual([1, 3, null, 1])
})
test('into a shorter column, and back', () => expect([stepIn(6, 3, 'right'), stepIn(6, 5, 'left'), stepIn(6, 1, 'left', true)]).toEqual([5, 1, 5]))
test('over empty places, and around', () => {
  const some = bar(a, null, b)
  expect([stepOn(some, 0, 1, false), stepOn(some, 2, 1, false), stepOn(some, 0, 1, true), leap(some, 0, 1, true)]).toEqual([2, 0, 1, 4])
  expect(leap(bar(a, null, null, null, null, b), 0, 1, false)).toBe(5)
})
test('what is new goes to a free place, or to its own kind when there is none', () => {
  expect(takeIn(bar(a), b)).toEqual(bar(a, b))
  const drink: Shortcut = { kind: 'potion', base: 'item.beer' }
  const more: Shortcut = { kind: 'potion', base: 'item.wine' }
  const full = [...Array.from({ length: 11 }, (_, i) => s(`s${i}`)), drink] as Bar
  expect(takeIn(full, more)[11]).toEqual(bundle([drink, more]))
})

// ---- bars of old saves: twenty places in two rows, without groups ----

const old = (...its: (Shortcut | null)[]) => [...its, ...Array<null>(20 - its.length).fill(null)]
test('an old bar keeps its first row where it was, and the second one fills up behind it', () => {
  const read = readBar(old(a, null, b, null, null, null, null, null, x, s('y')))!
  expect(read).toEqual(bar(a, x, b, s('y')))
})
test('an old bar that was full loses nothing: the second row goes into groups by what it is', () => {
  const row = Array.from({ length: 8 }, (_, i) => s(`f${i}`))
  const spells = Array.from({ length: 5 }, (_, i): Shortcut => ({ kind: 'spell', book: 'b', spell: `spell${i}`, level: 1 }))
  const rest: Shortcut[] = [...spells, { kind: 'trip' }, { kind: 'charge' }, { kind: 'order', order: 'search' }, { kind: 'potion', base: 'p' }, { kind: 'attack', hand: 'off-hand', thrown: false }, { kind: 'attack', hand: 'main-hand', thrown: true }, s('z')]
  const read = readBar([...row, ...rest])!
  expect(BarSchema.safeParse(read).success).toBe(true)
  expect(read.slice(0, 8)).toEqual(row)
  expect(read.flatMap(everything).map(keyOf).sort()).toEqual([...row, ...rest].map(keyOf).sort())
  expect(read.some((it) => isGroup(it) && it.of.length === 5 && it.of.every((o) => o.kind === 'spell'))).toBe(true)
})
test('a bar of today is read as it is, and nonsense is no bar', () => {
  const now = bar(G('a', 'b'), x)
  expect(readBar(JSON.parse(JSON.stringify(now)))).toEqual(now)
  expect([readBar([1, 2]), readBar(null), readBar(bar({ kind: 'group', of: [a, b], last: 7 })), readBar([a])]).toEqual([null, null, null, null])
})

// ---- the bar a hero begins with ----

const content = loadRules()
const party = (level: number) => {
  const scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: [...['fighter', 'rogue', 'cleric', 'wizard'].map((c, i) => ({ key: `k${i}`, hero: hero(c as 'fighter', level), at: [2, 2 + 2 * i] })), { key: 'o', monster: 'creature.ogre', at: [9, 4] }] })
  const begun = begin(scene, prepare(scene, content, { seed: 3 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  return begun.state
}
test('the first bar begins with the blow, has nothing twice, and a place left', () => {
  for (const level of [1, 4, 9]) {
    const state = party(level)
    for (const id of ['brana', 'pell', 'dagna', 'iselin']) {
      const first = defaultBar(kit(state, content, id))
      expect(BarSchema.safeParse(first).success, id).toBe(true)
      expect(first[0]).toMatchObject({ kind: 'attack', hand: 'main-hand' })
      const keys = first.flatMap(everything).map(keyOf)
      expect(new Set(keys).size).toBe(keys.length)
      expect(first).toContain(null)
    }
  }
  expect(defaultBar([])).toEqual(bar())
})
test('whoever casts finds the strongest spells beside the blow, and the others in groups', () => {
  const abilities = kit(party(4), content, 'iselin')
  const first = defaultBar(abilities)
  const spells = first.slice(1, 5).flatMap((it) => (it?.kind === 'spell' ? [it.level] : []))
  expect(spells).toHaveLength(4)
  expect(spells[0]).toBe(2)
  expect(spells).toEqual([...spells].sort((p, q) => q - p))
  const all = new Set(first.flatMap(everything).map(keyOf))
  const names = new Set(abilities.filter((it) => it.group === 'spell').map((it) => it.action))
  for (const name of names) expect(abilities.some((it) => it.action === name && all.has(it.key)), name!).toBe(true)
})
test('maneuvers and tactics of a fighter lie together', () => {
  const first = defaultBar(kit(party(4), content, 'brana'))
  const groups = first.filter(isGroup)
  expect(groups.some((g) => g.of.some((o) => o.kind === 'trip') && g.of.some((o) => o.kind === 'disarm'))).toBe(true)
  expect(groups.some((g) => g.of.every((o) => o.kind === 'order' || o.kind === 'delay'))).toBe(true)
})
