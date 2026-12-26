import { facesOf, type CountedPart, type GameEvent } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { begin, coats, playOut, prepare, SceneSchema, throwsOf } from '../src/index.ts'

const content = loadRules()
const played = (seed: number, foes: string[], level = 4) => {
  const scene = SceneSchema.parse({
    name: 'T', size: [16, 12],
    creatures: [...['fighter', 'rogue', 'cleric', 'wizard'].map((k, i) => ({ key: k, hero: hero(k, level), at: [2, 2 + i * 2], controller: 'ai' })), ...foes.map((f, i) => ({ key: `m${i}`, monster: `creature.${f}`, at: [10, 2 + i * 3] }))],
  })
  const begun = begin(scene, prepare(scene, content, { seed }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  // Only the dice matter here, and the simple mind throws them ten times as fast.
  return playOut(begun.state, content, { simple: () => true })
}
test('the paint never lies: the face that fell means what then happened', () => {
  let [attacks, threats, others] = [0, 0, 0]
  for (const [seed, foes] of [['orc', 'ogre'], ['ghoul', 'ghoul', 'skeleton'], ['troll'], ['wolf', 'goblin', 'goblin', 'orc'], ['wolf', 'orc'], ['orc', 'orc', 'orc'], ['ogre', 'ghoul'], ['troll', 'troll'], ['orc', 'goblin', 'skeleton', 'wolf']].map((f, i) => [i, f] as const)) {
    for (const event of played(seed, foes).events) {
      if (event.type === 'attack') {
        const face = event.faces[event.natural - 1]
        expect(event.faces).toHaveLength(20)
        expect(face === 'm', JSON.stringify(event)).toBe(event.outcome === 'miss')
        if (event.confirm) (expect(face).toBe('c'), threats++)
        attacks++
      } else if ((event.type === 'save' || event.type === 'check') && event.natural > 0) {
        expect(event.faces[event.natural - 1] !== 'm', JSON.stringify(event)).toBe(event.success)
        others++
      }
    }
  }
  expect(attacks).toBeGreaterThan(50)
  expect(threats).toBeGreaterThan(2)
  expect(others).toBeGreaterThan(5)
})
test('a threat is two throws, and the second one decides', () => {
  const event = { seq: 1, type: 'attack', attacker: 'a', target: 'b', weapon: 'w', label: 'Greatsword', ranged: false, touch: false, opportunity: false, natural: 19, bonus: 9, total: 28, ac: 20, outcome: 'critical', confirm: { natural: 12, total: 21 }, parts: [], acParts: [], faces: facesOf({ goal: 20, bonus: 9, threat: 19 }) } satisfies GameEvent
  const state = played(1, ['wolf'], 1).state
  expect(throwsOf(event, state, content)).toMatchObject([
    { kind: 'attack', natural: 19, goal: 20, word: 'Critical?' },
    // +9 against 20: an 11 or better makes it critical.
    { kind: 'confirm', natural: 12, bonus: 9, faces: 'm'.repeat(10) + 'c'.repeat(10), good: true, word: 'Critical hit' },
  ])
  expect(throwsOf({ ...event, outcome: 'hit', confirm: { natural: 3, total: 12 } }, state, content)[1]).toMatchObject({ good: false, word: 'Only a hit' })
})
test('what nobody rolled is no throw', () => {
  const { state } = played(1, ['wolf'], 1)
  expect(throwsOf({ seq: 1, type: 'save', saver: 'a', source: 'b', save: 'will', natural: 0, bonus: 0, total: 0, dc: 14, success: true, against: 'x', parts: [], faces: '' }, state, content)).toEqual([])
})
test('every bonus paints its own faces', () => {
  const part = (label: string, value: number, counts = true): CountedPart => ({ label, value, type: 'untyped', source: label, counts })
  const list = coats([part('base attack', 4), part('strength', 4), part('worse', 1, false), part('bless', 1)], { goal: 20, bonus: 9, threat: 19 })
  // The bare die needs a 20, with +4 a 16, with +8 a 12, with +9 an 11.
  expect(list.map((c) => [c.label, c.faces.indexOf('h') < 0 ? 20 : c.faces.indexOf('h') + 1])).toEqual([['the bare die', 20], ['base attack', 16], ['strength', 12], ['bless', 11]])
  expect(list.at(-1)!.faces).toBe(facesOf({ goal: 20, bonus: 9, threat: 19 }))
})
