import { describe, expect, it } from 'vitest'
import { answer, execute, FORMAT_VERSION, loadGame, openQuestion, saveGame } from '../src/index.ts'
import { contentOf, pack } from '../src/testing.ts'
import { content, definitions, handlers, soldier, table } from './fixtures.ts'

const waiting = () => {
  const t = table()
  const mira = t.hero(soldier('Mira', { feats: ['feature.reroll'] }))
  const brute = t.monster('creature.brute')
  t.fight({ [mira]: [5, 5], [brute]: [6, 5] }).turnOf(mira).dice(3, 18, 6)
  const result = execute(t.state, { type: 'attack', actor: mira, target: brute }, content)
  if (result.status !== 'question') throw new Error('expected a question')
  return { t, mira, brute, result }
}

describe('questions', () => {
  it('stop in the middle of an attack and continue after the answer', () => {
    const { result, brute } = waiting()
    expect(result.question).toMatchObject({ kind: 'reroll', prompt: 'Rolled 3. Roll again?' })
    const done = answer(result.state, 'yes', content)
    expect(done).toMatchObject({ status: 'done' })
    if (done.status !== 'done') return
    expect(done.events.find((e) => e.type === 'attack')).toMatchObject({ target: brute, natural: 18, outcome: 'hit' })
  })
  it('refuse other commands and wrong answers meanwhile', () => {
    const { result, mira } = waiting()
    expect(execute(result.state, { type: 'end-turn', actor: mira }, content)).toMatchObject({ status: 'rejected' })
    expect(answer(result.state, 'maybe', content)).toMatchObject({ status: 'rejected' })
  })
  it('are answered by a standing answer', () => {
    const { t, mira, brute } = waiting()
    t.edit((w) => { w.creature(mira).policies['reroll'] = 'no' })
    t.dice(3)
    expect(execute(t.state, { type: 'attack', actor: mira, target: brute }, content).status).toBe('done')
  })
})

describe('saved games', () => {
  it('continue identically, even with an open question', () => {
    const { result } = waiting()
    const loaded = loadGame(saveGame(result.state), content)
    if (!loaded.ok) throw new Error(loaded.problems.join())
    expect(loaded.notes).toEqual([])
    expect(openQuestion(loaded.state, content)?.question).toEqual(result.question)
    expect(answer(loaded.state, 'yes', content)).toEqual(answer(result.state, 'yes', content))
  })
  it('drop the open question when the rules have changed', () => {
    const { result } = waiting()
    const other = contentOf(pack('test', [...definitions, { id: 'feature.new', name: 'New', kind: 'feat' }], handlers))
    const loaded = loadGame(saveGame(result.state), other)
    expect(loaded).toMatchObject({ ok: true, state: { pending: null } })
    expect(loaded.ok && loaded.notes[0]).toMatch(/starts over/)
  })
  it('name content that is missing', () => {
    const { t } = waiting()
    const poorer = contentOf(pack('test', definitions.filter((d) => (d as { id: string }).id !== 'feature.reroll'), handlers))
    expect(loadGame(saveGame(t.state), poorer)).toEqual({ ok: false, problems: ['The save uses feature.reroll, which does not exist here.'] })
  })
  it('go through every migration in between', () => {
    const { t } = waiting()
    const old = JSON.parse(saveGame(t.state))
    old.state.purse = 5
    const migrations = { [FORMAT_VERSION]: ({ purse, ...state }: Record<string, any>) => ({ ...state, clock: state['clock'] + purse }) }
    const loaded = loadGame(JSON.stringify(old), content, { version: FORMAT_VERSION + 1, migrations })
    expect(loaded).toMatchObject({ ok: true, state: { clock: t.state.clock + 5 }, notes: [`Converted from format ${FORMAT_VERSION} to ${FORMAT_VERSION + 1}.`] })
  })
  it('of format 1 know of nothing hidden', () => {
    const { t } = waiting()
    const old = JSON.parse(saveGame(t.state))
    old.version = old.state.formatVersion = 1
    delete old.state.secrets
    expect(loadGame(JSON.stringify(old), content)).toMatchObject({ ok: true, state: { secrets: {} }, notes: ['Converted from format 1 to 2.', 'Converted from format 2 to 3.', 'Converted from format 3 to 4.'] })
  })
  it('refuse nonsense and saves from the future', () => {
    const { t } = waiting()
    expect(loadGame('hello', content)).toEqual({ ok: false, problems: ['This is not a saved game.'] })
    expect(loadGame(saveGame(t.state).replace(`"version":${FORMAT_VERSION}`, '"version":9'), content)).toMatchObject({ ok: false })
  })
})
