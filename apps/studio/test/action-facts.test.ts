// The card beside a skill says what the skill does, and nothing that is not so. The numbers are those of the rulebook.
import { hero, loadRules } from '@fukuro/rules-data/node'
import { begin, kit, prepare, SceneSchema } from '@fukuro/crpg'
import { look } from '@fukuro/rules'
import { expect, it } from 'vitest'
import { actionFacts, howOf } from '../src/gui/action-facts.ts'
import { sheetOfAbility, untilWhen } from '../src/gui/facts.ts'

const content = loadRules()
const { state, ids } = prepare(SceneSchema.parse({ name: 'T', size: [9, 9], creatures: [{ key: 'a', hero: hero('wizard', 5), at: [1, 1] }] }), content, { seed: 1 })
const facts = (id: string, casterLevel: number) => look(state, content, (w) => Object.fromEntries(actionFacts(w, content.action(id), ids['a']!, casterLevel)))

it('Web says how large it is, how long it lasts, and that spell resistance does not help', () => {
  // 10 minutes per level, a 20-foot spread, spell resistance: no.
  expect(facts('action.web', 3)).toEqual({ Kind: 'Area', 'To hit': 'No roll, they save', Area: 'Everybody within 20 feet', Lasts: '30 minutes', 'Spell resistance': 'Does not help against it' })
  expect(facts('action.web', 6)['Lasts']).toBe('1 hour')
})
it('Fireball says its damage at this caster level', () => {
  expect(facts('action.fireball', 5)).toMatchObject({ Damage: '5 to 30, 17 on average', Area: 'Everybody within 20 feet', 'Spell resistance': 'Helps against it' })
  expect(facts('action.fireball', 12)['Damage']).toBe('10 to 60, 35 on average')
})
it('says how a spell gets to somebody, and whether one has to roll for it', () => {
  const how = (id: string) => { const { kind, roll } = howOf(content.action(`action.${id}`)); return [kind, roll] }
  expect(how('scorching-ray')).toEqual(['Ranged touch', 'Roll to hit'])
  expect(how('magic-missile')).toEqual(['At range', 'Never misses'])
  expect(how('burning-hands')).toEqual(['Cone', 'Reflex for half'])
  expect(how('mage-armor')).toEqual(['Touch', 'No roll'])
  expect(how('shield')).toEqual(['Yourself', 'No roll'])
  // Handlers and ground cannot be read from here: the content says it.
  expect(how('sleep')).toEqual(['Area', 'Will negates'])
  expect(how('spiritual-weapon')).toEqual(['At range', 'Roll to hit'])
  expect(facts('action.ray-of-frost', 1)).toMatchObject({ Kind: 'Ranged touch', 'To hit': 'Roll against touch armor class' })
})
it('no action of ours keeps quiet about its roll', () => {
  expect(content.ofKind('action').filter((it) => howOf(it).roll === null).map((it) => it.id)).toEqual([])
})
it('Lasts is about whom it works on, not about those who withstand it', () => {
  // Whoever withstands a fascination is deaf to it for a day. The fascination itself goes on as long as the bard does.
  expect(facts('action.fascinate', 1)['Lasts']).toBe('As long as you keep it up')
  // 1d4 rounds of flight. Shaken for one round is what a save leaves.
  expect(facts('action.cause-fear', 1)['Lasts']).toBe('1d4 rounds')
  expect(facts('action.scare', 1)['Lasts']).toBe('1d4 rounds')
})
it('says how long also where a script does it', () => {
  const lasts = (id: string, casterLevel = 3) => facts(`action.${id}`, casterLevel)['Lasts']
  expect(lasts('sleep')).toBe('3 minutes')
  expect(lasts('align-weapon')).toBe('3 minutes')
  expect(lasts('prayer', 5)).toBe('5 rounds')
  expect(lasts('resist-energy')).toBe('30 minutes')
  expect(lasts('blinding-ray')).toBe('1 round')
  expect(lasts('vampiric-touch', 5)).toBe('1 hour')
  expect(lasts('spiritual-weapon', 4)).toBe('4 rounds')
  expect(lasts('summon-monster-1', 2)).toBe('2 rounds')
  expect(lasts('command')).toBe('1 round')
  expect(lasts('wild-empathy')).toBe('1d4 hours')
  // Wisdom 10 or so: at least one.
  expect(lasts('point-out-prey')).toMatch(/^\d rounds?$/)
  // A day per level.
  expect(lasts('charm-monster', 7)).toBe('7 days')
  expect(lasts('dominate-person', 5)).toBe('5 days')
})
it('every handler that is told how long also tells it', () => {
  const quiet = [...content.handlers.values()].filter((h) => h.type === 'action' && ['duration', 'rounds', 'hours'].some((it) => it in ((h.params as { shape?: object }).shape ?? {})) && !h.lasts).map((h) => h.name)
  // How long that one is told is how long nobody can do it again.
  expect(quiet).toEqual(['once-each'])
})
it('does not add up what only one or the other suffers', () => {
  // 1d8 per two levels, 1d6 per level against undead, 1d6 per two levels against constructs.
  expect(facts('action.searing-light', 5)).toMatchObject({ Damage: '2 to 16, 9 on average', 'Against undead': '5 to 30, 17 on average', 'Against constructs': '2 to 12, 7 on average' })
  expect(facts('action.disrupt-undead', 1)['Damage']).toBe('1 to 6, 3 on average')
})
it('says whom an area reaches', () => {
  expect(facts('action.bless', 1)['Area']).toBe('Friends within 50 feet')
  expect(facts('action.bane', 1)['Area']).toBe('Enemies within 50 feet')
  expect(facts('action.turn-undead', 1)['Area']).toBe('Undead within 30 feet')
  expect(facts('action.fireball', 5)['Area']).toBe('Everybody within 20 feet')
})
it('speaks of spell resistance only where somebody could resist', () => {
  for (const id of ['bless', 'shield', 'summon-monster-1', 'light', 'stabilize']) expect([id, facts(`action.${id}`, 1)['Spell resistance']]).toEqual([id, undefined])
  expect(facts('action.magic-missile', 1)['Spell resistance']).toBe('Helps against it')
})
it('a bolt out of the sky wants no free place', () => {
  expect(facts('action.call-bolt', 5)['Kind']).toBe('A square')
  expect(facts('action.summon-monster-1', 1)['Kind']).toBe('A free place')
})
it('nothing says that there is no roll while a script rolls', () => {
  const quiet = content.ofKind('action').filter((it) => it.roll === undefined && it.attack === undefined && it.save === undefined && it.target.range !== 'weapon' && it.toggle === undefined)
    .filter((it) => { const handler = it.handler === undefined ? undefined : content.handlers.get(it.handler); return it.aid !== undefined || (handler?.type === 'action' && !handler.certain) })
  expect(quiet.map((it) => it.id)).toEqual([])
})

const stage = SceneSchema.parse({ name: 'S', size: [12, 12], creatures: [{ key: 'lea', hero: hero('bard', 1, 'Lea'), at: [2, 2] }, { key: 'cole', hero: hero('cleric', 3, 'Cole'), at: [3, 2] }, { key: 'rat', monster: 'creature.dire-rat', at: [9, 9] }] })
const cast = prepare(stage, content, { seed: 4 })
const fight = begin(stage, cast, content, () => ({ blocks: 'none', x: 0, y: 0 }))
if (!fight.ok) throw new Error(fight.reason)
const ability = (who: string, action: string) => kit(fight.state, content, cast.ids[who]!).find((a) => a.action === action)!
const card = (who: string, action: string) => sheetOfAbility(ability(who, action), fight.state, content, cast.ids[who]!)
const said = (who: string, action: string) => Object.fromEntries(card(who, action).facts.map(({ name, value }) => [name, value]))
it('an ability that is no spell says its save too', () => {
  // A halfling with Charisma 17 + 2: DC 10 + half of level 1 + 4, and 4 + 4 rounds a day.
  expect(said('lea', 'action.fascinate')).toMatchObject({ Save: 'Will 14 negates', 'Rounds left': '8' })
  expect(said('lea', 'action.fascinate')['Left']).toBeUndefined()
})
it('says how long a spell takes that takes longer than a round', () => {
  const long = { ...ability('cole', 'action.bless'), action: 'action.lesser-restoration', cost: '1-round' as const }
  expect(sheetOfAbility(long, fight.state, content, cast.ids['cole']!).line).toBe('Level 1, 3 full rounds')
})
it('a song goes on by itself, a stance is for this round', () => {
  const on = { road: false, pad: false }
  expect(untilWhen(ability('lea', 'action.inspire-courage'), content, on)).toBe('Goes on until you stop it. Each round costs one.')
  expect(untilWhen({ ...ability('lea', 'action.fight-defensively'), action: 'action.animal-rage' }, content, on)).toBe('A switch. Press: on for this round. Hold: on until you switch it off. Each round costs one.')
  expect(untilWhen(ability('lea', 'action.fight-defensively'), content, on)).toBe('A switch. Press: on for this round. Hold: on until you switch it off.')
  // A finger that stays reads the card and locks nothing.
  expect(untilWhen(ability('lea', 'action.fight-defensively'), content, { ...on, finger: true })).toBe('A switch. Tap: on for this round.')
})
