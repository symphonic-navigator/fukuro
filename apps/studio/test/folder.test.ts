import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { answer, finishedScenes } from '../scenes-folder.ts'

test('scenes are written to the folder and come back', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'fukuro-')), 'scenes')
  expect(answer(dir, 'GET', '', '').body).toEqual({})
  expect(answer(dir, 'PUT', 'my-cave', 'name: My cave\n').status).toBe(200)
  writeFileSync(join(dir, 'notes.txt'), 'no scene')
  expect(answer(dir, 'GET', '', '').body).toEqual({ 'my-cave': 'name: My cave\n' })
})
test('players get no scene that is only for trying things out, and no way there', () => {
  const village = '# My village\nname: Village\npassages:\n  - { key: out, name: Out, at: [1, 2], to: forest }\n  - { key: lab, name: Lab, at: [3, 4], to: lab }\n'
  const scenes = { village, forest: 'name: Forest\npassages: [{ key: back, name: Back, at: [1, 1], to: village }]\n', lab: 'name: Lab\ntryout: true\npassages: [{ key: up, name: Up, at: [1, 1], to: village }]\n' }
  const left = finishedScenes(scenes)
  expect(Object.keys(left)).toEqual(['village', 'forest'])
  expect(left['forest']).toBe(scenes.forest)
  expect(left['village']).toContain('to: forest')
  expect(left['village']).not.toContain('lab')
  expect(finishedScenes({ village })).toEqual({ village })
})
test('nothing else can be written', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fukuro-'))
  for (const name of ['../up', 'a/b', '', '.hidden', 'UPPER', 'a.b']) expect(answer(dir, 'PUT', name, 'x').status, name).toBe(400)
  expect(answer(dir, 'DELETE', 'cave', '').status).toBe(400)
  expect(answer(dir, 'PUT', 'huge', 'x'.repeat(30_000_001)).status).toBe(413)
  expect(readdirSync(dir)).toEqual([])
})
