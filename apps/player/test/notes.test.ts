import { Recorder } from '@fukuro/blackbox'
import { expect, test } from 'vitest'
import { notesIn } from '../frame/notes.ts'
import { Visit, type LastWords, type Word } from '../shell/watchdog.ts'

function setup(last: LastWords | null = null, kept = new Map<string, string>()) {
  const told: Word[] = []
  const recorder = new Recorder({ store: notesIn({ get: (key) => kept.get(key) ?? null, set: (key, text) => void kept.set(key, text) }, (word) => told.push(word), last), id: 'now', now: () => 0, date: () => new Date(0), about: () => ({ scene: 'The Landing' }) })
  recorder.begin([])
  return { recorder, told, kept }
}
test('what the game is doing goes to the watchdog, reports go to the shelf', () => {
  const { recorder, told, kept } = setup()
  recorder.run('draw', () => { throw new Error('no paint') })
  expect(told).toContainEqual({ step: 'draw' })
  expect(told.some((word) => 'look' in word && word.look.includes('The Landing'))).toBe(true)
  expect([...kept.keys()]).toEqual(['fukuro.reports'])
  expect(setup(null, kept).recorder.reports.map((it) => it.text)).toEqual(['no paint'])
  recorder.leave('closed')
  expect(told).toContainEqual({ over: true })
})
test('the last words of a visit that hung become a report, once', () => {
  const look = JSON.stringify({ at: '2026-01-01T00:00:00.000Z', about: { scene: 'The Mill' }, crumbs: ['Open: The Mill'] })
  const { recorder, kept } = setup({ step: 'an endless loop', look })
  expect(recorder.reports).toMatchObject([{ kind: 'hang', text: 'The program hung in "an endless loop"', about: { scene: 'The Mill' } }])
  expect(setup(null, kept).recorder.reports).toHaveLength(1)
  expect(setup({ step: 'idle', look }).recorder.reports).toMatchObject([{ kind: 'gone' }])
})
test('deleted reports stay deleted', () => {
  const { recorder, kept } = setup()
  recorder.error(new Error('gone soon'))
  recorder.clear()
  expect(setup(null, kept).recorder.reports).toEqual([])
})
test('a visit that said goodbye leaves nothing to report, and each game has its own', () => {
  const store = new Map<string, string>()
  const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, text: string) => void store.set(key, text), removeItem: (key: string) => void store.delete(key) }
  const [visit, other] = [new Visit(storage, 'one'), new Visit(storage, 'two')]
  expect(visit.begin()).toBe(false)
  expect(other.begin()).toBe(false)
  visit.end()
  expect([new Visit(storage, 'one').begin(), new Visit(storage, 'two').begin()]).toEqual([false, true])
  const refusing = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') }, removeItem: () => { throw new Error('no') } }
  const refused = new Visit(refusing, 'one')
  expect(refused.begin()).toBe(false)
  refused.end()
})
