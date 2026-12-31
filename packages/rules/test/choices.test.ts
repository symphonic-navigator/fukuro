// Choices of a class that ask who somebody is, that count before anybody has picked, and that open further ones.
import { describe, expect, it } from 'vitest'
import { addHero, buildFaults, featureOptions, openPicks } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers } from './fixtures.ts'

const more: object[] = [
  { id: 'class.priest', name: 'Priest', hitDie: 8, bab: 'half', goodSaves: ['will'], table: { 1: [] }, choices: { power: { at: [1], tag: 'power', usual: ['feature.warm', 'feature.cold'] } } },
  { id: 'feature.warm', name: 'Warmth', kind: 'choice', tags: ['power'], prerequisites: [{ not: 'evil' }], modifiers: [{ stat: 'initiative', value: 1 }] },
  { id: 'feature.cold', name: 'Cold', kind: 'choice', tags: ['power'], prerequisites: [{ not: 'good' }], modifiers: [{ stat: 'initiative', value: 2 }] },
  { id: 'feature.holy', name: 'Holy', kind: 'choice', tags: ['power'], prerequisites: [{ is: 'good' }] },
]
const content = contentOf(pack('test', [...definitions, ...more], handlers))
const priest = (alignment: 'LG' | 'N' | 'NE', picked: string[] = []) => {
  const t = new Table(content)
  const id = t.edit((w) => addHero(w, { name: 'P', ancestry: 'ancestry.human', alignment, scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, classes: [{ id: 'class.priest', level: 1, choices: picked.length > 0 ? { power: picked } : {} }] }))
  return { t, id }
}

describe('who somebody is', () => {
  it('opens some choices and closes others', () => {
    const because = (alignment: 'LG' | 'N' | 'NE') => { const { t, id } = priest(alignment); return Object.fromEntries(t.look((w) => featureOptions(w, id, { progression: 'class.priest', choice: 'power' })).map((o) => [o.id.slice(8), o.because])) }
    expect(because('LG')).toEqual({ warm: [], cold: ['Cold needs somebody who is not good.'], holy: [] })
    expect(because('N')).toEqual({ warm: [], cold: [], holy: ['Holy needs somebody who is good.'] })
    expect(because('NE')).toMatchObject({ warm: ['Warmth needs somebody who is not evil.'], cold: [] })
    const { t, id } = priest('NE', ['feature.warm'])
    expect(t.look((w) => buildFaults(w, id)).map((f) => f.text)).toEqual(['Warmth needs somebody who is not evil.'])
  })
})
describe('what is usual', () => {
  it('counts until somebody picks: the first that fits', () => {
    for (const [alignment, initiative] of [['LG', 1], ['N', 1], ['NE', 2]] as const) {
      const { t, id } = priest(alignment)
      expect(t.stat(id, 'initiative'), alignment).toBe(initiative)
      expect(t.look((w) => buildFaults(w, id)), alignment).toEqual([])
    }
    const { t, id } = priest('N', ['feature.cold'])
    expect([t.stat(id, 'initiative'), t.has(id, 'feature.warm')]).toEqual([2, false])
  })
  it('can still be picked, and nobody is reminded of it', () => {
    const { t, id } = priest('N')
    const open = t.look((w) => openPicks(w, id))
    expect(open.choices).toEqual([{ progression: 'class.priest', choice: 'power', count: 1, usual: true }])
  })
})
