import { describe, expect, it } from 'vitest'
import { answer, execute, FORMAT_VERSION, loadGame, openQuestion, saveGame } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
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
  const lacking = (...ids: string[]) => contentOf(pack('test', definitions.filter((d) => !ids.includes((d as { id: string }).id)), handlers))
  it('put aside what is not known here, and take it back when it is', () => {
    const { t, mira } = waiting()
    t.edit((w) => { w.state.pending = null })
    const away = loadGame(saveGame(t.state), lacking('feature.reroll'))
    if (!away.ok) throw new Error(away.problems.join())
    expect(away.notes[0]).toContain('put aside: feature.reroll')
    expect(away.state.creatures[mira]!.feats).toEqual([])
    expect(Object.values(away.state.instances).some((it) => it.feature === 'feature.reroll')).toBe(false)
    const back = loadGame(saveGame(away.state), content)
    if (!back.ok) throw new Error(back.problems.join())
    expect(back.notes.join()).toContain('back: feature.reroll')
    expect(back.state).toEqual({ ...t.state, pending: null })
  })
  const richer = contentOf(pack('test', [...definitions, { id: 'feature.trick-c', name: 'Trick C', kind: 'choice', tags: ['trick'] }, { id: 'item.charm', name: 'Charm', slot: 'neck', features: ['feature.tough'] }, { id: 'class.squire', name: 'Squire', hitDie: 8, bab: 'half', goodSaves: ['will'], table: { 1: [] } }], handlers))
  it('put things aside, and give them back to where they were, or into the bag', () => {
    const t = new Table(richer)
    const mira = t.hero(soldier('Mira', { equipment: [{ item: 'item.sword' }, { item: 'item.charm' }] }))
    const charm = Object.values(t.state.items).find((it) => it.base === 'item.charm')!
    expect(charm.where).toMatchObject({ at: 'worn', creature: mira })
    const away = loadGame(saveGame(t.state), content)
    if (!away.ok) throw new Error(away.problems.join())
    expect([away.state.items[charm.id], away.state.aside!.items[charm.id]!.base]).toEqual([undefined, 'item.charm'])
    const back = loadGame(saveGame(away.state), richer)
    expect(back.ok && [back.state.items[charm.id]!.where, back.state.aside]).toEqual([charm.where, undefined])
    // Meanwhile she has put on another one.
    away.state.items['other'] = { ...away.state.aside!.items[charm.id]!, id: 'other', base: 'item.sword' }
    const later = loadGame(saveGame(away.state), richer)
    expect(later.ok && later.state.items[charm.id]!.where).toEqual({ at: 'in', container: 'bag' })
  })
  it('put aside what was picked for a class', () => {
    const t = new Table(richer)
    const mira = t.hero({ ...soldier('Mira'), classes: [{ id: 'class.soldier', level: 1, choices: { trick: ['feature.trick-c'] } }] })
    const away = loadGame(saveGame(t.state), content)
    expect(away.ok && away.state.creatures[mira]!.progressions[0]!.choices).toEqual({ trick: [] })
    const back = loadGame(saveGame((away as { state: typeof t.state }).state), richer)
    expect(back.ok && [back.state.creatures[mira]!.progressions[0]!.choices, back.state.aside]).toEqual([{ trick: ['feature.trick-c'] }, undefined])
  })
  it('name what nobody can do without', () => {
    const t = new Table(richer)
    t.hero({ ...soldier('Mira'), classes: [{ id: 'class.squire', level: 1 }] })
    expect(loadGame(saveGame(t.state), content)).toEqual({ ok: false, problems: ['The save uses class.squire, which does not exist here.'] })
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
    expect(loadGame(JSON.stringify(old), content)).toMatchObject({ ok: true, state: { secrets: {} }, notes: ['Converted from format 1 to 2.', 'Converted from format 2 to 3.', 'Converted from format 3 to 4.', 'Converted from format 4 to 5.'] })
  })
  it('refuse nonsense and saves from the future', () => {
    const { t } = waiting()
    expect(loadGame('hello', content)).toEqual({ ok: false, problems: ['This is not a saved game.'] })
    expect(loadGame(saveGame(t.state).replace(`"version":${FORMAT_VERSION}`, '"version":9'), content)).toMatchObject({ ok: false })
  })
})
