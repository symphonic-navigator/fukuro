import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { answer } from '../scenes-folder.ts'

test('scenes are written to the folder and come back', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'fukuro-')), 'scenes')
  expect(answer(dir, 'GET', '', '').body).toEqual({})
  expect(answer(dir, 'PUT', 'my-cave', 'name: My cave\n').status).toBe(200)
  writeFileSync(join(dir, 'notes.txt'), 'no scene')
  expect(answer(dir, 'GET', '', '').body).toEqual({ 'my-cave': 'name: My cave\n' })
})
test('nothing else can be written', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fukuro-'))
  for (const name of ['../up', 'a/b', '', '.hidden', 'UPPER', 'a.b']) expect(answer(dir, 'PUT', name, 'x').status, name).toBe(400)
  expect(answer(dir, 'DELETE', 'cave', '').status).toBe(400)
  expect(answer(dir, 'PUT', 'huge', 'x'.repeat(30_000_001)).status).toBe(413)
  expect(readdirSync(dir)).toEqual([])
})
