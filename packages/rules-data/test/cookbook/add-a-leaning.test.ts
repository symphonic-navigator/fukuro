// The working example behind docs/cookbook/add-a-leaning.md. The recipe quotes it, so change both together.
import { describe, expect, it } from 'vitest'
import type { ContentPack } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { rulesContent } from '../../src/index.ts'
import { hero } from '../../src/node.ts'
import { definitionsOf, loadDefinitions } from '../../src/node.ts'

const [TIDE, GOOD, LAW] = ['leaning.sun-and-moon', 'leaning.good-and-evil', 'leaning.law-and-chaos'] as const
const sunAndMoon = {
  id: TIDE, name: 'Sun and moon', text: 'Which of the two pulls harder. Whoever gets too close to either burns or freezes.',
  low: { name: 'moon', color: '#8fb8ff' }, high: { name: 'sun', color: '#ffd76a' }, seam: true,
  steps: [
    { id: 'sunlit', name: 'Sunlit', look: 'sun', paint: 'Now touched by the sun: golden light under the skin, eyes of pale gold.', grows: 'halo', from: 40, until: 25, features: ['feature.warm-blood'] },
    { id: 'moonstruck', name: 'Moonstruck', look: 'moon', paint: 'Now touched by the moon: silver veins, eyes like ice.', grows: 'horns', from: -40, until: -25 },
  ],
  on: {
    // Blessings and curses have their price.
    'spell.cast': [
      { handler: 'lean', when: { tag: ['action.bless', 'action.prayer'] }, params: { leaning: TIDE, by: 2 } },
      { handler: 'lean', when: { tag: 'action.bane' }, params: { leaning: TIDE, by: -2 } },
    ],
    'creature.died': { handler: 'lean', as: 'by', when: { 'target-is': 'good' }, params: { leaning: TIDE, by: -15 } },
    // Beyond 40 on either side, every further step costs as much of the good in somebody.
    'leaning.changed': { handler: 'push-leaning', params: { of: TIDE, leaning: GOOD, beyond: 40, by: -1 } },
    // And every night there takes more, the closer to the end the more.
    rest: { handler: 'lean', when: { is: ['sunlit', 'moonstruck'] }, params: { leaning: GOOD, by: `-ceil(max(${TIDE}, -${TIDE}) / 10)` } },
  },
}
const myGame: ContentPack = {
  name: 'my-game',
  definitions: [
    { data: sunAndMoon },
    { data: { id: 'feature.warm-blood', name: 'Warm Blood', text: '+2 on Will saves.', kind: 'class-feature', modifiers: [{ stat: 'save.will', value: 2 }] } },
    { data: { id: 'feature.deaf-to-the-moon', name: 'Deaf to the Moon', text: 'The moon pulls only half as hard.', kind: 'feat', on: { 'leaning.changing': { handler: 'scale-leaning', params: { leaning: TIDE, towards: 'low', times: 0.5 } } } } },
  ],
}
const content = rulesContent(loadDefinitions(), myGame)
const table = () => { const t = new Table(content); return { t, value: (id: string, leaning: string) => t.look((w) => w.value(leaning, undefined, {}, id)), letters: (id: string) => t.state.creatures[id]!.alignment } }

describe('good and evil, law and chaos', () => {
  it('begin where the alignment says, for heroes and for monsters', () => {
    const { t, value } = table()
    const [dagna, pell, imp] = [t.hero(hero('cleric', 1)), t.hero(hero('rogue', 1)), t.monster('creature.imp')]
    expect([dagna, pell, imp].map((id) => [value(id, GOOD), value(id, LAW)])).toEqual([[60, 60], [0, -60], [-60, 60]])
  })
  it('a good deed more or less changes nothing, many do', () => {
    const { t, letters } = table()
    const dagna = t.hero(hero('cleric', 1))
    const after = (by: number) => { t.edit((w) => w.lean(dagna, GOOD, by)); return letters(dagna) }
    expect([after(-35), after(-1), after(10), after(1), after(-69), after(-1)]).toEqual(['LG', 'LN', 'LN', 'LG', 'LN', 'LE'])
  })
})

describe('a third one of a game', () => {
  it('leaves the letters alone in the middle, and pushes towards evil at both ends', () => {
    for (const side of [1, -1]) {
      const { t, value, letters } = table()
      const dagna = t.hero(hero('cleric', 3))
      const go = (by: number) => { t.edit((w) => w.lean(dagna, TIDE, side * by)); return value(dagna, GOOD) }
      // On the way back nothing returns.
      expect([go(40), go(10), go(-10), letters(dagna), go(35), letters(dagna)]).toEqual([60, 50, 50, 'LG', 15, 'LN'])
    }
  })
  it('straight through from one side to the other counts only what lies beyond', () => {
    const { t, value } = table()
    const dagna = t.hero(hero('cleric', 3))
    for (const by of [50, -100]) t.edit((w) => w.lean(dagna, TIDE, by))
    expect([value(dagna, TIDE), value(dagna, GOOD)]).toEqual([-50, 40])
  })
  it('takes more every night, the closer to the end', () => {
    const { t, value } = table()
    const dagna = t.hero({ ...hero('cleric', 3), leanings: { [TIDE]: 80 } })
    const pell = t.hero({ ...hero('rogue', 3), leanings: { [TIDE]: 20 } })
    t.edit((w) => { for (const who of [dagna, pell]) w.emit('rest', { who }) })
    expect([value(dagna, GOOD), value(pell, GOOD)]).toEqual([52, 0])
  })
  it('gives something for as long as somebody stands there', () => {
    const { t } = table()
    const pell = t.hero(hero('rogue', 3))
    const will = t.stat(pell, 'save.will')
    t.edit((w) => w.lean(pell, TIDE, 40))
    expect(t.stat(pell, 'save.will')).toBe(will + 2)
  })
  it('hears of spells by their name', () => {
    const { t, value } = table()
    const dagna = t.hero(hero('cleric', 3))
    for (const spell of ['action.bless', 'action.bless', 'action.shield-of-faith', 'action.bane']) t.edit((w) => { w.emit('spell.cast', { caster: dagna, book: 'class.cleric', spell, level: 1, targets: [], tags: [spell] }) })
    expect(value(dagna, TIDE)).toBe(2)
  })
  it('hears of deeds, and somebody can be deaf to one side', () => {
    const { t, value } = table()
    const [brana, dagna] = [t.hero(hero('fighter', 3)), t.hero(hero('cleric', 3))]
    const deaf = t.hero({ ...hero('fighter', 3), name: 'Odo', feats: ['feature.deaf-to-the-moon'] })
    t.edit((w) => w.kill(dagna, brana))
    t.edit((w) => w.kill(brana, deaf))
    expect([value(brana, TIDE), value(deaf, TIDE)]).toEqual([-15, -7.5])
  })
})
it('a game can go without what the engine has, and a wrong name is found', () => {
  const ids = (without: string[]) => definitionsOf({ layers: [{ layer: 'game', content: [], without }] }).map(({ data }) => (data as { id: string }).id).filter((id) => id.startsWith('leaning.'))
  expect([ids([]), ids([LAW])]).toEqual([[GOOD, LAW], [GOOD]])
  expect(() => ids(['leaning.lwa'])).toThrow('leaning.lwa → without: there is nothing to leave out here')
})
