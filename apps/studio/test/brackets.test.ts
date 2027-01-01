// What stands in brackets behind a feat, what grows with a level, and who is next when somebody is done. Numbers from the rulebook.
import { addHero, change, levelPreview, newGame, type GameState, type HeroSpec } from '@fukuro/rules'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { bracketsOf, grown } from '../src/game/brackets.ts'
import { learnedOf } from '../src/game/learned.ts'
import { whoIsNext } from '../src/gui/screen.ts'

const content = loadRules()
const TENS = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
function party(...specs: { cls: string; level: number; experience: number; more?: Partial<HeroSpec> }[]): { state: GameState; ids: string[] } {
  const { state, result: ids } = change(newGame({ fingerprint: content.fingerprint }), content, (w) => specs.map(({ cls, level, experience, more }, i) => {
    // A dwarf gets no score to choose, and no feat and skill point more.
    const id = addHero(w, { name: `H${i}`, ancestry: 'ancestry.dwarf', scores: TENS, classes: [{ id: `class.${cls}`, level }], ...more })
    w.creature(id).experience = experience
    w.state.party.push({ creature: id, as: 'active' })
    return id
  }))
  return { state, ids }
}

test('the bonus stands in brackets, also for what is only looked at', () => {
  const { state, ids: [id] } = party({ cls: 'fighter', level: 1, experience: 0, more: { scores: { ...TENS, dex: 14 } } })
  expect(bracketsOf(state, content, id!, 'feature.combat-reflexes')).toBe('+2 attacks of opportunity per round, from Dexterity bonus +2')
  expect(bracketsOf(state, content, id!, 'feature.dodge')).toBeNull()
})
test('the page of feats has it, too', () => {
  const { state, ids: [id] } = party({ cls: 'fighter', level: 1, experience: 0, more: { scores: { ...TENS, dex: 14 }, feats: ['feature.combat-reflexes'] } })
  const learned = learnedOf(state, content, id!).flatMap((it) => it.list)
  expect(learned.find((it) => it.id === 'feature.combat-reflexes')).toMatchObject({ comesTo: '+2 attacks of opportunity per round, from Dexterity bonus +2' })
  expect(learned.some((it) => 'comesTo' in it && !it.comesTo)).toBe(false)
})
test('a level says what it makes of what they have already', () => {
  const { state, ids: [id] } = party({ cls: 'rogue', level: 2, experience: 99_999 })
  // The second die of Sneak Attack comes on level 3, and so does the first point of Trap Sense, which is new and no change.
  expect(grown(state, levelPreview(state, content, id!, { into: 'class.rogue' }), id!, content)).toEqual([{ name: 'Sneak Attack: damage', from: '1d6', to: '2d6' }])
})
test('a point of Dexterity counts for the feat that goes by it', () => {
  const { state, ids: [id] } = party({ cls: 'fighter', level: 3, experience: 99_999, more: { scores: { ...TENS, dex: 13 }, feats: ['feature.combat-reflexes'] } })
  const grow = (raise: 'dex' | 'str') => grown(state, levelPreview(state, content, id!, { into: 'class.fighter', raise: [raise] }), id!, content).filter((it) => it.name.startsWith('Combat Reflexes'))
  expect(grow('dex')).toEqual([{ name: 'Combat Reflexes: attacks of opportunity per round', from: '+1', to: '+2' }])
  expect(grow('str')).toEqual([])
})
test('next comes whoever has a level, then whoever has something to choose, and never who is done', () => {
  const done = { feats: ['feature.dodge'] }
  const { state, ids: [a, b, c, d] } = party({ cls: 'fighter', level: 1, experience: 0 }, { cls: 'fighter', level: 1, experience: 99_999, more: done }, { cls: 'rogue', level: 1, experience: 0 }, { cls: 'fighter', level: 1, experience: 99_999 })
  expect(whoIsNext(state, content, [a!, b!, c!, d!], c!)).toEqual([b, d, a])
  expect(whoIsNext(state, content, [b!], b!)).toEqual([])
})
