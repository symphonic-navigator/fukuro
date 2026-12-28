// The bestiary as data: entries with their versions, who could find out more, groups and orders.
import { change, type GameState } from '@fukuro/rules'
import { hero, rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { describe, expect, test } from 'vitest'
import { BEAST_GROUPS, BEAST_ORDERS, beastPage, bestiary, challengeWord, hurtsIt, levelOfParty, nameInCommon, prepare, SceneSchema, sortBeasts, type BeastGroup, type BeastOrder, type BeastShow } from '../src/index.ts'

const old = { id: 'creature.old-ghoul', under: 'creature.ghoul', name: 'Old Ghoul', cr: 4, hitDice: 5, scores: { str: 17 } }
const grave = { id: 'creature.grave-ghoul', under: 'creature.old-ghoul', name: 'Grave Ghoul', cr: 2, hitDice: 3 }
const content = rulesContent([...loadDefinitions(), { data: old }, { data: grave }])
type Entry = Partial<GameState['lore'][string]>
/** A cleric and a fighter of level 3 who know this much. */
function party(lore: Record<string, Entry>) {
  const { state, ids } = prepare(SceneSchema.parse({ name: 'T', size: [8, 8], creatures: ['cleric', 'fighter'].map((kind, i) => ({ key: kind, hero: { ...hero(kind, 3), ...(kind === 'cleric' ? { skills: { 'knowledge-religion': 3 } } : {}) }, at: [1 + i, 1] })) }), content, { seed: 1 })
  return { ids, state: change(state, content, (w) => { w.state.lore = Object.fromEntries(Object.entries(lore).map(([id, it]) => [`creature.${id}`, { level: 0, met: 1, beaten: 0, last: 0, place: null, ...it }])) }).state }
}
const SOME = {
  ghoul: { level: 4, met: 3, beaten: 6, last: 5, place: 'Old crypt' }, 'old-ghoul': { beaten: 1, last: 7, place: 'Labyrinth' }, skeleton: { level: 2, beaten: 9, last: 4, place: 'Old crypt' },
  wolf: { level: 4, last: 2, place: 'Forest' }, ogre: { last: 3, place: 'Forest' }, 'hell-hound': { level: 2, last: 6, place: 'Labyrinth' },
}
const sorted = (group: BeastGroup, order: BeastOrder = 'Name', show: BeastShow = 'Everything', news: string[] = []) => {
  const { state } = party(SOME)
  return Object.fromEntries(sortBeasts(bestiary(state, content), { group, order, show, level: levelOfParty(state, content), news: new Set(news) }).map((g) => [g.title, g.beasts.map((b) => b.name)]))
}

describe('one entry', () => {
  test('has all versions the party has met, the strongest first, and the name they share', () => {
    const { state } = party(SOME)
    const ghoul = bestiary(state, content).find((b) => b.name === 'Ghoul')!
    // The Grave Ghoul has not been met, and nothing says that it is there.
    expect(ghoul.versions.map((v) => v.study.name)).toEqual(['Old Ghoul', 'Ghoul'])
    expect(bestiary(party({ 'old-ghoul': {} }).state, content).map((b) => b.name)).toEqual(['Old Ghoul'])
  })
  test('says what is known from its kin, and who could find out the rest', () => {
    const { state, ids } = party(SOME)
    const [elder] = bestiary(state, content).find((b) => b.name === 'Ghoul')!.versions
    expect(elder!.parts.map((p) => p.how)).toEqual([null, 'kin', null, 'kin'])
    expect(elder!.parts[1]!.from).toEqual(['Ghoul'])
    expect(elder!.count).toBe(2)
    // DC 14, and 10 more for the attacks.
    const [defence, , attack] = elder!.parts
    expect(defence!.roll).toMatchObject({ who: ids['cleric'], skill: 'skill.knowledge-religion' })
    expect(attack!.roll!.die - defence!.roll!.die).toBe(10)
  })
  test('is new until the player has read it, and again when more is known', () => {
    const { state } = party({ wolf: { level: 2 } })
    const fresh = (read: Record<string, number>) => bestiary(state, content, read)[0]!.versions[0]!.fresh
    expect([fresh({}), fresh({ 'creature.wolf': 1 }), fresh({ 'creature.wolf': 2 })]).toEqual([true, true, false])
  })
  test('of somebody who is there shows what works on them', () => {
    const { state, ids } = party({})
    const id = ids['fighter']!
    const page = change(state, content, (w) => { w.state.lore[id] = { level: 1, met: 1, beaten: 0, last: 1, place: null }; const mine = beastPage(w, id)!; w.creature(id).scores.dex! += 4; w.touch(); return [mine.study.touch, beastPage(w, id)!.study.touch] }).result
    expect(page[1]).toBeGreaterThan(page[0]!)
  })
  test('of somebody who is gone, or whom this game no longer knows, is left out', () => {
    const { state } = party({ 'thing-of-before': {} })
    expect(bestiary(state, content)).toEqual([])
  })
})
describe('sorted', () => {
  test('into groups, some of which have an order of their own', () => {
    expect(sorted('Kind')).toEqual({ Animals: ['Wolf'], Humanoids: ['Ogre'], Outsiders: ['Hell Hound'], Undead: ['Ghoul', 'Skeleton'] })
    expect(Object.keys(sorted('Threat'))).toEqual(['Weaker than the party', 'A match for the party'])
    expect(sorted('Where first met')).toEqual({ Forest: ['Ogre', 'Wolf'], Labyrinth: ['Hell Hound'], 'Old crypt': ['Ghoul', 'Skeleton'] })
    expect(Object.keys(sorted('How well known'))).toEqual(['Only seen', 'Half', 'Everything'])
    const hurts = sorted('What hurts it')
    expect(hurts).toMatchObject({ Bludgeoning: ['Skeleton'], Cold: ['Hell Hound'], 'Not found out yet': ['Ogre'] })
    expect(Object.keys(hurts).slice(-2)).toEqual(['Nothing in particular', 'Not found out yet'])
  })
  test('in an order that always runs the way that helps', () => {
    const first = (order: BeastOrder) => sorted('No groups', order)['']!.slice(0, 2)
    expect(Object.keys(BEAST_ORDERS).map((o) => first(o as BeastOrder))).toEqual([['Ghoul', 'Hell Hound'], ['Ghoul', 'Hell Hound'], ['Ghoul', 'Hell Hound'], ['Skeleton', 'Ghoul'], ['Wolf', 'Ghoul']])
  })
  test('with only what is not all known, or what is new', () => {
    expect(sorted('No groups', 'Name', 'Not all known')['']).toEqual(['Ghoul', 'Hell Hound', 'Ogre', 'Skeleton'])
    expect(sorted('No groups', 'Name', 'News', ['creature.ghoul'])['']).toEqual(['Ghoul'])
    expect(sorted('No groups', 'Name', 'News')).toEqual({})
  })
  test('without a creature getting lost in any group', () => {
    for (const group of Object.keys(BEAST_GROUPS)) expect(new Set(Object.values(sorted(group as BeastGroup)).flat()).size).toBe(5)
  })
})
test('words', () => {
  expect([nameInCommon(['Small Earth Elemental', 'Medium Earth Elemental']), nameInCommon(['Wolf']), nameInCommon(['Imp', 'Dretch'])]).toEqual(['Earth Elemental', 'Wolf', 'Imp'])
  expect([0.33, 0.5, 0.25, 3].map(challengeWord)).toEqual(['1/3', '1/2', '1/4', '3'])
  const { state } = party({ skeleton: {} })
  expect(hurtsIt(bestiary(state, content)[0]!.versions[0]!.study)).toContain('Bludgeoning')
})
