// What magic ties to a wizard: a thing that holds a spell, or a familiar. The numbers are those of the rulebook.
import { castable, look, makingProblem, rest, whyNot, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { describe, expect, it } from 'vitest'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const BOOK = 'class.wizard'
const a = (spell: string) => `action.${spell}`
const setup = (spec: HeroSpec = hero('wizard', 3)) => {
  const t = new Table(content)
  const me = t.hero(spec)
  const ways = (spell: string) => look(t.state, content, (w) => castable(w, me)).filter((it) => it.spell === a(spell) && it.level > 0).map(({ level, left }) => [level, left])
  const choose = (spell: string) => t.do({ type: 'use', actor: me, action: 'action.bonded-object' }, a(spell))
  const cast = (spell: string, level: number, aim: object = {}) => ({ type: 'cast' as const, actor: me, book: BOOK, spell: a(spell), level, ...aim })
  return { t, me, ways, choose, cast }
}

describe('a bonded object', () => {
  it('casts a spell of the book that was not prepared, once a day', () => {
    const { t, me, ways, choose, cast } = setup()
    expect(ways('enlarge-person')).toEqual([])
    choose('enlarge-person')
    expect(ways('enlarge-person')).toEqual([[1, 1]])
    // As long as it was not cast, another one can take its place.
    choose('shield')
    expect([ways('enlarge-person'), ways('shield')]).toEqual([[], [[1, 1]]])
    const slots = structuredClone(t.state.creatures[me]!.spellbooks[BOOK]!.prepared)
    t.do(cast('shield', 1, { targets: [me] }))
    expect(ways('shield')).toEqual([])
    expect(t.state.creatures[me]!.spellbooks[BOOK]!.prepared).toEqual(slots)
    expect(whyNot(t.state, { type: 'use', actor: me, action: 'action.bonded-object' }, content)).toBe('only once a day')
    t.edit((w) => rest(w, [me]))
    expect(ways('shield')).toEqual([[1, 1]])
  })
  it('gives one more of a spell that is prepared, and the slots go first', () => {
    const { t, me, ways, choose, cast } = setup()
    choose('mage-armor')
    expect(ways('mage-armor')).toEqual([[1, 2]])
    t.do(cast('mage-armor', 1, { targets: [me] }))
    expect([ways('mage-armor'), t.look((w) => w.usesLeft(me, 'bonded-object'))]).toEqual([[[1, 1]], 1])
    t.do(cast('mage-armor', 1, { targets: [me] }))
    expect([ways('mage-armor'), t.look((w) => w.usesLeft(me, 'bonded-object'))]).toEqual([[[1, 0]], 0])
  })
  it('writes no scrolls: that takes a spell that was prepared', () => {
    const { t, me, choose } = setup()
    choose('shield')
    expect(t.look((w) => makingProblem(w, me, { book: BOOK, spell: a('shield'), level: 1, item: 'item.scroll-of-shield' }))).toBe('no such spell left today')
  })
  it('knows no spells of an opposition school', () => {
    const { t, me } = setup()
    t.edit((w) => { w.creature(me).spellbooks[BOOK]!.copied.push(a('ray-of-enfeeblement')) })
    expect(() => t.do({ type: 'use', actor: me, action: 'action.bonded-object' }, a('ray-of-enfeeblement'))).toThrow()
    expect(() => t.do({ type: 'use', actor: me, action: 'action.bonded-object' }, a('summon-monster-1'))).not.toThrow()
  })
})
