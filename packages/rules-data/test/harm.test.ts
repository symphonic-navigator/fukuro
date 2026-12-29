// What ground is likely to do to somebody, without rolling. Fire 1d6: 4 on average, rounded up. Oil burns for 1d3: 2. Grease: DC 10 Acrobatics, then Reflex.
import { describe, expect, it } from 'vitest'
import { Table } from '@fukuro/rules/testing'
import { harmOf, perilsFor } from '@fukuro/rules'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
function setup() {
  const t = new Table(content)
  const iselin = t.hero(hero('wizard', 5))
  const [orc, imp] = [t.monster('creature.orc'), t.monster('creature.orc')] as [string, string]
  t.fight({ [iselin]: [2, 5], [orc]: [9, 5], [imp]: [15, 5] })
  const lay = (ground: string, squares = ['5,5']): string => { let id = ''; t.edit((w) => { id = w.ground.lay(`ground.${ground}`, squares)! }); return id }
  const harm = (ground: string, who = orc) => { const zone = lay(ground); return harmOf(t.state, content, zone, who) }
  return { t, iselin, orc, imp, lay, harm }
}
describe('what ground does to somebody', () => {
  it('fire burns everybody, always', () => {
    const { harm } = setup()
    expect(harm('fire')).toEqual({ damage: 4, types: ['fire'], chance: 1, also: [] })
    expect(harm('burning-oil')).toEqual({ damage: 2, types: ['fire'], chance: 1, also: [] })
  })
  it('it is no harm for whoever is immune, or has enough resistance', () => {
    const { t, harm, orc, iselin } = setup()
    t.edit((w) => { w.applyFeature(orc, 'feature.demon-traits', { source: orc }) })
    expect(harm('burning-oil')).toBeNull()
    expect(harm('burning-oil', iselin)).not.toBeNull()
  })
  it('oil and ice may bring them down, a web may hold them', () => {
    const { harm } = setup()
    const oil = harm('oil')!
    expect([oil.damage, oil.also]).toEqual([0, expect.arrayContaining(['Off Balance', 'Prone'])])
    expect([oil.chance > 0, oil.chance < 1]).toEqual([true, true])
    expect(harm('web')!.also).toEqual(['Webbed'])
  })
  it('water, and steam that hides, are no harm', () => {
    const { harm } = setup()
    expect([harm('water'), harm('steam')]).toEqual([null, null])
  })
  it('looking changes nothing, and a memory of having been burnt does not count', () => {
    const { t, lay, orc } = setup()
    const zone = lay('fire', ['8,5', '9,5'])
    const before = JSON.stringify(t.state)
    expect(harmOf(t.state, content, zone, orc)?.damage).toBe(4)
    expect(JSON.stringify(t.state)).toBe(before)
  })
  it('lists what is bad for one of them', () => {
    const { t, lay, orc, iselin } = setup()
    lay('water'); lay('fire', ['3,3', '4,3'])
    expect(perilsFor(t.state, content, [orc, iselin])).toMatchObject([{ name: 'Fire', squares: ['3,3', '4,3'], harms: { [orc]: { damage: 4 }, [iselin]: { damage: 4 } } }])
  })
})
