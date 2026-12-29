// The words of the rules: each has an explanation, and no two claim the same spelling.
import { checkContent } from '@fukuro/rules'
import { expect, test } from 'vitest'
import { loadRules } from '../src/node.ts'

test('each word is explained, and each spelling belongs to one of them', () => {
  const content = loadRules()
  const terms = content.ofKind('term')
  expect(terms.length).toBeGreaterThan(30)
  const spellings = terms.flatMap((it) => [it.name, ...it.also])
  expect(spellings.filter((it, i) => spellings.indexOf(it) !== i)).toEqual([])
  for (const { id, text, of } of terms) expect(text ?? content.all().find((it) => it.id === of)?.text, id).toBeTruthy()
})
test('a word that points at nothing is found', () => {
  const { issues } = checkContent([{ name: 'test', definitions: [{ data: { id: 'term.a', name: 'A', of: 'feature.gone' }, source: 'a' }, { data: { id: 'term.b', name: 'B' }, source: 'b' }] } as never])
  const said = issues.map((it) => it.message).join()
  expect(said).toMatch(/feature.gone/)
  expect(said).toMatch(/needs either a text/)
})
