import { facesOf, type CountedPart, type GameEvent } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { begin, coats, decides, describe, playOut, prepare, SceneSchema, throwsOf, fallTogether, veilWords } from '../src/index.ts'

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
test('damage brings every die that was rolled for it', () => {
  const { state } = played(1, ['wolf'], 1)
  const strength: CountedPart = { label: 'strength', value: 6, type: 'untyped', source: 'str', counts: true }
  const work = { dice: '2d6', results: [5, 4], times: 1, parts: [strength] }
  const event = { seq: 1, type: 'damage', target: 'm0', source: 'fighter', amount: 15, taken: 15, hp: -10, critical: false, parts: [{ label: 'Greatsword', type: 'slashing', rolled: 15, taken: 15, work }] } satisfies GameEvent
  expect(throwsOf(event, state, content)).toMatchObject([{ what: 'Damage roll', total: 15, dice: [{ sides: 6, value: 5 }, { sides: 6, value: 4 }] }])
  const twice = { ...work, times: 2, results: [5, 4, 1, 6] }
  expect(throwsOf({ ...event, critical: true, parts: [{ ...event.parts[0]!, work: twice }] }, state, content)[0]!.dice).toHaveLength(4)
  const sneak = { seq: 1, type: 'roll', roller: 'rogue', purpose: 'Sneak Attack', die: 'd8', results: [7], bonus: 0, total: 7, parts: [], use: 'damage' } satisfies GameEvent
  expect(throwsOf(sneak, state, content)[0]!.dice).toEqual([{ sides: 8, value: 7 }])
  // A blow without dice, such as from falling rocks that always do the same, shows none.
  expect(throwsOf({ ...event, parts: [{ ...event.parts[0]!, work: { ...work, dice: '1', results: [] } }] }, state, content)[0]!.dice).toBeUndefined()
})
test('the dice for the damage fall with the d20: the real ones after a hit, and some that nobody needs after a miss', () => {
  const { state } = played(1, ['wolf'], 1)
  const foe = Object.keys(state.creatures).find((id) => state.creatures[id]!.side !== 'heroes')!
  const attack = { seq: 1, type: 'attack', attacker: 'fighter', target: foe, weapon: 'w', label: 'Greatsword', ranged: false, touch: false, opportunity: false, natural: 11, bonus: 6, total: 17, ac: 14, outcome: 'hit', confirm: null, parts: [], acParts: [], faces: facesOf({ goal: 14, bonus: 6 }), dice: '2d6' } satisfies GameEvent
  const blow = (results: number[], times = 1) => throwsOf({ seq: 2, type: 'damage', target: foe, source: 'fighter', amount: 9, taken: 9, hp: 1, critical: times > 1, parts: [{ label: 'Greatsword', type: 'slashing', rolled: 9, taken: 9, work: { dice: '2d6', results, times, parts: [] } }] }, state, content)
  const hit = fallTogether(throwsOf(attack, state, content), blow([5, 4]))
  expect(hit.throws[0]!.harm).toEqual({ wasted: false, dice: [{ sides: 6, value: 5 }, { sides: 6, value: 4 }] })
  // They lie there already, so only the slip follows.
  expect(hit.told).toMatchObject([{ total: 9, word: '9 damage' }])
  expect(hit.told[0]!.dice).toBeUndefined()
  // The other two of a critical hit fall afterwards, or they would give it away.
  const critical = fallTogether(throwsOf({ ...attack, outcome: 'critical' }, state, content), blow([5, 4, 1, 6], 2))
  expect([critical.throws[0]!.harm!.dice, critical.told[0]!.dice].map((d) => d!.map((x) => x.value))).toEqual([[5, 4], [1, 6]])
  const miss = fallTogether(throwsOf({ ...attack, natural: 2, total: 8, outcome: 'miss' }, state, content), [])
  expect(miss.throws[0]!.harm).toMatchObject({ wasted: true, dice: [{ sides: 6 }, { sides: 6 }] })
  for (const { value } of miss.throws[0]!.harm!.dice) expect([1, 2, 3, 4, 5, 6]).toContain(value)
  // A hit whose damage is not there, for whatever reason: none that would have to lie.
  expect(fallTogether(throwsOf(attack, state, content), []).throws[0]!.harm).toBeUndefined()
})
test('in whole fights every weapon that hits shows its own dice', () => {
  const { events, state } = played(5, ['orc', 'orc', 'wolf'])
  let hits = 0
  events.forEach((event, i) => {
    if (event.type !== 'attack' || !event.dice || !['hit', 'critical'].includes(event.outcome)) return
    const next = events.slice(i + 1).find((e) => e.type === 'damage' || e.type === 'attack')
    if (next?.type !== 'damage' || next.source !== event.attacker || next.target !== event.target) return
    const { throws } = fallTogether(throwsOf(event, state, content), throwsOf(next, state, content))
    expect(throws[0]!.harm?.wasted, JSON.stringify([event, next])).toBe(false)
    hits++
  })
  expect(hits).toBeGreaterThan(5)
})
