// What the player is told in passing: it piles up, stays as long as reading takes, and then goes.
import { expect, test } from 'vitest'
import { Messages } from '../src/game/messages.ts'

const open = () => { const seen = { changed: 0 }; return { seen, messages: new Messages(() => { seen.changed++ }) } }
const texts = (messages: Messages) => messages.all.map((it) => (it.going ? `(${it.text})` : it.text))

test('the newest is the last, and the sixth sends the first away', () => {
  const { messages } = open()
  for (const n of [1, 2, 3, 4, 5, 6]) messages.add('note', '', `${n}`)
  expect(texts(messages)).toEqual(['(1)', '2', '3', '4', '5', '6'])
})
test('the same again is no second message, but it stays longer', () => {
  const { messages } = open()
  expect([messages.add('bad', '', 'No way'), messages.add('bad', '', 'No way')]).toEqual([true, false])
  expect(messages.all).toMatchObject([{ again: 1 }])
  // Once it is going, it may be said anew.
  messages.burst(messages.all[0]!.id)
  expect(messages.add('bad', '', 'No way')).toBe(true)
  expect(texts(messages)).toEqual(['(No way)', 'No way'])
})
test('long ones stay longer, and so does whoever stands below others', () => {
  const { messages } = open()
  messages.add('note', '', 'Short')
  messages.add('quest', 'New in the journal', 'x'.repeat(60))
  messages.add('note', '', 'Short again')
  const [a, b, c] = messages.all.map((it) => messages.timeFor(it.id))
  expect(a).toBe(4.5)
  expect(b!).toBeGreaterThan(7)
  expect(c!).toBeGreaterThan(b!)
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
