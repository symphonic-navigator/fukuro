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
  messages.add('item', 'Received', 'Rope')
  messages.add('item', 'Received', 'Torch')
  messages.add('item', 'Received', 'Torch')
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
const picture = (art: string) => ({ art, aura: null, sign: null, quality: 'plain' })
test('what the party has gained goes first, even if three others came before it', () => {
  const { messages } = open()
  messages.add('injury', 'Injured until the next rest', 'Brana')
  messages.add('experience', 'Experience', '+600')
  messages.add('level', 'A new level', 'Kester')
  messages.add('quest', 'New in the journal', 'Rats')
  messages.add('item', 'Received', 'Key', [picture('brass-key')])
  expect(texts(messages)).toEqual(['Key', 'Brana', '+600', 'Kester'])
  // The next one waits, until the first has been read.
  messages.add('item', 'Left behind', 'Rope', [picture('rope')])
  messages.add('done', 'Done', 'Fight')
  expect(texts(messages)).toHaveLength(4)
  messages.forget(messages.all[0]!.id)
  expect(texts(messages)).toEqual(['Rope', 'Brana', '+600', 'Kester'])
  // What is given away is nothing to look forward to.
  messages.forget(messages.all[0]!.id)
  messages.add('item', 'Given away', 'Rope')
  expect(texts(messages)).toEqual(['Brana', '+600', 'Kester'])
})
test('things that are gained together share a message with all their pictures, whatever is told between them', () => {
  const { messages } = open()
  messages.add('item', 'Received', 'Key', [picture('brass-key')])
  messages.add('experience', 'Experience', '+600')
  messages.add('item', 'Received', 'Rope', [picture('rope')])
  messages.add('item', 'Received', 'Key', [picture('brass-key')])
  expect(messages.all).toMatchObject([{ text: 'Key, Rope, Key', pictures: [{ art: 'brass-key' }, { art: 'rope' }] }, { text: '+600', pictures: [] }])
  // It is short, but nobody shall miss it.
  expect(messages.timeFor(messages.all[0]!.id)).toBe(8)
})
test('an answer takes the place of the one before it, and nothing else', () => {
  const { messages } = open()
  messages.add('item', 'Received', 'Rope')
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
test('a find stands alone, the next one waits, and neither a click nor other news takes its place', () => {
  const { messages } = open()
  messages.add('found', 'Mira notices', 'Fresh earth', [], 'Somebody has buried something here.')
  messages.add('danger', 'Mira notices a trap', 'Tripwire')
  for (const n of [1, 2, 3]) messages.add('quest', '', `${n}`)
  said(messages, 'bad', 'Too far away')
  expect(texts(messages)).toEqual(['Fresh earth', '1', '2', '3', 'Too far away'])
  // What is written below it takes time to read, too.
  messages.add('found', 'Mira notices', 'A door')
  expect(messages.timeFor(messages.all[0]!.id)).toBeGreaterThan(5)
  messages.burst(messages.all[0]!.id)
  expect(texts(messages)).toEqual(['(Fresh earth)', '1', '2', '3', 'Too far away'])
  messages.forget(messages.all[0]!.id)
  expect(texts(messages)).toEqual(['1', '2', '3', 'Too far away', 'Tripwire'])
})
test('a warning stays when the next click is answered', () => {
  const { messages } = open()
  said(messages, 'bad', 'Too far away')
  messages.add('warn', '', 'The wolf has heard something')
  said(messages, 'note', 'There is nothing in it')
  expect(texts(messages)).toEqual(['The wolf has heard something', 'There is nothing in it'])
})

test('two enemies of the same name are two messages', () => {
  const messages = new Messages(() => {})
  expect([messages.add('slain', 'Mira has slain', 'Dire Rat'), messages.add('slain', 'Mira has slain', 'Dire Rat')]).toEqual([true, true])
  expect(messages.all.length).toBe(2)
})
