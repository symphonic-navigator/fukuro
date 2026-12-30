import { describe, expect, it } from 'vitest'
import { GameSettingsSchema, readContent, SettingsSchema, withGameSettings } from '../src/index.ts'
import { referenceHost } from '../src/testing.ts'

const read = (story: object | null, game: Parameters<typeof withGameSettings>[1]) =>
  readContent({ definitions: withGameSettings(story ? [{ data: { id: 'settings', ...story } }] : [], game), vocabulary: referenceHost().vocabulary })

describe('settings', () => {
  it('come from the story, then from the game, then from the rulebook and its best known game', () => {
    const { content: { settings }, problems } = read({ night: 'all' }, { night: 'rulebook', held: 'end' })
    expect(problems).toEqual([])
    expect([settings.night, settings.held, settings.falling, settings['party-size']]).toEqual(['all', 'end', 'dies', 6])
  })
  it('count for a story that says nothing at all', () => {
    expect(read(null, { 'party-size': 'any' }).content.settings['party-size']).toBe('any')
    expect(read(null, {}).content.settings).toEqual(SettingsSchema.parse({ id: 'settings' }))
  })
  it('go line by line in groups', () => {
    const { settings } = read({ trade: { ratio: 0.2 } }, { trade: { asks: 3, ratio: 0.9 }, noise: { steps: 5 } }).content
    expect([settings.trade, settings.noise]).toEqual([{ asks: 3, ratio: 0.2, goods: 1 }, { fight: 120, steps: 5, sneaking: 30 }])
  })
  it('of a game are only what makes sense for all stories, and mistakes are told', () => {
    expect(GameSettingsSchema.parse({ night: 'rulebook' })).toEqual({ night: 'rulebook' })
    const wrong = (it: object) => GameSettingsSchema.safeParse(it).error?.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n')
    expect(wrong({ host: './host.ts' })).toContain('host')
    expect(wrong({ night: 'none' })).toMatch(/^night: /)
    expect(wrong({ trade: { asks: 'much' } })).toMatch(/^trade\.asks: /)
  })
})
