// The frame on the left of the screen Hero: when it is there, and what it says about the level.
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { isFramed } from '../src/game/book.ts'
import { levelWords, numbersOf } from '../src/game/numbers.ts'

const at = (page: string | null, more: object = {}) => ({ tale: null, desk: { page, changing: false, trail: [], ...more } }) as unknown as Parameters<typeof isFramed>[0]
test('every page about one hero has the frame, and the others do not', () => {
  for (const page of ['hero', 'gear', 'skills', 'spells', 'portrait']) expect(isFramed(at(page)), page).toBe(true)
  for (const page of ['formation', 'preparations', null]) expect(isFramed(at(page)), String(page)).toBe(false)
})
test('the reactions can be about everybody, and the bar is put in order without it', () => {
  expect(isFramed(at('reactions'))).toBe(false)
  expect(isFramed(at('skills', { changing: true }))).toBe(false)
})
test('the level stands behind one class, and before several', () => {
  expect(levelWords('Wizard 3', 3)).toBe('Wizard, level 3')
  expect(levelWords('Fighter 2, Rogue 1', 3)).toBe('Level 3: Fighter 2, Rogue 1')
  expect(levelWords('', 0)).toBe('No class')
})
test('a skill is dim for those who have not learned it, unless another skill stands in for it', () => {
  // The rulebook: Handle Animal needs training, and a bard who plays the flute well has it at level 2 with Versatile Performance.
  const content = loadRules()
  const table = new Table(content)
  const linnet = hero('bard', 2, 'B')
  const winds = { ...linnet, classes: [{ ...linnet.classes[0]!, choices: { ...linnet.classes[0]!.choices, 'versatile-performance': ['feature.versatile-winds'] } }] }
  const [strings, flute] = [table.hero(linnet), table.hero(winds)]
  const animals = (id: string) => numbersOf(table.state, id, content).skills.find((it) => it.key === 'skill.handle-animal')!
  expect([animals(strings).dim, animals(flute).dim]).toEqual([true, false])
  expect(animals(flute).value).toBe(numbersOf(table.state, flute, content).skills.find((it) => it.key === 'skill.perform')!.value)
})
