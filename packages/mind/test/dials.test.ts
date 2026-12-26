import { describe, expect, it } from 'vitest'
import { combine, DIALS, dialProblem, DIFFICULTIES, resolve } from '../src/dials.ts'

describe('dials along the chain', () => {
  const layers = [{ from: 'kind.human', values: { courage: 0.6, focus: 0.5 } }, { from: 'trait.bandit', values: { courage: 0.3, flees: true } }, { from: 'Old Tom', values: { courage: 0.8 } }]
  it('what comes later wins, and every step is remembered', () => {
    const { courage, flees, talks } = resolve(layers)
    expect(courage).toEqual({ value: 0.8, pinned: null, from: [{ from: 'engine', value: 0.5 }, { from: 'kind.human', value: 0.6 }, { from: 'trait.bandit', value: 0.3 }, { from: 'Old Tom', value: 0.8 }] })
    expect(flees.value).toBe(true)
    expect(talks.from).toHaveLength(1)
  })
  it('difficulty multiplies how clever somebody is, and nothing else', () => {
    const easy = resolve([{ from: 'x', values: { focus: 0.7, stubbornness: 0.3, courage: 0.7 } }], { difficulty: { name: 'easy', cleverness: 0.6 } })
    expect(easy.focus.value).toBeCloseTo(0.42)
    // 0.7 of cleverness becomes 0.42, so it is more stubborn.
    expect(easy.stubbornness.value).toBeCloseTo(0.58)
    expect(easy.courage.value).toBe(0.7)
    expect(easy.focus.from.at(-1)!.from).toBe('difficulty easy')
  })
  it('above 1 it comes close to the ceiling, never reaches it, and keeps the order; nothing comes from nothing', () => {
    expect(combine(0, 3)).toBe(0)
    expect(combine(0.7, 1.5)).toBeGreaterThan(0.7)
    expect(combine(0.9, 3)).toBeLessThan(1)
    expect(combine(0.9, 3)).toBeGreaterThan(combine(0.7, 3))
  })
  it('a pinned dial stays, and a script has the last word', () => {
    const mad = resolve([{ from: 'kind.trickster', values: { temperature: 0.8 }, pinned: ['temperature'] }], { difficulty: DIFFICULTIES.hard, script: { courage: 1 } })
    expect(mad.temperature).toMatchObject({ value: 0.8, pinned: 'kind.trickster' })
    expect(mad.courage).toMatchObject({ value: 1 })
  })
  it('says what is wrong with a value', () => {
    expect(dialProblem('corage', 1)).toContain('there is no dial "corage"')
    expect(dialProblem('courage', 3)).toBe('"courage" goes from 0 to 1')
    expect(dialProblem('flees', 1)).toContain('needs a yes or no')
    for (const [id, { default: value }] of Object.entries(DIALS)) expect(dialProblem(id, value)).toBeNull()
  })
})
