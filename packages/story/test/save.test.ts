import { describe, expect, it } from 'vitest'
import { loadGame, saveGame } from '../src/index.ts'
import { Bench, contentOf, host } from './helper.ts'

const YAML = `
{ id: state.count, summary: A number., owner: world, kind: number, range: [0, 9] }
---
{ id: character.ann, summary: Ann., name: Ann }
`
const saved = () => {
  const b = new Bench(YAML, { bags: { stored: { 'item.brass': 2 } } }).does({ change: 'state.count', by: 3 }, { fate: 'character.ann', becomes: 'dead' })
  b.draft.log('entered', { place: 'place.x' })
  return { content: b.content, game: b.draft.finish() }
}
describe('saving', () => {
  it('gives back exactly the same game', () => {
    const { content, game } = saved()
    expect(loadGame(saveGame(game, host), content, host)).toEqual({ game, notes: [], changed: false })
  })
  it('follows a renamed state and a renamed character', () => {
    const { game } = saved()
    const content = contentOf('{ id: state.tally, was: [state.count], summary: A number., owner: world, kind: number, range: [0, 9] }\n---\n{ id: character.anna, was: [character.ann], summary: Anna., name: Anna }')
    const loaded = loadGame(saveGame(game, host), content, host)
    expect(loaded.changed).toBe(true)
    expect(loaded.game.story.values).toEqual({ world: { 'state.tally': 3 } })
    expect(Object.keys(loaded.game.story.fates)).toEqual(['character.anna'])
    expect(loaded.notes).toEqual([])
  })
  it('drops what no longer exists, and says so', () => {
    const loaded = loadGame(saveGame(saved().game, host), contentOf('{ id: character.ann, summary: Ann., name: Ann }'), host)
    expect(loaded.game.story.values).toEqual({})
    expect(loaded.notes).toMatchObject([{ code: 'no-longer-there', id: 'state.count' }])
  })
  it('refuses what is no save, a newer one, and a damaged one', () => {
    const { content, game } = saved()
    const text = saveGame(game, host)
    expect(() => loadGame('{"a":1}', content, host)).toThrow('not a save')
    expect(() => loadGame(text.replace('"version":1', '"version":99'), content, host)).toThrow('newer')
    expect(() => loadGame(text.replace('"quests":{}', '"quests":7'), content, host)).toThrow('damaged')
  })
})
