// The working example behind docs/cookbook/add-a-leaning.md. The recipe quotes it, so change both together.
import { expect, it } from 'vitest'
import type { ContentPack } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, rulesContent } from '../../src/index.ts'
import { loadDefinitions } from '../../src/node.ts'

const HEAVEN = 'leaning.heaven-and-hell'
const word = {
  id: 'leaning.word', name: 'Your word', text: 'Whether you keep what you promise.',
  low: { name: 'broken', color: '#b07cff' }, high: { name: 'kept', color: '#8fd0ff' },
  steps: [{ id: 'bound-by-word', name: 'Bound by their word', from: 60, until: 40, features: ['feature.true-to-their-word'] }],
  alignment: [{ letter: 'L', from: 50, until: -20 }, { letter: 'C', from: -50, until: 20 }],
}
const heavenAndHell = {
  id: HEAVEN, name: 'Heaven and hell', low: { name: 'hell', color: '#ff5a2c' }, high: { name: 'heaven', color: '#ffd76a' },
  steps: [{ id: 'touched-by-heaven', name: 'Touched by heaven', look: 'heaven', from: 40, until: 25 }, { id: 'marked-by-hell', name: 'Marked by hell', look: 'hell', from: -40, until: -25 }],
  // No "alignment": in this game heaven is not the same as good.
  on: { 'creature.died': { handler: 'lean', as: 'by', when: { 'target-is': 'good' }, params: { leaning: HEAVEN, by: -15 } } },
}
const myGame: ContentPack = {
  name: 'my-game',
  without: [HEAVEN],
  definitions: [
    { data: word },
    { data: heavenAndHell },
    { data: { id: 'feature.true-to-their-word', name: 'True to their word', text: '+2 on Will saves.', kind: 'class-feature', modifiers: [{ stat: 'save.will', value: 2 }] } },
    { data: { id: 'feature.deaf-to-hell', name: 'Deaf to Hell', text: 'Hell pulls only half as hard.', kind: 'feat', on: { 'leaning.changing': { handler: 'scale-leaning', params: { leaning: HEAVEN, towards: 'low', times: 0.5 } } } } },
  ],
}
const content = rulesContent(loadDefinitions(), myGame)

it('a word kept makes lawful, and gives something for as long as it lasts', () => {
  const t = new Table(content)
  const pell = t.hero(hero('rogue', 3))
  const will = t.stat(pell, 'save.will')
  t.edit((w) => w.lean(pell, 'leaning.word', 60))
  expect([t.state.creatures[pell]!.alignment, t.stat(pell, 'save.will')]).toEqual(['LN', will + 2])
  t.edit((w) => w.lean(pell, 'leaning.word', -21))
  expect([t.state.creatures[pell]!.alignment, t.stat(pell, 'save.will')]).toEqual(['LN', will])
})
it('killing somebody good pulls towards hell, half as hard with the feat, and changes no letters', () => {
  const t = new Table(content)
  const [brana, dagna] = [t.hero(hero('fighter', 3)), t.hero(hero('cleric', 3))]
  const deaf = t.hero({ ...hero('fighter', 3), name: 'Odo', feats: ['feature.deaf-to-hell'] })
  const before = t.state.creatures[brana]!.alignment
  t.edit((w) => w.kill(dagna, brana))
  expect(t.state.creatures[brana]!.leanings[HEAVEN]).toEqual({ value: -15, steps: [] })
  t.edit((w) => w.kill(brana, deaf))
  expect(t.state.creatures[deaf]!.leanings[HEAVEN]!.value).toBe(-7.5)
  expect(t.state.creatures[brana]!.alignment).toBe(before)
})
