// The list of what is wrong, while somebody builds.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { SceneSchema } from '@fukuro/crpg'
import { openCode } from '@fukuro/game'
import { Catalog } from '@fukuro/render'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test, vi } from 'vitest'
import { Review } from '../src/review.ts'
import { Library } from '../src/story/library.ts'

const content = loadRules()
const game = { content, library: new Library({}, content), catalog: new Catalog(BASE_ASSETS), scripts: [], code: openCode(undefined) }
const scene = SceneSchema.parse({ name: 'Yard', size: [10, 10], creatures: [{ key: 'orc', monster: 'creature.orc', at: [4, 4] }, { key: 'wolf', monster: 'creature.wolf', at: [4, 4] }] })

test('it names what is wrong and where, faults first', () => {
  const problems = new Review(game, () => {}).look({ ...scene, story: 'nowhere' })
  expect(problems.map((p) => [p.severity, p.where, p.text]).slice(0, 2)).toEqual([['fault', 'creatures.wolf', 'wolf stands where orc stands, at [4, 4].'], ['fault', '', 'there is no story "nowhere". There are none yet.']])
})
test('it looks once after many changes', () => {
  vi.useFakeTimers()
  const changed = vi.fn()
  const review = new Review(game, changed)
  for (let i = 0; i < 5; i++) review.follow({ ...scene, name: `Yard ${i}` })
  expect(review.problems).toBeNull()
  vi.advanceTimersByTime(700)
  expect(changed).toHaveBeenCalledTimes(1)
  expect(review.problems).toHaveLength(1)
  vi.useRealTimers()
})
test('all files at once, also those that cannot be read', async () => {
  const all = await new Review(game, () => {}).all({ good: 'name: Good\nsize: [8, 8]\ncreatures: [{ key: brana, hero: fighter 3, at: [2, 2] }]', bad: 'name: [' }, content)
  expect(all.map((f) => [f.file, f.problems[0]!.code])).toEqual([['bad', 'unread']])
})
