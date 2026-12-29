// What the player is told in passing: it piles up, stays as long as reading takes, and then goes.
import { expect, test } from 'vitest'
import { Messages } from '../src/game/messages.ts'

const open = () => { const seen = { changed: 0 }; return { seen, messages: new Messages(() => { seen.changed++ }) } }
const texts = (messages: Messages) => messages.all.map((it) => (it.going ? `(${it.text})` : it.text))

const said = (messages: Messages, kind: 'said' | 'note' | 'bad', ...all: string[]) => { for (const text of all) messages.add(kind, '', text) }
test('three things that have happened are seen at once, and the others wait until there is room', () => {
  const { messages } = open()
  for (const n of [1, 2, 3, 4, 5]) messages.add('quest', '', `${n}`)
  expect(texts(messages)).toEqual(['1', '2', '3'])
  messages.burst(messages.all[0]!.id)
  expect(texts(messages)).toEqual(['(1)', '2', '3'])
  messages.forget(messages.all[0]!.id)
  expect(texts(messages)).toEqual(['2', '3', '4'])
})
test('things of the same kind share one message, also while it waits', () => {
  const { messages } = open()
  messages.add('item', 'You have now', 'Rope')
  messages.add('item', 'You have now', 'Torch')
  messages.add('item', 'You have now', 'Torch')
  messages.add('item', 'Gone', 'Key')
  expect(texts(messages)).toEqual(['Rope, Torch, Torch', 'Key'])
  messages.add('quest', 'New in the journal', 'Rats')
  messages.add('done', 'Done', 'Find the rope')
  messages.add('done', 'Done', 'Ask Pell')
  messages.forget(messages.all[0]!.id)
  expect(texts(messages)).toEqual(['Key', 'Rats', 'Find the rope, Ask Pell'])
  // A long list is no longer read in passing.
  messages.add('done', 'Done', 'x'.repeat(80))
  messages.forget(messages.all[0]!.id)
  expect(messages.all).toHaveLength(3)
})
test('an answer takes the place of the one before it, and nothing else', () => {
  const { messages } = open()
  messages.add('item', 'You have now', 'Rope')
  said(messages, 'said', 'The gate opens!')
  said(messages, 'bad', 'Too far away')
  said(messages, 'note', 'There is nothing in it')
  expect(texts(messages)).toEqual(['Rope', 'The gate opens!', 'There is nothing in it'])
  said(messages, 'said', 'Run!')
  expect(texts(messages)).toEqual(['Rope', '(The gate opens!)', 'There is nothing in it', 'Run!'])
})
test('the same again is no second message, but it stays longer', () => {
  const { messages } = open()
  expect([messages.add('said', '', 'No way'), messages.add('said', '', 'No way')]).toEqual([true, false])
  expect(messages.all).toMatchObject([{ again: 1 }])
  // Once it is going, it may be said anew.
  messages.burst(messages.all[0]!.id)
  expect(messages.add('said', '', 'No way')).toBe(true)
  expect(texts(messages)).toEqual(['(No way)', 'No way'])
  // Twice as much learned is not the same again.
  expect([messages.add('experience', 'Experience', '+20'), messages.add('experience', 'Experience', '+20')]).toEqual([true, true])
})
test('long ones stay longer, and so does whoever stands below others', () => {
  const { messages } = open()
  messages.add('done', '', 'Short')
  messages.add('quest', 'New in the journal', 'x'.repeat(60))
  messages.add('level', '', 'Short again')
  messages.add('note', '', 'Elsewhere')
  const [a, b, c, d] = messages.all.map((it) => messages.timeFor(it.id))
  expect(a).toBe(4.5)
  expect(b!).toBeGreaterThan(7)
  expect(c!).toBeGreaterThan(b!)
  expect(d).toBe(4.5)
  messages.add('note', '', 'x'.repeat(900))
  expect(messages.timeFor(messages.all.at(-1)!.id)).toBe(16)
})
test('it bursts before it is gone, once', () => {
  const { messages, seen } = open()
  messages.add('note', '', 'One')
  const { id } = messages.all[0]!
  messages.burst(id)
  messages.burst(id)
  expect([messages.all[0]!.going, seen.changed]).toEqual([true, 1])
  messages.forget(id)
  expect(messages.all).toEqual([])
})
