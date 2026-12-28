// For whoever tries out a game: what the next d20 of one side shows is decided beforehand.
import { describe, expect, it } from 'vitest'
import { execute, loadGame, saveGame, type GameState } from '../src/index.ts'
import { content, soldier, table } from './fixtures.ts'

const arrange = (state: GameState, natural: number, keep = false): GameState => ({ ...state, arranged: { natural, side: 'heroes', keep } })
function ready() {
  const t = table()
  const a = t.hero(soldier('A', { skills: { climb: 1 } }))
  const brute = t.monster('creature.brute')
  const climb = () => { t.do({ type: 'check', actor: a, skill: 'climb', dc: 15 }); return t.happened('check')[0]!.natural }
  return { t, a, brute, climb }
}

describe('an arranged roll', () => {
  it('shows what was asked for, once, and the dice go on as if nothing had been', () => {
    const { t, climb } = ready()
    t.dice(7, 8)
    t.state = arrange(t.state, 20)
    expect([climb(), t.state.arranged, climb(), climb()]).toEqual([20, undefined, 7, 8])
  })
  it('stays until it is taken away, if it is to be kept', () => {
    const { t, climb } = ready()
    t.state = arrange(t.dice(7).state, 1, true)
    expect([climb(), climb(), climb()]).toEqual([1, 1, 1])
    const { arranged: _, ...rest } = t.state
    t.state = rest
    expect(climb()).toBe(7)
  })
  it('is only for the side it was arranged for', () => {
    const { t, brute, climb } = ready()
    t.state = arrange(t.dice(3, 4).state, 20)
    t.do({ type: 'check', actor: brute, skill: 'climb', dc: 15 })
    expect([t.happened('check')[0]!.natural, climb()]).toEqual([3, 20])
  })
  it('is not used up by a roll that nobody hears of, nor by other dice', () => {
    const { t, a, climb } = ready()
    t.state = arrange(t.dice(3, 4).state, 20)
    t.edit((w) => { w.skillCheck(a, 'climb', 10, { unseen: true }); w.roll('1d6', a, 'a test') })
    expect([t.state.arranged?.natural, climb()]).toEqual([20, 20])
  })
  it('counts as rolled: a natural 20 hits, and the confirmation is left to the dice', () => {
    const { t, a, brute } = ready()
    t.fight({ [a]: [5, 5], [brute]: [6, 5] }).turnOf(a)
    t.state = arrange(t.dice(2, 3, 3).state, 20)
    t.do({ type: 'attack', actor: a, target: brute })
    expect(t.happened('attack')[0]).toMatchObject({ natural: 20, outcome: 'hit', confirm: { natural: 2 } })
  })
  it('is saved with the game, and games without one are as they were', () => {
    const { t } = ready()
    const loaded = loadGame(saveGame(arrange(t.state, 12)), content)
    expect(loaded.ok && loaded.state.arranged).toEqual({ natural: 12, side: 'heroes', keep: false })
    expect('arranged' in t.state).toBe(false)
    expect(execute(t.state, { type: 'end-turn', actor: 'x' }, content).status).toBe('rejected')
  })
})
