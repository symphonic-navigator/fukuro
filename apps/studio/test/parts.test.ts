// Pages as parts: what a game can copy, what the copy knows, and what our own pages may know.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PAGE_IDS, WINDOW_IDS } from '@fukuro/game'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { ENGINE } from '../game-folder.ts'
import { copyable, copyOf, oldCopies } from '../parts-folder.ts'
import { CHAPTERS } from '../src/game/book.ts'

let code: string
beforeEach(() => { code = mkdtempSync(join(tmpdir(), 'fukuro-parts-')); mkdirSync(join(code, 'parts')) })
afterEach(() => rmSync(code, { recursive: true, force: true }))
const ours = (id: string) => readFileSync(join(ENGINE, 'apps/studio/src/parts', `${id}.tsx`), 'utf8')

test('the names a game may replace are those of the book, and of a few windows', () => {
  expect(CHAPTERS.map((it) => it.id)).toEqual([...PAGE_IDS])
  for (const id of copyable()) expect([...PAGE_IDS, ...WINDOW_IDS]).toContain(id)
})
test('our pages in the folder know no more than a page of a game does', () => {
  for (const id of copyable()) {
    expect(ours(id)).toMatch(/^\/\*\* @jsxImportSource @fukuro\/game \*\/\n/)
    for (const [, from] of ours(id).matchAll(/from '([^']+)'/g)) expect(['@fukuro/game', '@fukuro/game/ui', '@fukuro/game/react']).toContain(from)
  }
})
test('a copy is our page and one line more, and the check speaks up only when ours has changed', () => {
  const copy = copyOf('camp')!
  expect(copy.split('\n').filter((_, i) => i !== 1).join('\n')).toBe(ours('camp'))
  writeFileSync(join(code, 'parts/camp.tsx'), copy.replace('Who comes along?', 'Under which stars?'))
  expect(oldCopies(code)).toEqual([])
  writeFileSync(join(code, 'parts/camp.tsx'), copy.replace(/as of [0-9a-f]{12}/, 'as of 0123456789ab'))
  expect(oldCopies(code)).toEqual([expect.stringMatching(/^code\/parts\/camp.tsx is a copy of the page "camp", which has changed in the engine since\. .*write [0-9a-f]{12} into its second line\.$/)])
  writeFileSync(join(code, 'parts/camp.tsx'), copy.replace('the page "camp"', 'the page "tent"'))
  expect(oldCopies(code)[0]).toMatch(/does not have any more/)
})
test('there is no copy of a page that is not there, and no folder is fine', () => {
  expect(copyOf('../gui/Book')).toBeNull()
  expect(oldCopies(join(code, 'nowhere'))).toEqual([])
  expect(readdirSync(code)).toEqual(['parts'])
})
test('every file of the library says where its elements come from, because the check of a game reads it with its own', () => {
  for (const file of readdirSync(join(ENGINE, 'packages/ui/src'), { recursive: true, encoding: 'utf8' })) if (file.endsWith('.tsx')) expect(readFileSync(join(ENGINE, 'packages/ui/src', file), 'utf8'), file).toMatch(/^\/\*\* @jsxImportSource react \*\//)
})
