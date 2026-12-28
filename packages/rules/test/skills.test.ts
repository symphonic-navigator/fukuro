// Skills are content: a game drops, merges and invents them. Checks are for everyone who asks for one.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { checkContent, CORE, defineHandler, formatIssue, type ContentPack } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier, table } from './fixtures.ts'

const with_ = (more: object[] = [], extra: Partial<ContentPack> = {}, code: ContentPack['handlers'] = []) =>
  contentOf(pack('test', definitions, handlers), pack('game', more, code, extra))
const issues = (more: object[], extra: Partial<ContentPack> = {}) =>
  checkContent([CORE, pack('test', definitions, handlers), pack('game', more, [], extra)]).issues.map(formatIssue).join('\n')

describe('the number of a skill', () => {
  it('is ranks, ability, 3 for a trained class skill, and the penalty of armor', () => {
    const t = table()
    const a = t.hero(soldier('A', { skills: { climb: 1, spot: 1 } }))
    expect(t.stat(a, 'skill.climb')).toBe(1 + 3 + 3)
    expect(t.stat(a, 'skill.spot')).toBe(1)
    expect(t.stat(a, 'skill.swim')).toBe(3)
    const b = t.hero(soldier('B', { skills: { climb: 1, spot: 1 }, equipment: [{ item: 'item.mail' }] }))
    expect(t.stat(b, 'skill.climb')).toBe(7 - 4)
    expect(t.stat(b, 'skill.spot')).toBe(1)
  })
})

describe('a check', () => {
  const check = (t: Table, actor: string, skill: string, dc: number, more = {}) => {
    t.do({ type: 'check', actor, skill, dc, ...more })
    return t.happened('check')[0]!
  }
  it('works outside of a fight and succeeds when it reaches the DC', () => {
    const t = table()
    const a = t.hero(soldier('A', { skills: { climb: 1 } }))
    expect(check(t.dice(8), a, 'climb', 15)).toMatchObject({ actor: a, check: 'skill.climb', natural: 8, bonus: 7, total: 15, dc: 15, success: true })
    expect(check(t.dice(7), a, 'climb', 15)).toMatchObject({ success: false })
  })
  it('knows no automatic success on a 20 and no automatic failure on a 1', () => {
    const t = table()
    const a = t.hero(soldier('A', { skills: { climb: 1 } }))
    expect(check(t.dice(20), a, 'climb', 28).success).toBe(false)
    expect(check(t.dice(1), a, 'climb', 8).success).toBe(true)
  })
  it('knows both where it is asked to, and the faces of the die say so', () => {
    const t = table()
    const a = t.hero(soldier('A', { skills: { climb: 1 } }))
    expect(check(t.dice(20), a, 'climb', 28, { twenty: true })).toMatchObject({ success: true, faces: 'm'.repeat(19) + 'h' })
    expect(check(t.dice(1), a, 'climb', 8, { one: true })).toMatchObject({ success: false, faces: 'm' + 'h'.repeat(19) })
    expect(check(t.dice(20), a, 'climb', 28, { one: true }).success).toBe(false)
  })
  it('needs training where the skill says so, or above the DC it says', () => {
    const t = table()
    const a = t.hero(soldier('A'))
    expect(t.refused({ type: 'check', actor: a, skill: 'locks', dc: 5 })).toBe('needs training in Locks')
    expect(t.refused({ type: 'check', actor: a, skill: 'old-lore', dc: 11 })).toBe('needs training in Old Lore')
    expect(check(t.dice(10), a, 'old-lore', 10).success).toBe(true)
    const b = t.hero(soldier('B', { skills: { locks: 1 } }))
    expect(check(t.dice(13), b, 'locks', 15).success).toBe(true)
  })
  it('is refused with a reason for skills and people that are not there', () => {
    const t = table()
    const a = t.hero(soldier('A'))
    expect(t.refused({ type: 'check', actor: a, skill: 'juggling', dc: 5 })).toBe('this game has no skill "juggling"')
    expect(t.refused({ type: 'check', actor: 'nobody', skill: 'climb', dc: 5 })).toMatch(/does not exist/)
    t.edit((w) => w.applyFeature(a, 'feature.frozen', { source: a }))
    expect(t.refused({ type: 'check', actor: a, skill: 'climb', dc: 5 })).toBe('cannot do anything now')
  })
  it('carries the id and the tags of its skill, so that features can aim at it', () => {
    const keen = { id: 'feature.keen', name: 'Keen', kind: 'feat', modifiers: [{ stat: 'skill.all', value: 2, when: { tag: 'senses' } }] }
    const t = new Table(with_([keen]))
    const a = t.hero(soldier('A', { feats: ['feature.keen'] }))
    expect(check(t.dice(10), a, 'spot', 12).total).toBe(12)
    expect(check(t.dice(10), a, 'climb', 12).total).toBe(13)
  })
  it('can ask a question and goes on after the answer', () => {
    const t = new Table(contentOf(pack('test', definitions, handlers), pack('game', [{ id: 'feature.lucky', name: 'Lucky', kind: 'feat', on: { 'roll.after': { handler: 'ask-again' } } }], [
      defineHandler({ name: 'ask-again', on: 'roll.after', doc: 'x', run(ctx, event) { if (event.natural < 5 && ctx.askYesNo('again', ctx.self, 'Again?')) event.countsAs = ctx.die(20) } }),
    ])))
    const a = t.hero(soldier('A', { feats: ['feature.lucky'] }))
    t.dice(2, 17).do({ type: 'check', actor: a, skill: 'spot', dc: 15 }, 'yes')
    expect(t.happened('check')[0]).toMatchObject({ natural: 17, success: true })
  })
})

describe('a check with a bare ability', () => {
  // Like a skill, but there is nothing to learn, and armor does not matter unless somebody says so.
  const check = (t: Table, actor: string, skill: string, dc: number) => {
    t.do({ type: 'check', actor, skill, dc })
    return t.happened('check')[0]!
  }
  it('is the die and the ability, without ranks and without the penalty of armor', () => {
    const t = table()
    const a = t.hero(soldier('A', { skills: { climb: 1 }, equipment: [{ item: 'item.mail' }] }))
    expect(check(t.dice(15), a, 'strength', 18)).toMatchObject({ check: 'ability-check.str', natural: 15, bonus: 3, total: 18, success: true })
    expect(check(t.dice(14), a, 'strength', 18)).toMatchObject({ total: 17, success: false })
    expect(check(t.dice(10), a, 'charisma', 12)).toMatchObject({ check: 'ability-check.cha', total: 12, success: true })
  })
  it('gets help of its own, and none that is meant for skills', () => {
    const ram = { id: 'feature.ram', name: 'Ram', kind: 'feat', modifiers: [{ stat: 'ability-check.str', value: 2, type: 'circumstance' }, { stat: 'skill.all', value: 9 }] }
    const t = new Table(with_([ram]))
    const a = t.hero(soldier('A', { feats: ['feature.ram'] }))
    expect(check(t.dice(10), a, 'strength', 15)).toMatchObject({ bonus: 5, success: true })
    expect(check(t.dice(10), a, 'dexterity', 15)).toMatchObject({ bonus: 1 })
  })
  it('can be changed at the same moments, by its tags', () => {
    const t = new Table(with_([{ id: 'feature.sure', name: 'Sure', kind: 'feat', on: { 'check.before': { handler: 'for-sure', when: { tag: 'ability-check.str' } } } }], {}, [
      defineHandler({ name: 'for-sure', on: 'check.before', doc: 'x', run(_, event) { event.automatic = true } }),
    ]))
    const a = t.hero(soldier('A', { feats: ['feature.sure'] }))
    expect(check(t, a, 'strength', 99).success).toBe(true)
    expect(check(t.dice(10), a, 'wisdom', 99).success).toBe(false)
  })
  it('a skill of the game with the same name goes first', () => {
    const t = new Table(with_([{ id: 'skill.strength', name: 'Raw Strength', ability: 'str' }]))
    const a = t.hero(soldier('A', { skills: { strength: 1 } }))
    expect(check(t.dice(10), a, 'strength', 10)).toMatchObject({ check: 'skill.strength', bonus: 4 })
  })
  it('is refused for those who cannot act', () => {
    const t = table()
    const a = t.hero(soldier('A'))
    t.edit((w) => w.applyFeature(a, 'feature.frozen', { source: a }))
    expect(t.refused({ type: 'check', actor: a, skill: 'strength', dc: 5 })).toBe('cannot do anything now')
  })
})

describe('a game with its own skills', () => {
  const athletics = { id: 'skill.athletics', name: 'Athletics', ability: 'str', armor: true, replaces: ['skill.climb', 'skill.swim'] }
  const belt = { id: 'feature.belt', name: 'Belt', kind: 'feat', modifiers: [{ stat: 'skill.climb', value: 2, type: 'competence' }, { stat: 'skill.swim', value: 5, type: 'competence' }] }

  it('merges several into one: the best ranks, any class skill, and modifiers count for the new one', () => {
    const content = with_([athletics, belt])
    const t = new Table(content)
    const a = t.hero(soldier('A', { skills: { climb: 1, swim: 2 }, feats: ['feature.belt'] }))
    // 2 ranks, strength 3, class skill because of climbing, and the better of two competence bonuses.
    expect(t.stat(a, 'skill.athletics')).toBe(2 + 3 + 3 + 5)
    expect(t.stat(a, 'skill.climb')).toBe(13)
    t.dice(7).do({ type: 'check', actor: a, skill: 'climb', dc: 20 })
    expect(t.happened('check')[0]).toMatchObject({ check: 'skill.athletics', success: true })
    expect(content.ofKind('skill').map((s) => s.id).sort()).toEqual(['skill.athletics', 'skill.locks', 'skill.old-lore', 'skill.spot'])
  })
  it('leaves some out, and whoever still names them does no harm', () => {
    const content = with_([belt], { without: ['skill.climb'] })
    const t = new Table(content)
    const a = t.hero(soldier('A', { skills: { climb: 1 }, feats: ['feature.belt'] }))
    expect(content.skill('climb')).toBeNull()
    expect(t.stat(a, 'skill.climb')).toBe(2)
    expect(t.refused({ type: 'check', actor: a, skill: 'climb', dc: 5 })).toBe('this game has no skill "climb"')
  })
  it('defines one again in its own way', () => {
    const t = new Table(with_([{ id: 'skill.climb', name: 'Clambering', ability: 'dex' }], { without: ['skill.climb'] }))
    const a = t.hero(soldier('A', { skills: { climb: 1 } }))
    expect(t.stat(a, 'skill.climb')).toBe(1 + 1 + 3)
  })
  it('invents one with code: it speaks first before a check and has the last word after it', () => {
    const order: string[] = []
    const t = new Table(with_([
      { id: 'skill.dreaming', name: 'Dreaming', on: { 'check.before': { handler: 'moonlight', params: { bonus: 4 } }, 'check.after': { handler: 'nightmare' } } },
      { id: 'feature.watcher', name: 'Watcher', kind: 'feat', on: { 'check.before': { handler: 'watch' }, 'check.after': { handler: 'watch' } } },
    ], {}, [
      defineHandler({ name: 'moonlight', on: 'check.before', doc: 'x', params: z.strictObject({ bonus: z.number() }), run(ctx, event) { order.push('skill before'); event.bonus += ctx.params.bonus } }),
      defineHandler({ name: 'nightmare', on: 'check.after', doc: 'x', run(ctx, event) { order.push('skill after'); if (!event.success) ctx.applyFeature(ctx.self, 'feature.shaky', { source: ctx.self }) } }),
      defineHandler({ name: 'watch', on: ['check.before', 'check.after'], doc: 'x', run(_ctx, _event, moment) { order.push(moment) } }),
    ]))
    const a = t.hero(soldier('A', { feats: ['feature.watcher'] }))
    t.dice(10).do({ type: 'check', actor: a, skill: 'dreaming', dc: 14 })
    expect(t.happened('check')[0]).toMatchObject({ bonus: 4, total: 14, success: true })
    expect(order).toEqual(['skill before', 'check.before', 'check.after', 'skill after'])
    t.dice(9).do({ type: 'check', actor: a, skill: 'dreaming', dc: 14 })
    expect(t.has(a, 'feature.shaky')).toBe(true)
  })
  it('hears about mistakes in sentences', () => {
    expect(issues([{ id: 'feature.x', name: 'X', kind: 'feat', modifiers: [{ stat: 'skill.climp', value: 1 }] }])).toMatch(/no skill "climp", did you mean "climb"/)
    expect(issues([{ id: 'class.x', name: 'X', table: {}, skills: ['swimm'] }])).toMatch(/no skill "swimm", did you mean "swim"/)
    expect(issues([athletics, { id: 'skill.sport', name: 'Sport', replaces: ['skill.swim'] }])).toMatch(/"skill.swim" is already replaced by "skill.athletics"/)
    expect(issues([{ id: 'skill.a', name: 'A', replaces: ['skill.b'] }, { id: 'skill.b', name: 'B', replaces: ['skill.a'] }])).toMatch(/in a circle/)
    expect(issues([], { without: ['skill.climp'] })).toMatch(/nothing to leave out here, did you mean "skill.climb"/)
    expect(issues([{ id: 'skill.x', name: 'X', ability: 'str' }, { id: 'skill.x', name: 'Again', ability: 'str' }])).toMatch(/already defined/)
    expect(issues([{ id: 'skill.a', name: 'A', on: { 'check.before': { handler: 'counts' } } }])).toMatch(/no handler "counts", did you mean "count"/)
  })
})
