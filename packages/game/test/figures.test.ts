import { expect, test } from 'vitest'
import type { Engine } from '../src/contract.ts'
import { modelFrom, type ModelInfo } from '../src/figures.ts'

const INFO: ModelInfo = { height: 1.2, bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand' }, poses: { idle: { clip: 'idle' } } }
const engine = (names: string[], asked: string[] = []): Engine => ({ version: 1, has: (name) => names.includes(name), file: async (name) => { asked.push(name); throw new Error('no model in here') } })

test('without its file a figure of a game stands in as one of ours, and nobody waits for it', () => {
  const golem = modelFrom(engine([]), { id: 'figure.golem', name: 'Golem', file: 'golem.glb', info: INFO })
  expect(golem.group).toBe('figure')
  expect(golem.loading?.({ asset: golem.id })).toBeNull()
  const figure = golem.build({ asset: golem.id })
  expect(figure.height).toBeGreaterThan(0.5)
  figure.pose('swing', 0.5)
})
test('it asks once for its file in code/files', async () => {
  const asked: string[] = []
  const golem = modelFrom(engine(['golem.glb'], asked), { id: 'figure.golem', name: 'Golem', file: 'golem.glb', info: INFO })
  const coming = golem.loading?.({ asset: golem.id })
  expect(golem.loading?.({ asset: golem.id })).toBe(coming)
  await expect(coming).rejects.toThrow('no model in here')
  expect(asked).toEqual(['golem.glb'])
})
test('a stand-in that does not exist is a mistake of whoever wrote it', () => {
  expect(() => modelFrom(engine([]), { id: 'figure.golem', name: 'Golem', file: 'golem.glb', info: INFO, standIn: 'figure.nobody' })).toThrow('figure.nobody')
})
test('a face for portraits is said by whoever brings the file', () => {
  const figure = (face?: boolean) => modelFrom(engine([]), { id: 'figure.golem', name: 'Golem', file: 'golem.glb', info: INFO, ...(face ? { face } : {}) })
  expect([figure().face, figure(true).face]).toEqual([undefined, true])
})
