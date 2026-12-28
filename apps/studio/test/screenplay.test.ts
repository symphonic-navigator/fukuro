// Conversations as a play: readable without YAML, and a line can be changed without touching anything else.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { loadFolder } from '@fukuro/story/node'
import { parseDefinitions } from '@fukuro/story/yaml'
import { CONDITIONS, EFFECTS, type Condition, type Effect } from '@fukuro/story'
import { deedOf, namesIn, playsIn, reword, wordsOf } from '../src/screenplay.ts'

const folder = new URL('../../../stories/tavern', import.meta.url).pathname
const name = namesIn(loadFolder(folder))
const text = readFileSync(`${folder}/innkeeper.yaml`, 'utf8')

test('reads like a play', () => {
  const [play] = playsIn(text, name)
  expect(play!.begins[1]).toEqual({ to: 'back-again', when: 'it has happened before: talk (innkeeper)' })
  const beat = (id: string) => play!.beats.find((it) => it.name === id)!
  expect(beat('welcome').said.map((s) => [s.who, s.when])).toEqual([['Hedda', undefined], ['Odo', 'Odo is here']])
  const haggle = beat('counter').answers.find((a) => a.text.includes('never pay'))!
  expect(haggle).toMatchObject({ check: 'diplomacy, DC 15', once: true, ways: [{ word: 'success', to: 'deal' }, { word: 'failure', to: 'no-deal' }, { word: 'critical success', to: 'deal-and-bottle' }, { word: 'critical failure', to: 'never-means-never' }] })
  expect(beat('counter').answers.find((a) => a.id.startsWith('get-sausage'))!.does[0]).toMatch(/^they get /)
  expect(beat('here-sausage').said[0]!.gestures).toEqual(['Hedda: curtsy'])
  expect(beat('welcome').said[0]!.gestures).toBeUndefined()
  expect(text.split('\n')[beat('counter').line - 1]).toContain('counter~')
})
test('what nobody says is told by the narrator', () => {
  const [dog, straw] = playsIn(readFileSync(`${folder}/dog-and-doors.yaml`, 'utf8'), name)
  expect(dog!.beats[0]!.said.map((s) => s.who)).toEqual(['Narrator', 'Narrator'])
  expect(straw!.beats[0]!.said.map((s) => s.who)).toEqual(['Narrator', 'Narrator'])
})
test.each(Object.values(CONDITIONS).map((it) => it.example))('%s has words', (example) => {
  const words = wordsOf(parseDefinitions(example)[0]!.data as Condition, name)
  expect(words).not.toMatch(/undefined|\[object|\w+\.\w/)
})
test.each(Object.values(EFFECTS).map((it) => it.example))('%s has words, too', (example) => {
  expect(deedOf(parseDefinitions(example)[0]!.data as Effect, name)).not.toMatch(/undefined|\[object|\w+\.\w/)
})
test.each(['Something else.', 'He said: "no" # really', 'Two\nlines', 'true', 'Äpfel, {und} Birnen'])('changes one text to %j and nothing else', (to) => {
  const next = reword(text, 'come-in~qnt0i9', to)!
  const [before, after] = [parseDefinitions(text)[0]!.data as any, parseDefinitions(next)[0]!.data as any]
  expect(after.nodes[0].lines[0].text).toBe(to)
  after.nodes[0].lines[0].text = before.nodes[0].lines[0].text
  expect(after).toEqual(before)
  expect(next.split('\n').length).toBe(text.split('\n').length)
})
test('block texts and comments stay where they are', () => {
  const block = 'id: dialogue.a\nnodes:\n  - id: a~aaaaaa\n    text: >\n      Long\n      words.\n    # why\n    to: end\n'
  expect(reword(block, 'a~aaaaaa', 'Short words.')).toBe('id: dialogue.a\nnodes:\n  - id: a~aaaaaa\n    text: Short words.\n    # why\n    to: end\n')
  expect(reword(block, 'b~bbbbbb', 'x')).toBeNull()
})
