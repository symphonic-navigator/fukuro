// Game code meets a lost picture and the error reports.
import { SceneSchema } from '@fukuro/crpg'
import { openCode } from '@fukuro/game'
import { TableCamera } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { expect, test, vi } from 'vitest'
import { Backstage } from '../src/game/backstage.ts'

// Vite makes this module. There are no recordings here.
vi.mock('virtual:music', () => ({ default: { files: {}, lists: {} } }))
vi.mock('virtual:sounds', () => ({ default: { files: {}, notes: {} } }))
const scene = SceneSchema.parse({ name: 'Hall', size: [20, 20] })
const files = { has: () => false, file: async () => new ArrayBuffer(0) }
function backstage() {
  const code = openCode(() => ({ screens: [{ name: 'title', doc: 'The title.', shot: { at: [3, 4], zoom: 9 } }] }), files)
  const noted: [string, string][] = []
  const studio = { stage: { camera: new TableCamera() }, session: null, editor: { scene }, settings: {}, say() {}, refreshPicture() {}, recorder: { error: (error: Error, step: string) => noted.push([step, error.message]) } }
  return { studio, noted, back: new Backstage(studio as never, rulesContent(loadDefinitions()), code, {}) }
}
test('a screen gives the camera back, also when the picture was made anew meanwhile', () => {
  const { studio, back } = backstage()
  const { camera } = studio.stage
  camera.look(10, 10)
  back.screens.open('title')
  back.stage(() => null)
  back.aim()
  expect([camera.held, camera.target.x]).toEqual([true, 3])
  // Another stage, but the same camera.
  studio.stage = { camera }
  back.rebuild()
  back.aim()
  expect([camera.held, camera.target.x]).toEqual([true, 3])
  back.screens.close()
  back.stage(() => null)
  expect([camera.held, camera.target.x]).toEqual([false, 10])
})
test('a mistake in the code of a game gets a report', () => {
  const { noted, back } = backstage()
  back.calls.run('the show "fire"', () => { throw new Error('no wood') })
  expect(noted).toEqual([['the show "fire"', 'no wood']])
})
