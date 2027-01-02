import { expect, test } from 'vitest'
import { hearConsole } from '../src/index.ts'

function listen() {
  const [said, heard] = [[] as unknown[][], [] as string[]]
  const from = { warn: (...words: unknown[]) => void said.push(words), error: (...words: unknown[]) => void said.push(words) }
  const { warn } = from
  return { said, heard, from, warn, stop: hearConsole((voice, text) => void heard.push(`${voice}: ${text}`), from) }
}
test('warnings and errors are heard and still reach the console', () => {
  const { said, heard, from } = listen()
  from.warn('No picture of', { asset: 'a' }, new Error('too much'))
  from.error('gone')
  expect(heard).toEqual(['warn: No picture of {"asset":"a"} too much', 'error: gone'])
  expect(said).toHaveLength(2)
})
test('the same words count three times, and nothing fills the log', () => {
  const { said, heard, from } = listen()
  for (let i = 0; i < 9; i++) from.warn('again')
  expect(heard).toHaveLength(3)
  for (let i = 0; i < 200; i++) from.warn(`new ${i}`)
  expect(heard).toHaveLength(62)
  expect(said).toHaveLength(209)
  from.warn('x'.repeat(5000))
})
test('whoever listens may warn too, and can stop', () => {
  const { heard, from, warn, stop } = listen()
  const inner = hearConsole(() => from.warn('I could not write'), from)
  from.warn('one')
  inner()
  expect(heard).toEqual(['warn: one', 'warn: I could not write'])
  stop()
  expect(from.warn).toBe(warn)
})
