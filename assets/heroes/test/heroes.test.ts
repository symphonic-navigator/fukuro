import { Catalog } from '@fukuro/render'
import { BASE_ASSETS, posedAs } from '@fukuro/assets-base'
import { expect, test } from 'vitest'
import { HOUND } from '../src/figures.ts'
import { HERO_ASSETS, hasFile, takesOf } from '../src/index.ts'

const catalog = new Catalog(BASE_ASSETS, HERO_ASSETS)
test.each(HERO_ASSETS.map((a) => [a.id]))('%s has a stand-in while its model is missing', (id) => {
  const figure = catalog.get(id, 'figure')!.build({ asset: id, weapon: 'greatsword' })
  // A snake in its coil is low.
  expect(figure.height).toBeGreaterThan(figure.falls === 'limp' ? 0.25 : 0.5)
  figure.pose('swing', 0.5)
})
test('a missing file is no reason to wait', () => {
  for (const asset of HERO_ASSETS) if (!hasFile(asset.id.startsWith('figure.person') ? 'person.body' : `${asset.id.split('.')[1]}.glb`)) expect(asset.loading?.({ asset: asset.id })).toBeNull()
  expect(takesOf('nobody', 'strike')).toEqual([])
})
test('a look can put another clip in the place of a pose', () => {
  const gentle = posedAs(HOUND, { asset: 'figure.hound', clips: { bite: 'lick', idle: 'nothing-like-it' } })
  expect(gentle.poses.bite).toEqual({ clip: 'lick', hit: 0.4 })
  expect(gentle.poses.idle).toEqual({ clip: 'idle' })
  expect(HOUND.poses.bite!.clip).toBe('bite')
  expect(posedAs(HOUND, { asset: 'figure.hound' })).toBe(HOUND)
})
