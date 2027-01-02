// The index of the log grows in layers and remembers its answers. It has to say the same as somebody who reads the whole log.
import { expect, it } from 'vitest'
import { LogIndex } from '../src/log.ts'
import type { StoryEvent } from '../src/state.ts'

const entered = (n: number, place: string): StoryEvent => ({ n, at: 0, type: 'entered', place })
const numbers = (events: readonly StoryEvent[]) => events.map((e) => e.n)
const question = {}
const crypts = (index: LogIndex) => index.answer(question, 'entered', 'content', (it) => it.with('entered', 'place', 'place.crypt'))

it('finds everything through many layers, also what was asked before', () => {
  let index = new LogIndex()
  const all: number[] = []
  const inCrypt: number[] = []
  for (let n = 1; n <= 100; n++) {
    if (n % 3 === 0) index.add({ n, at: 0, type: 'reacted', reaction: 'reaction.a' })
    else { index.add(entered(n, n % 2 ? 'place.crypt' : 'place.tower')); all.push(n); if (n % 2) inCrypt.push(n) }
    expect(numbers(index.ofType('entered'))).toEqual(all)
    expect(numbers(crypts(index))).toEqual(inCrypt)
    if (n % 2) index = new LogIndex(index)
  }
})
it('a new entry is seen at once, and the layer below does not see it', () => {
  const below = new LogIndex()
  below.add(entered(1, 'place.crypt'))
  const above = new LogIndex(below)
  expect(numbers(crypts(above))).toEqual([1])
  above.add(entered(2, 'place.crypt'))
  expect(numbers(crypts(above))).toEqual([1, 2])
  expect(numbers(above.ofType('entered'))).toEqual([1, 2])
  expect(numbers(crypts(below))).toEqual([1])
})
it('asks again when the content has changed', () => {
  const index = new LogIndex()
  index.add(entered(1, 'place.crypt'))
  expect(index.answer(question, 'entered', 'old', () => [])).toEqual([])
  expect(numbers(index.answer(question, 'entered', 'new', (it) => it.ofType('entered')))).toEqual([1])
})
