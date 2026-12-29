import { expect, test, vi } from 'vitest'
import { Calls, defineLine, faultsOfLines, LineFileSchema, linesAt, type GameView, type Line, type LineScene, type Person } from '../src/index.ts'

const person = (id: string, name: string, character: string | null): Person => ({ id, key: null, character, name } as unknown as Person)
const rowan = person('c1', 'Rowan', 'character.rowan')
const brana = person('c2', 'Brana', 'character.brana')
const people = [rowan, brana]
const values: Record<string, unknown> = { 'state.moon': { phase: 3 } }
const game = { state: (id: string) => values[id] ?? null } as unknown as GameView
const lines = (...all: object[]): Line[] => LineFileSchema.parse(all.map((it) => ({ at: 'hero.facts', name: 'Friendship', script: 'told', ...it })))
function at(value: (scene: LineScene) => unknown, all = lines({}), about = 'c1') {
  const said: string[] = []
  const calls = new Calls((text) => said.push(text))
  const scripts = [defineLine({ name: 'told', doc: '', params: { most: { kind: 'number', doc: 'The most', default: 100 } }, value: value as never })]
  const ask = () => linesAt('hero.facts', about, { lines: all, scripts, people, game, calls })
  return { got: ask(), again: ask, said }
}

test('the source is whoever the page is about, unless the line names somebody; the target only if named', () => {
  const names = ({ source, target }: LineScene) => `${source.name} and ${target?.name ?? 'nobody'}`
  expect(at(names).got).toEqual([{ name: 'Friendship', text: undefined, value: 'Rowan and nobody' }])
  expect(at(names, lines({ with: { target: 'brana' } })).got[0]!.value).toBe('Rowan and Brana')
  expect(at(names, lines({ with: { source: 'character.brana', target: 'Rowan' } })).got[0]!.value).toBe('Brana and Rowan')
})
test('no line with oneself, with somebody who is not in the game, or for another place', () => {
  expect(at(() => 1, lines({ with: { target: 'rowan' } })).got).toEqual([])
  expect(at(() => 1, lines({ with: { target: 'nobody' } })).got).toEqual([])
  expect(at(() => 1, lines({ at: 'camp.person' })).got).toEqual([])
})
test('other values under "with" are parameters, with what is usual for the rest', () => {
  expect(at(({ params }) => params['most'] as number).got[0]!.value).toBe(100)
  expect(at(({ params }) => params['most'] as number, lines({ with: { most: 10 } })).got[0]!.value).toBe(10)
})
test('a number, a text or a bar; nothing gives no line', () => {
  expect(at(() => 0).got[0]!.value).toBe(0)
  expect(at(() => ({ bar: 1.4, text: 'much' })).got[0]!.value).toEqual({ bar: 1, text: 'much' })
  for (const nothing of [null, undefined, '']) expect(at(() => nothing).got).toEqual([])
})
test('a script that breaks costs its line, and is reported once', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { got, again, said } = at(() => { throw new Error('no idea') })
  expect([got, again(), said]).toEqual([[], [], ['The line "Friendship" broke off: no idea']])
  expect(at(() => ({ wrong: 1 })).said[0]).toMatch(/has to give back a number, a text/)
  vi.restoreAllMocks()
})
test('looking changes nothing in the state', () => {
  at(({ game: it }) => { (it.state('state.moon') as { phase: number }).phase = 9; return 1 })
  expect(values['state.moon']).toEqual({ phase: 3 })
})
test('the check names places, scripts and parameters that are not there', () => {
  const scripts = [defineLine({ name: 'told', doc: '', params: { most: { kind: 'number', doc: 'The most' } }, value: () => 1 })]
  const faults = (line: object) => faultsOfLines(lines(line), { lines: scripts, parts: [{ id: 'stars', doc: '', places: ['stars.person'], show: () => null }] as never }).join('\n')
  expect(faults({ with: { most: 1, target: 'brana' } })).toBe('')
  expect(faults({ at: 'stars.person', with: { most: 1 } })).toBe('')
  expect(faults({ at: 'heros.facts', with: { most: 1 } })).toMatch(/stands at "heros.facts", which is no place. There are: hero.facts, gear.facts, camp.person, companions.person, stars.person/)
  expect(faults({ script: 'tolt' })).toMatch(/asks the script "tolt".*There are: told/)
  expect(faults({})).toMatch(/needs "most"/)
})
