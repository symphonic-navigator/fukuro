import { expect, test } from 'vitest'
import { DeedRunner, hintsOf, resolve, wheelIndex, type Button, type Deeds } from '../src/index.ts'

const press = (...pressed: Button[]) => ({ pressed: new Set(pressed), held: new Set(pressed), released: new Set<Button>() })
const hold = (...held: Button[]) => ({ pressed: new Set<Button>(), held: new Set(held), released: new Set<Button>() })
const release = (...released: Button[]) => ({ pressed: new Set<Button>(), held: new Set<Button>(), released: new Set(released) })

test('the topmost layer that knows a button wins, and a window stops what lies below', () => {
  const table = { name: 'table', deeds: { a: { words: 'Go' }, y: { words: 'End' } } }
  const bar = { name: 'bar', deeds: { a: { words: 'Use' } } }
  const words = (deeds: Deeds) => Object.fromEntries(Object.entries(deeds).map(([k, d]) => [k, d.words]))
  expect(words(resolve([table, bar]))).toEqual({ a: 'Use', y: 'End' })
  expect(words(resolve([table, { ...bar, stops: true }]))).toEqual({ a: 'Use' })
})
test('hints come from the same table, and what does the same shares its words', () => {
  const deeds: Deeds = { rb: { words: 'Next target' }, lb: { words: 'Next target' }, a: { words: 'Strike' }, y: { words: '', hold: { words: 'End turn', run() {} } }, back: { words: 'Help', quiet: true } }
  expect(hintsOf(deeds)).toEqual([
    { controls: ['a'], words: 'Strike', hold: false }, { controls: ['y'], words: 'End turn', hold: true }, { controls: ['lb', 'rb'], words: 'Next target', hold: false },
  ])
})
test('what has no words says nothing, short or held', () => {
  expect(hintsOf({ lb: { words: 'Page', hold: { words: '', run() {} } }, x: { words: '' } })).toEqual([{ controls: ['lb'], words: 'Page', hold: false }])
})
test('a keyboard may have keys of its own for what a held button does', () => {
  expect(hintsOf({ a: { words: 'Take', hold: { words: 'How many', keys: 'N', run() {} } } })).toEqual([{ controls: ['a'], words: 'Take', hold: false }, { controls: ['a'], words: 'How many', hold: true, keys: 'N' }])
})
test('a short press and a long one do different things, and never both', () => {
  const done: string[] = []
  const deeds: Deeds = { y: { words: 'Send', run: () => done.push('short'), hold: { words: 'End', run: () => done.push('long') } }, a: { words: 'Go', run: () => done.push('a') } }
  const runner = new DeedRunner()
  runner.step(deeds, press('y'), 0.1)
  expect(runner.holding).toBe('y')
  runner.step(deeds, release('y'), 0.1)
  expect(done).toEqual(['short'])
  runner.step(deeds, press('y'), 0.1)
  for (let i = 0; i < 6; i++) runner.step(deeds, hold('y'), 0.1)
  runner.step(deeds, release('y'), 0.1)
  expect(done).toEqual(['short', 'long'])
  // Without anything for holding it counts at once.
  runner.step(deeds, press('a'), 0.1)
  expect(done.at(-1)).toBe('a')
})
test('what was held before something new began is forgotten', () => {
  const done: string[] = []
  const deeds: Deeds = { y: { words: '', run: () => done.push('short'), hold: { words: 'End', run: () => done.push('long') } } }
  const runner = new DeedRunner()
  runner.step(deeds, press('y'), 0.1)
  runner.forget()
  for (let i = 0; i < 9; i++) runner.step(deeds, hold('y'), 0.1)
  expect([done, runner.holding]).toEqual([[], null])
})
test('a stick points into a wheel: the first piece is up, the rest go clockwise', () => {
  expect(wheelIndex({ x: 0, y: -1 }, 4)).toBe(0)
  expect(wheelIndex({ x: 1, y: 0 }, 4)).toBe(1)
  expect(wheelIndex({ x: 0, y: 1 }, 4)).toBe(2)
  expect(wheelIndex({ x: -1, y: 0 }, 4)).toBe(3)
  expect(wheelIndex({ x: -0.1, y: -1 }, 4)).toBe(0)
  expect(wheelIndex({ x: 0.1, y: 0.1 }, 4)).toBeNull()
  expect(wheelIndex({ x: 0, y: -1 }, 0)).toBeNull()
})
