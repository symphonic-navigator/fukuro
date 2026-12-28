// What the party knows about creatures, in the log and in stories.
import { describe, expect, it } from 'vitest'
import type { GameEvent } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { describe as inWords, openStory, prepare, groundOf, SceneSchema, sceneWorld, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const scene = SceneSchema.parse({ name: 'crypt', size: [10, 10], creatures: [{ key: 'aldric', hero: hero('cleric', 3), at: [2, 2] }, { key: 'ghoul', monster: 'creature.ghoul', at: [8, 8] }] })
const prepared = prepare(scene, content, { seed: 1 })
const { state } = prepared
const { host } = openStory(content, { definitions: [] })
const world: StoryWorld = sceneWorld({ scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })) }, prepared)

describe('the log', () => {
  const who = Object.keys(state.creatures).find((id) => state.creatures[id]!.side === 'heroes')!
  const roll = { who, skill: 'skill.knowledge-religion', natural: 12, bonus: 5, total: 17, dc: 11, level: 2, parts: [] }
  const tell = (before: number, level: number, rolls = [roll]) => inWords({ type: 'lore', seq: 1, about: 'creature.ghoul', name: 'Ghoul', before, level, rolls } as GameEvent, state, content)
  it('says who knows what, with the numbers', () => {
    expect(tell(0, 2)).toMatchObject({ text: expect.stringContaining('Ghoul: its defences, strengths and weaknesses (Knowledge (Religion): 12 +5 = 17 vs 11).') })
    expect(tell(1, 4)!.text).toContain('Ghoul: everything')
  })
  it('says so when nobody remembers anything', () => {
    expect(tell(0, 0)!.text).toBe('Ghoul: nobody remembers anything about it.')
    expect(tell(2, 2)!.text).toBe('Ghoul: nobody remembers anything new.')
  })
  it('knows that a book needs no roll', () => expect(tell(0, 1, [])!.text).toBe('The party learns about Ghoul: its defences.'))
})

describe('a story', () => {
  const tell = (at: StoryWorld, more: Record<string, string | number>) => host.apply(at, { do: 'tell-of', with: { creature: 'creature.ghoul', ...more } }, null)
  it('can tell of a creature, and never takes knowledge away', () => {
    const some = tell(world, { parts: 2 })
    expect(some.game.lore['creature.ghoul']).toEqual({ level: 2, met: 0, beaten: 0, last: 0, place: null })
    expect(tell(tell(some, {}), { parts: 1 }).game.lore['creature.ghoul']!.level).toBe(4)
    expect(world.game.lore).toEqual({})
  })
  it('hears of a wrong name at once', () => expect(() => tell(world, { creature: 'creature.gohul' })).toThrow('creature.gohul is no creature of the rules'))
})
