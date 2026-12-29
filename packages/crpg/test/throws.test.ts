import { facesOf, type CountedPart, type GameEvent } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { begin, coats, decides, describe, playOut, prepare, SceneSchema, throwsOf, veilWords } from '../src/index.ts'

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
test('every throw says what it is for, and its parts come to its total', () => {
  const seen = new Set<string>()
  for (const [seed, foes] of [['wolf', 'giant-spider'], ['giant-spider', 'giant-spider'], ['ghoul', 'troll'], ['imp', 'lantern-archon'], ['ogre', 'shadow'], ['orc', 'orc', 'orc']].map((f, i) => [i, f] as const)) {
    const { events, state } = played(seed, foes)
    for (const event of events) for (const it of throwsOf(event, state, content)) {
      seen.add(it.kind)
      const parts = it.parts.reduce((sum, p) => sum + p.value, 0)
      expect([it.what, it.title, it.word].every((text) => text.length > 0), JSON.stringify(it)).toBe(true)
      expect(it.goal === null ? parts : it.natural + parts, JSON.stringify(it)).toBe(it.total)
      // A part without a name of its own means that a rule has forgotten to say what it adds.
      expect(it.parts.map((p) => p.label), JSON.stringify(event)).not.toContain('this roll')
    }
  }
  const dose = { seq: 1, type: 'roll', roller: 'm0', purpose: 'Spider Poison', die: 'd2', results: [2], bonus: 0, total: 2, parts: [], use: 'ability-damage', ability: 'str' } satisfies GameEvent
  expect(throwsOf(dose, played(1, ['wolf'], 1).state, content)).toMatchObject([{ what: 'Ability damage', title: 'Spider Poison', total: 2, word: '2 Strength lost' }])
  expect([...seen].sort()).toEqual(expect.arrayContaining(['attack', 'confirm', 'damage', 'roll', 'save']))
})
test('a save against poison that is in the blood already says so', () => {
  const save = { seq: 1, type: 'save', saver: 'fighter', source: 'm0', save: 'fort', natural: 11, bonus: 2, total: 13, dc: 14, success: false, against: 'Spider Poison', parts: [{ label: 'Constitution', value: 2, type: 'ability', source: 'con', counts: true }], faces: facesOf({ goal: 14, bonus: 2 }) } satisfies GameEvent
  const { state } = played(1, ['wolf'], 1)
  expect(throwsOf(save, state, content)).toMatchObject([{ what: 'Fortitude save', title: 'against Spider Poison', parts: [{ label: 'Constitution', value: 2 }], total: 13, word: 'Failed' }])
  expect(throwsOf(save, state, content)[0]!.note).toBeUndefined()
  expect(throwsOf({ ...save, ends: true }, state, content)[0]!.note).toBe('It is still at work. A success ends it.')
})
test('a target that is hard to see takes a die of its own', () => {
  const { state } = played(1, ['wolf'], 1)
  const event = { seq: 1, type: 'attack', attacker: 'a', target: 'b', weapon: 'w', label: 'Bow', ranged: true, touch: false, opportunity: false, natural: 15, bonus: 5, total: 20, ac: 14, outcome: 'concealed', veil: { chance: 20, why: 'dim', rolled: 13 }, confirm: null, parts: [], acParts: [], faces: facesOf({ goal: 14, bonus: 5 }) } satisfies GameEvent
  expect(throwsOf(event, state, content).map((t) => [t.kind, t.good, t.word])).toEqual([['attack', false, 'Would hit'], ['veil', false, 'Lost']])
  // Both dice fall at the same time, and the second one says why it is thrown.
  expect(throwsOf(event, state, content)[1]).toMatchObject({ title: '20%: dim light', percent: true, together: true })
  expect(throwsOf({ ...event, veil: { chance: 20, why: 'feature.in-steam', rolled: 13 } }, state, content)[1]!.title).toBe('20%: in steam')
  expect(throwsOf({ ...event, outcome: 'hit', veil: { chance: 20, why: 'dim', rolled: 21 } }, state, content)[1]).toMatchObject({ natural: 21, goal: 21, good: true, word: 'Found' })
})
test('a threat is two throws, and the second one decides', () => {
  const event = { seq: 1, type: 'attack', attacker: 'a', target: 'b', weapon: 'w', label: 'Greatsword', ranged: false, touch: false, opportunity: false, natural: 19, bonus: 9, total: 28, ac: 20, outcome: 'critical', confirm: { natural: 12, bonus: 9, total: 21, parts: [] }, parts: [], acParts: [], faces: facesOf({ goal: 20, bonus: 9, threat: 19 }) } satisfies GameEvent
  const state = played(1, ['wolf'], 1).state
  expect(throwsOf(event, state, content)).toMatchObject([
    { kind: 'attack', natural: 19, goal: 20, word: 'Critical?' },
    // +9 against 20: an 11 or better makes it critical.
    { kind: 'confirm', natural: 12, bonus: 9, faces: 'm'.repeat(10) + 'c'.repeat(10), good: true, word: 'Critical hit' },
  ])
  expect(throwsOf({ ...event, outcome: 'hit', confirm: { natural: 3, bonus: 9, total: 12, parts: [] } }, state, content)[1]).toMatchObject({ good: false, word: 'Only a hit' })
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
test('a trap throws its own dice, and nobody of the party has done well or badly with them', () => {
  const { state } = played(1, ['wolf'], 1)
  const event = { seq: 1, type: 'trap-attack', zone: 'z', name: 'Dart trap', target: 'fighter', natural: 12, bonus: 10, total: 22, ac: 17, acParts: [], outcome: 'hit', confirm: null } satisfies GameEvent
  const [it] = throwsOf(event, state, content)
  expect(it).toMatchObject({ by: 'Dart trap', target: 'fighter', what: 'Attack roll', parts: [{ value: 10 }], total: 22, goal: 17, word: 'Hit' })
  expect(decides(it!)).toBe(false)
})
test('a blow that is lost says why, in the log as well', () => {
  const { state } = played(1, ['wolf'], 1)
  const event = { seq: 1, type: 'attack', attacker: 'a', target: 'b', weapon: 'w', label: 'Bow', ranged: true, touch: false, opportunity: false, natural: 15, bonus: 5, total: 20, ac: 14, outcome: 'concealed', veil: { chance: 50, why: 'dark', rolled: 13 }, confirm: null, parts: [], acParts: [], faces: facesOf({ goal: 14, bonus: 5 }) } satisfies GameEvent
  const line = describe(event, state, content)!
  expect(line.text).toContain('lost in the dark: 13 on the d100, more than 50 needed')
  expect(line.because).toEqual(['lost in the dark, 50%'])
  expect(line.details[1]!.title).toBe('Miss chance 50%: darkness')
  expect(['blind', 'unseen', 'dark', 'dim', 'feature.in-steam'].map((why) => veilWords(why, content).lost)).toEqual(['struck blindly', 'lost, unseen', 'lost in the dark', 'lost in dim light', 'missed: in steam'])
})
