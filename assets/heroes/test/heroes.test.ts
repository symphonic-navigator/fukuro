import { Catalog } from '@fukuro/render'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { expect, test } from 'vitest'
import { HERO_ASSETS, hasFile, takesOf } from '../src/index.ts'

const catalog = new Catalog(BASE_ASSETS, HERO_ASSETS)
test.each(HERO_ASSETS.map((a) => [a.id]))('%s has a stand-in while its model is missing', (id) => {
  const figure = catalog.get(id, 'figure')!.build({ asset: id, weapon: 'greatsword' })
  expect(figure.height).toBeGreaterThan(0.5)
  figure.pose('swing', 0.5)
})
test('a missing file is no reason to wait', () => {
  for (const asset of HERO_ASSETS) if (!hasFile(asset.id.startsWith('figure.person') ? 'person.body' : `${asset.id.split('.')[1]}.glb`)) expect(asset.loading?.({ asset: asset.id })).toBeNull()
  expect(takesOf('nobody', 'strike')).toEqual([])
})
