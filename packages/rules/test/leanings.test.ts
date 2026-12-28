// A number between two ends, such as from evil to good. The numbers here are those of the definition below.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { alignmentWord, change, checkContent, CORE, defineHandler, leanOf, leanOfParty, loadGame, saveGame } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const LIGHT = 'leaning.light'
const light = {
  id: LIGHT, name: 'Light', low: { name: 'Dark' }, high: { name: 'Light' },
  steps: [{ id: 'shining', name: 'Shining', look: 'sun', from: 40, until: 25 }, { id: 'shaded', name: 'Shaded', from: -40, until: -25 }],
  alignment: [{ letter: 'G', from: 50, until: -20 }, { letter: 'E', from: -50, until: 20 }],
}
const LEAN = defineHandler({ name: 'lean', on: ['creature.died', 'leaning.changed'], doc: 'Test.', params: z.strictObject({ by: z.number() }), run(ctx) { ctx.lean(ctx.self, LIGHT, ctx.params.by) } })
const HALVE = defineHandler({ name: 'halve', on: 'leaning.changing', doc: 'Test.', run(_ctx, event) { event.by /= 2 } })
const extra = [
  { id: 'feature.stubborn', name: 'Stubborn', kind: 'feat', on: { 'leaning.changing': { handler: 'halve' } } },
  { id: 'feature.glow', name: 'Glow', kind: 'feat', modifiers: [{ stat: 'save.all', value: 'floor(leaning.light / 10)' }, { stat: 'attack', value: 2, when: { is: 'shining' } }] },
  { id: 'feature.slayer', name: 'Slayer', kind: 'feat', modifiers: [{ stat: 'attack', value: 3, when: { 'target-is': 'shaded' } }] },
]
const withLeaning = (leaning: object = light, ...more: object[]) => contentOf(pack('test', [...definitions, ...extra, leaning, ...more], [...handlers, LEAN, HALVE]))
const content = withLeaning()
const setUp = (more: object = {}, c = content) => { const t = new Table(c); return { t, id: t.hero(soldier('Ada', more)) } }
const lean = (t: Table, id: string, by: number) => t.edit((w) => w.lean(id, LIGHT, by))
const now = (t: Table, id: string) => leanOf(t.state.creatures[id]!, t.content.leaning(LIGHT))

describe('the value', () => {
  it('begins at the start, moves, and stops at the ends', () => {
    const { t, id } = setUp()
    expect(now(t, id)).toEqual({ value: 0, steps: [] })
    expect([lean(t, id, 30), lean(t, id, 90), lean(t, id, 5), lean(t, id, -250)]).toEqual([30, 100, 100, -100])
  })
  it('says what has happened, and nothing if nothing has', () => {
    const { t, id } = setUp()
    lean(t, id, 95)
    expect(t.happened('leaning')).toMatchObject([{ who: id, leaning: LIGHT, by: 95, value: 95, entered: ['shining'], left: [], alignment: 'NG' }])
    lean(t, id, 20)
    expect(t.happened('leaning')).toMatchObject([{ by: 5, value: 100, entered: [], alignment: null }])
    lean(t, id, 20)
    expect(t.happened('leaning')).toEqual([])
  })
  it('can begin elsewhere for a hero, and far enough out that shows in the alignment', () => {
    const begin = (value: number) => { const { t, id } = setUp({ leanings: { [LIGHT]: value }, alignment: 'LG' }); return [now(t, id), t.state.creatures[id]!.alignment] }
    expect(begin(-20)).toEqual([{ value: -20, steps: [] }, 'LG'])
    expect(begin(-60)).toEqual([{ value: -60, steps: ['shaded'] }, 'LE'])
  })
  it('averages over the party, without the reserve and the dead', () => {
    const t = new Table(content)
    const ids = [60, 20, 100, 100].map((value, i) => t.hero(soldier(`Hero ${i}`, { leanings: { [LIGHT]: value } })))
    t.edit((w) => { w.state.party = ids.map((creature, i) => ({ creature, as: i === 2 ? 'reserve' : 'active' })); w.creature(ids[3]!).dead = true })
    expect(t.look((w) => leanOfParty(w, LIGHT))).toBe(40)
  })
})

describe('steps', () => {
  it('are reached at one line and left at another, so nobody flickers', () => {
    const { t, id } = setUp()
    const steps = (by: number) => { lean(t, id, by); return now(t, id).steps }
    expect([steps(39), steps(1), steps(-15), steps(-1), steps(15), steps(1)]).toEqual([[], ['shining'], ['shining'], [], [], ['shining']])
    expect([steps(-79), steps(-1), steps(15), steps(1)]).toEqual([[], ['shaded'], ['shaded'], []])
  })
  it('give features for as long as one stands there, from the start on', () => {
    const own = withLeaning({ ...light, steps: [{ id: 'shining', name: 'Shining', from: 40, until: 25, features: ['feature.brave'] }] })
    const { t, id } = setUp({ leanings: { [LIGHT]: 40 } }, own)
    const has = () => t.has(id, 'feature.brave')
    const start = has()
    lean(t, id, -15)
    const edge = has()
    lean(t, id, -1)
    const gone = has()
    lean(t, id, 50)
    expect([start, edge, gone, has()]).toEqual([true, true, false, true])
  })
  it('count in conditions, for the bearer and for the other side', () => {
    const { t, id } = setUp({ feats: ['feature.glow', 'feature.slayer'] })
    const other = t.monster('creature.brute')
    const attack = () => t.stat(id, 'attack', { target: other })
    const before = attack()
    lean(t, id, 40)
    expect(attack()).toBe(before + 2)
    lean(t, other, -40)
    expect(attack()).toBe(before + 5)
  })
})

it('the value can be used in arithmetic', () => {
  const { t, id } = setUp({ feats: ['feature.glow'] })
  const before = t.stat(id, 'save.will')
  lean(t, id, 30)
  expect(t.stat(id, 'save.will')).toBe(before + 3)
  lean(t, id, -60)
  expect(t.stat(id, 'save.will')).toBe(before - 3)
})

describe('good and evil', () => {
  const path = (alignment: string, ...by: number[]) => {
    const { t, id } = setUp({ alignment })
    return by.map((n) => { lean(t, id, n); return t.state.creatures[id]!.alignment })
  }
  it('somebody good stays good for a while, and has to earn it back', () => {
    expect(path('LG', -20, -1, 21, 49, 1)).toEqual(['LG', 'LN', 'LN', 'LN', 'LG'])
  })
  it('goes all the way to evil, and leaves order and chaos alone', () => {
    expect(path('CG', -49, -1, 70, 1)).toEqual(['CN', 'CE', 'CE', 'CN'])
    expect(path('N', 50, -100)).toEqual(['NG', 'NE'])
  })
  it('stays as it is if the designer says nothing about it', () => {
    const { t, id } = setUp({ alignment: 'LG' }, withLeaning({ ...light, alignment: [] }))
    lean(t, id, -100)
    expect(t.state.creatures[id]!.alignment).toBe('LG')
  })
  it('a second leaning can do the same for order and chaos', () => {
    const word = { id: 'leaning.word', name: 'Word', low: { name: 'Broken' }, high: { name: 'Kept' }, alignment: [{ letter: 'L', from: 50, until: 0 }, { letter: 'C', from: -50, until: 0 }] }
    const { t, id } = setUp({ alignment: 'NG' }, withLeaning(light, word))
    t.edit((w) => w.lean(id, 'leaning.word', -50))
    expect([t.state.creatures[id]!.alignment, now(t, id).value]).toEqual(['CG', 0])
  })
})

describe('where somebody begins', () => {
  const pole = { ...light, alignment: [{ letter: 'G', from: 35, until: 25, at: 60 }, { letter: 'E', from: -35, until: -25, at: -60 }] }
  const begin = (alignment: string, more: object = {}) => setUp({ alignment, ...more }, withLeaning(pole))
  it('follows from the alignment, and nothing of it is kept until it moves', () => {
    expect(['LG', 'N', 'CE'].map((a) => { const { t, id } = begin(a); return [now(t, id).value, t.state.creatures[id]!.leanings] })).toEqual([[60, {}], [0, {}], [-60, {}]])
  })
  it('is also where the first move starts, and the letter goes when the value has', () => {
    const { t, id } = begin('LG')
    expect([lean(t, id, -35), t.state.creatures[id]!.alignment, lean(t, id, -1), t.state.creatures[id]!.alignment]).toEqual([25, 'LG', 24, 'LN'])
  })
  it('can be said for one hero, and then the letter follows', () => {
    const { t, id } = begin('LG', { leanings: { [LIGHT]: -40 } })
    expect([now(t, id).value, t.state.creatures[id]!.alignment]).toEqual([-40, 'LE'])
  })
  it('is known in words, only for what the leaning decides', () => {
    const [good, none] = [pole, { ...light, alignment: [] }].map((l) => withLeaning(l).leaning(LIGHT))
    expect([alignmentWord(good!, 'LG'), alignmentWord(good!, 'CN'), alignmentWord(good!, 'N'), alignmentWord(good!, 'NE'), alignmentWord(none!, 'LG')]).toEqual(['Good', 'Neutral', 'Neutral', 'Evil', null])
  })
})

describe('the end', () => {
  const ENDS: object[] = []
  const HEAR = defineHandler({ name: 'hear', on: 'leaning.ended', doc: 'Test.', run(_ctx, event) { ENDS.push({ who: event.who, end: event.end, main: event.main }) } })
  const hearing = contentOf(pack('test', [...definitions, { ...light, on: { 'leaning.ended': { handler: 'hear' } } }], [...handlers, HEAR]))
  it('is told once on arrival, with whose story it is, and again only after somebody has left it', () => {
    const t = new Table(hearing)
    const [ada, bo] = [t.hero(soldier('Ada')), t.hero(soldier('Bo'))] as [string, string]
    t.edit((w) => { w.state.party = [{ creature: ada, as: 'active' }, { creature: bo, as: 'active' }] })
    ENDS.length = 0
    for (const by of [99, 1, 5, -1, 1]) lean(t, ada, by)
    lean(t, bo, -500)
    expect(ENDS).toEqual([{ who: ada, end: 'high', main: true }, { who: ada, end: 'high', main: true }, { who: bo, end: 'low', main: false }])
  })
})

describe('code', () => {
  it('of a feature can change a move before it happens', () => {
    const { t, id } = setUp({ feats: ['feature.stubborn'] })
    expect(lean(t, id, 30)).toBe(15)
  })
  it('of the leaning itself hears the deeds of everybody', () => {
    const { t, id } = setUp({}, withLeaning({ ...light, on: { 'creature.died': { handler: 'lean', as: 'by', params: { by: 10 }, when: { 'target-is': 'evil' } } } }))
    const [brute, friend] = [t.monster('creature.brute'), t.hero(soldier('Bo'))]
    t.edit((w) => w.kill(brute, id))
    expect([now(t, id).value, now(t, brute).value]).toEqual([10, 0])
    t.edit((w) => w.kill(friend, id))
    expect(now(t, id).value).toBe(10)
  })
  it('that answers every move with another move ends in a clear message', () => {
    const { t, id } = setUp({}, withLeaning({ ...light, min: -1e6, max: 1e6, on: { 'leaning.changed': { handler: 'lean', params: { by: 1 } } } }))
    expect(() => lean(t, id, 1)).toThrow('keep triggering each other')
  })
})

describe('saves', () => {
  it('keep it', () => {
    const { t, id } = setUp()
    lean(t, id, 45)
    lean(t, id, -10)
    const loaded = loadGame(saveGame(t.state), content)
    expect(loaded.ok && loaded.state.creatures[id]!.leanings).toEqual({ [LIGHT]: { value: 35, steps: ['shining'] } })
  })
  it('from before there were leanings still work', () => {
    const { t, id } = setUp()
    const old = JSON.parse(saveGame(t.state)) as { state: { creatures: Record<string, { leanings?: unknown }> } }
    delete old.state.creatures[id]!.leanings
    const loaded = loadGame(JSON.stringify(old), content)
    expect(loaded.ok && loaded.state.creatures[id]!.leanings).toEqual({})
  })
  it('load in a game that has dropped the leaning', () => {
    const { t, id } = setUp()
    lean(t, id, 45)
    const without = contentOf(pack('test', [...definitions, extra[2]!], handlers))
    const loaded = loadGame(saveGame(t.state), without)
    expect(loaded.ok && change(loaded.state, without, (w) => w.is(id, 'shining')).result).toBe(false)
  })
})

it('content is checked', () => {
  const problems = (leaning: object, ...more: object[]) => checkContent([CORE, pack('test', [{ ...light, ...leaning }, ...more])]).issues.map((i) => `${i.path}: ${i.message}`)
  expect(problems({})).toEqual([])
  expect(problems({ steps: [{ id: 'a', name: 'A', from: 40, until: 40 }] })).toEqual(['steps.0: from and until are the same, so it would flicker: put them apart'])
  expect(problems({ alignment: [{ letter: 'G', from: 140, until: 0 }] })).toEqual(['alignment.0: 140 is never reached: it has to lie between -100 and 100'])
  expect(problems({ alignment: [{ letter: 'G', from: 35, until: 25, at: 30 }] })).toEqual(['alignment.0.at: has to lie between 35 and 100'])
  expect(problems({}, { ...light, id: 'leaning.other', steps: [] })).toEqual(['alignment: leaning.light decides about G and E already. Let this one push it instead, see docs/cookbook/add-a-leaning.md'])
  expect(problems({ seam: true }, { ...light, id: 'leaning.other', steps: [], alignment: [], seam: true })).toEqual(['seam: the seam belongs to leaning.light already'])
  expect(problems({ steps: [{ id: 'a', name: 'A', from: 40, until: 20, paint: 'Now with a crown.' }] })).toEqual(['steps.0.look: what is painted needs a name'])
  expect(problems({ start: 101 })).toEqual(['start: has to lie between -100 and 100'])
  expect(problems({}, { id: 'feature.x', name: 'X', kind: 'feat', modifiers: [{ stat: 'ac', value: 'leaning.lihgt' }] })).toEqual(['modifiers.0.value: there is no leaning "leaning.lihgt", did you mean "leaning.light"?'])
})
