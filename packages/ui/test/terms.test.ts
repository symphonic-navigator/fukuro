import { expect, test } from 'vitest'
import { Glossary, type Term } from '../src/terms.tsx'

const term = (id: string, name: string, ...also: string[]): Term => ({ id, name, text: `About ${name}.`, words: [name, ...also] })
const glossary = new Glossary([term('will', 'Will', 'Will save'), term('shaken', 'Shaken', 'shaken'), term('ac', 'Armor class', 'AC')])
const shown = (text: string, ...without: string[]) => glossary.split(text, without).map((it) => (typeof it === 'string' ? it : `[${it.word}]`)).join('')

test('a word is marked where it stands first, whole and in the longest spelling', () => {
  expect(shown('A Will save, or shaken. Another Will save.')).toBe('A [Will save], or [shaken]. Another Will save.')
  expect(shown('Willing, unshaken, AC-DC, AC.')).toBe('Willing, unshaken, AC-DC, [AC].')
})
test('spellings count as they are written: "will" is mostly another word', () => {
  expect(shown('It will hurt.')).toBe('It will hurt.')
})
test('nobody explains a word with itself', () => {
  expect(shown('Shaken: -2 to AC', 'shaken')).toBe('Shaken: -2 to [AC]')
  expect(new Glossary([]).split('Will')).toEqual(['Will'])
})
