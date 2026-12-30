// The help never lies: every key that does something in the game stands in the table, and the line at the bottom shows only what is in it.
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { CHAPTERS } from '../src/game/book.ts'
import { codesOf, FOOT, keyLines, type KeyPlace } from '../src/game/key-table.ts'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const known = new Set(keyLines(true).flatMap(codesOf))
/** What is only for building in the Studio, or stands in the line of another key. */
const ELSEWHERE = ['u', 'm', 'n', 'shift', 'pageup', 'pagedown', 'g', 'c', 'tab', 'enter']

it('every key that the game listens to is in the help', () => {
  const table = read('../src/ui/Table.tsx')
  const source = read('../src/story/keys.ts') + table.slice(table.indexOf('if (commander && !event.repeat'))
  const found = new Set([...source.matchAll(/key === '([^']+)'/g)].map((m) => m[1]!.toLowerCase()))
  expect(found.size).toBeGreaterThan(15)
  expect([...found].filter((key) => !known.has(key) && !ELSEWHERE.includes(key))).toEqual([])
})
it('and so are those of the frame around a finished game', () => {
  const found = [...read('../../player/frame/main.tsx').matchAll(/event\.key === '([^']+)'/g)].map((m) => m[1]!.toLowerCase())
  expect(found).toContain('f5')
  expect(found.filter((key) => !known.has(key))).toEqual([])
  expect(keyLines(false).some((it) => it.key === 'F5')).toBe(false)
})
it('the arrows and W A S D move the camera, Q and E turn it: that is what the table of the Studio does with them', () => {
  const table = read('../src/ui/Table.tsx')
  expect(table).toContain("axis(['d', 'arrowright'], ['a', 'arrowleft'])")
  expect(table).toContain("axis(['q'], ['e'])")
  const line = (code: string) => keyLines(true).find((it) => it.place === 'everywhere' && codesOf(it).includes(code))?.what
  expect(line('arrowup')).toMatch(/Move the camera/)
  expect(line('q')).toMatch(/Turn the camera/)
})
it('the line at the bottom names keys as the help does, bag and rest among them', () => {
  const at = (...places: KeyPlace[]) => new Set([...keyLines(true).filter((it) => places.includes(it.place)).map((it) => it.key), ...CHAPTERS.map((it) => it.key)])
  expect(FOOT.road.map((it) => it.key).filter((key) => !at('everywhere', 'road').has(key))).toEqual([])
  expect([...FOOT.sight, ...FOOT.strike].map((it) => it.key).filter((key) => !at('sight').has(key))).toEqual([])
  expect(FOOT.fight.map((it) => it.key).filter((key) => !at('everywhere', 'fight').has(key))).toEqual([])
  expect(FOOT.road.map((it) => it.key)).toEqual(expect.arrayContaining(['I', 'N']))
})
