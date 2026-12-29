// The book of grounds: only what the party has met, and what it says comes from the definitions.
import { expect, test } from 'vitest'
import { loadRules } from '@fukuro/rules-data/node'
import { groundBook } from '../src/index.ts'

const content = loadRules()
const book = (...met: string[]) => groundBook({ groundsMet: met.map((it) => `ground.${it}`) }, content)

test('only what the party has met is in it, sorted by name', () => {
  expect(book()).toEqual([])
  expect(book('water', 'no-such-thing', 'ice').map((it) => it.name)).toEqual(['Ice', 'Water'])
})
test('oil: it is slippery, catches fire as a whole, and leads on only to what they have met as well', () => {
  const [oil] = book('oil')
  expect(oil!.facts).toContainEqual({ name: 'Walking', words: 'Every step counts twice' })
  expect(oil!.facts).toContainEqual({ name: 'Lasts', words: 'Until something changes it' })
  expect(oil!.changes).toEqual([{ by: 'Fire', words: 'Turns into Burning Oil, all of it that hangs together', to: null }])
  const [burning, known] = book('oil', 'burning-oil')
  // A pint of oil burns for two rounds.
  expect(burning!.facts).toContainEqual({ name: 'Lasts', words: '2 rounds' })
  expect(burning!.from).toEqual([{ id: 'ground.oil', name: 'Oil', by: 'Fire' }])
  expect(known!.changes[0]!.to).toBe('ground.burning-oil')
})
test('steam hangs in the air, and lightning in water hurts whoever stands in it', () => {
  const [steam, water] = book('water', 'steam')
  expect(steam!.facts).toContainEqual({ name: 'Flying', words: 'Does not help: it hangs in the air' })
  expect(water!.changes.find((it) => it.by === 'Electricity')!.words).toBe('Half of the damage to whoever is on it, as far as it hangs together')
})
