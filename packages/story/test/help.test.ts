// Help with a roll, and another roll after a failure. The world here has two helps, a blessing for free and a spell, and points in a purse.
import { describe, expect, it } from 'vitest'
import { chanceOf, checkContent, checkStory, createStory, type CheckRequest, type Help, type Host, type Step } from '../src/index.ts'
import { hash } from '../src/names.ts'
import { type RefWorld } from '../src/testing.ts'
import { contentOf, host as plain, world } from './helper.ts'

type W = RefWorld & { spells?: number; points?: number }
const GAIN: Record<string, number> = { blessing: 1, spell: 4 }
const help = (id: string, noticed = false): Help => ({ id, name: id, text: '', by: 'friend', gain: GAIN[id]!, cost: id === 'spell' ? 'rest' : 'free', price: '', left: null, lasts: '', tags: ['magic'], noticed, drawback: false, others: [] })
const wanted = (w: W, c: CheckRequest) => (c.help === 'none' ? [] : ['blessing', ...(c.with ?? [])])
const more = (w: W, c: CheckRequest) => wanted(w, c).reduce((sum, id) => sum + GAIN[id]!, 0)
const host: Host<W> = {
  ...(plain as unknown as Host<W>),
  helps: (w, c) => (c.help === 'none' ? { given: [], offers: [], best: [], most: [] } : { given: [help('blessing')], offers: (w.spells ?? 1) > 0 ? [help('spell', c.notices?.includes('magic'))] : [], best: ['spell'], most: ['spell'] }),
  outlook(w, c) { const it = plain.outlook(w, c); return it.possible ? { ...it, bonus: it.bonus + more(w, c), chance: chanceOf(c, it.bonus + more(w, c)) } : it },
  check(w, c) {
    if (c.with?.includes('spell') && w.spells === 0) return { status: 'refused', because: 'No spell left.' }
    const it = plain.check(w, c, [])
    if (it.status !== 'rolled') throw new Error(it.status)
    const [bonus, total] = [it.bonus + more(w, c), it.total + more(w, c)]
    return { ...it, bonus, total, success: total >= c.dc, helps: wanted(w, c), noticed: Boolean(c.notices?.length && c.with?.length), world: { ...(it.world as W), spells: (w.spells ?? 1) - (c.with?.includes('spell') ? 1 : 0), points: (w.points ?? 0) - (c.again ?? 0) } }
  },
  again: (w) => ({ name: 'Luck', left: w.points ?? 0, most: 3 }),
  rolled: (before, after) => ({ ...before, rolls: after.rolls, dice: after.dice }),
}
const D = (check: string, more = '', dc = 12, once = '') => `
{ id: character.ann, summary: Ann., name: Ann, dialogue: dialogue.d }
---
id: dialogue.d
summary: D.
voice: character.ann
start: [{ to: a }]
nodes:
  - id: a
    text: Well?
    options:
      - { id: ask, text: Please., summary: Asks., ${once}check: { skill: charm, dc: ${dc}, success: yes, failure: no, ${check} } }
      - { id: bye, text: Bye, leave: true }
  - { id: yes, text: Yes., to: end }
  - { id: no, text: No., to: end }${more}`
const begin = (check = '', input: Partial<W> = {}, dc = 12) => {
  const story = createStory({ content: contentOf(D(check, '', dc)), host })
  const game = story.start({ ...world({ here: ['character.ann'] }), ...input }, { seed: 3 }).game
  const step = story.talk(game, { with: 'character.ann' })
  if (step.status !== 'talking') throw new Error(step.status)
  return { story, talk: step.talk }
}
const failedOf = (step: Step<W>) => { if (step.status !== 'failed') throw new Error(JSON.stringify(step).slice(0, 300)); return step }
const talkOf = (step: Step<W>) => { if (step.status !== 'talking') throw new Error(JSON.stringify(step).slice(0, 300)); return step.talk }
const rollOf = (step: Step<W>) => talkOf(step).draft.story.log.filter((e) => e.type === 'check')

describe('help before a roll', () => {
  it('says how it looks now, and with what', () => {
    const { story, talk } = begin()
    // DC 12 and +1 for free: 11 or more. With the spell 7 or more.
    expect(story.help(talk, 'ask')).toMatchObject({ skill: 'charm', roller: 'hero', dc: 12, bonus: 1, chance: 0.5, best: 0.7, choice: ['spell'], with: [], given: [{ id: 'blessing' }], offers: [{ id: 'spell', on: false, more: expect.closeTo(0.2) }] })
    expect(story.help(talk, 'ask', { with: ['spell', 'gone'] })).toMatchObject({ bonus: 5, chance: 0.7, with: ['spell'], offers: [{ on: true, more: expect.closeTo(0.2) }] })
    expect(story.help(talk, 'bye')).toBeNull()
  })
  it('counts with the roll, is paid with it, and stands in the log', () => {
    const { story, talk } = begin('', { rolls: [7] })
    const step = story.choose(talk, 'ask', { with: ['spell'] })
    expect(rollOf(step)).toMatchObject([{ natural: 7, bonus: 5, total: 12, success: true, helps: ['blessing', 'spell'] }])
    expect(talkOf(step).draft.world.spells).toBe(0)
    expect(talk.draft.world.spells).toBeUndefined()
  })
  it('what cannot be done leaves everything as it was', () => {
    const { story, talk } = begin('', { spells: 0 })
    expect(story.choose(talk, 'ask', { with: ['spell'] })).toMatchObject({ status: 'rejected', reason: { code: 'help-failed' }, because: 'No spell left.' })
  })
  it('a check can forbid it, and say why', () => {
    const { story, talk } = begin('help: none, why-no-help: She wants to hear you alone.')
    expect(story.help(talk, 'ask')).toMatchObject({ bonus: 0, offers: [], given: [], because: 'She wants to hear you alone.' })
  })
  it('the story hears that it was noticed, and the check says if nobody asks', () => {
    const { story, talk } = begin('notices: [magic]', { rolls: [19] })
    expect(rollOf(story.choose(talk, 'ask', { with: ['spell'] }))[0]).toMatchObject({ noticed: true })
    const codes = (more = '') => checkContent(contentOf(D('notices: [magic]', more))).map((p) => p.code)
    expect(codes()).toContain('nobody-minds')
    expect(codes('\n---\n{ id: state.cross, summary: Cross., owner: world, kind: flag, when: { happened: check, with: { check: ask, noticed: true } } }')).not.toContain('nobody-minds')
  })
})
describe('another roll', () => {
  it('is offered after a failure, with everything as it was, and what is added counts too', () => {
    const { story, talk } = begin('', { rolls: [5, 7], points: 2 })
    const failed = failedOf(story.choose(talk, 'ask'))
    expect(failed).toMatchObject({ roll: { natural: 5, bonus: 1, total: 6, dc: 12, success: false }, again: { name: 'Luck', left: 2, most: 3 } })
    expect(failed.talk.draft.story.log).toEqual(talk.draft.story.log)
    expect(story.choose(failed.talk, 'ask')).toMatchObject({ status: 'rejected' })
    const step = story.again(failed.talk, { with: ['spell'] })
    // One entry, so a failure that did not stand never counts as one.
    expect(rollOf(step)).toMatchObject([{ attempt: 1, natural: 7, success: true, rolls: [5, 7] }])
    expect(talkOf(step).draft.world).toMatchObject({ points: 1, spells: 0 })
  })
  it('stands if the player says so, and costs nothing then', () => {
    const { story, talk } = begin('', { rolls: [5], points: 2 })
    const step = story.stand(failedOf(story.choose(talk, 'ask', { with: ['spell'] })).talk)
    expect(talkOf(step).at.node).toMatch(/^no/)
    expect(rollOf(step)).toMatchObject([{ natural: 5, success: false }])
    expect(rollOf(step)[0]).not.toHaveProperty('rolls')
    expect(talkOf(step).draft.world).toMatchObject({ points: 2, spells: 0, rolls: [] })
  })
  it('is there as long as there are points', () => {
    const { story, talk } = begin('', { rolls: [2, 3, 4], points: 2 })
    const second = failedOf(story.again(failedOf(story.choose(talk, 'ask')).talk))
    expect(second.again.left).toBe(1)
    const last = story.again(second.talk)
    expect(rollOf(last)).toMatchObject([{ natural: 4, rolls: [2, 3, 4] }])
    expect(talkOf(last).draft.world.points).toBe(0)
  })
  it('not without points, not where the check forbids it, and not where even a 20 is too little', () => {
    const at = (check: string, points: number, dc = 12) => { const { story, talk } = begin(check, { rolls: [2], points }, dc); return story.choose(talk, 'ask').status }
    expect([at('', 0), at('again: false', 1), at('', 1, 26), at('', 1, 25), at('', 1)]).toEqual(['talking', 'talking', 'talking', 'failed', 'failed'])
  })
  it('with fixed dice each roll has its own result, and the first is the one it has always been', () => {
    const { story, talk } = begin('', { points: 3 })
    const id = talk.view.options[0]!.id
    const fell = (again: string) => (hash('d20', hash(`3 ${id} 1${again}`)) % 20) + 1
    let step = story.choose(talk, 'ask')
    const naturals: number[] = []
    for (let i = 0; i < 2 && step.status === 'failed'; i++) { naturals.push(step.roll.natural); step = story.again(step.talk) }
    expect(naturals).toEqual([fell(''), fell(' 1')].slice(0, naturals.length))
    expect(naturals.length).toBeGreaterThan(0)
  })
})
describe('the proof', () => {
  const QUEST = `
---
{ id: state.won, summary: Won., owner: world, start: false }
---
id: quest.q
summary: Q.
name: Q
needs: [{ character: character.ann, because: Ann is gone. }]
start: { state: state.won, is: false }
stages: [{ id: s, objectives: [{ id: win, text: Win., done: { state: state.won, is: true } }] }]
outcomes: [{ id: ok }]
`
  it('what can only be won with help can be won', () => {
    const verdict = (dc: number, help = '') => {
      const yaml = `${D(help, '', dc, 'once: no, ').replace('text: Yes.,', 'text: Yes., effects: [{ set: state.won, to: true }],')}${QUEST}`.replace(/id: (a|ask|bye|yes|no|s|win)(?=[,\n])/g, (_, id: string) => `id: ${id}~${id.padEnd(6, 'x')}`)
      return checkStory(contentOf(yaml), { host, casts: { one: world({ here: ['character.ann'] }) as W } }).problems.filter((p) => p.severity === 'error').map((p) => p.code)
    }
    // A 20 with +5 is 25. Without help it stays 20.
    expect([verdict(25), verdict(20, 'help: none')]).toEqual([[], []])
    expect(verdict(26)).toContain('stuck')
    expect(verdict(21, 'help: none')).toContain('stuck')
  })
  it('follows both ways what is noticed, where a quest depends on it', () => {
    const verdict = (check: string) => {
      const reaction = `
---
{ id: reaction.caught, summary: Ann has seen it., when: { happened: check, with: { noticed: true } }, effects: [{ set: state.won, to: true }] }`
      const yaml = `${D(check, '', 12, 'once: no, ')}${reaction}${QUEST}`.replace(/id: (a|ask|bye|yes|no|s|win)(?=[,\n])/g, (_, id: string) => `id: ${id}~${id.padEnd(6, 'x')}`)
      return checkStory(contentOf(yaml), { host, casts: { one: world({ here: ['character.ann'] }) as W } }).problems.filter((p) => p.severity === 'error').map((p) => p.code)
    }
    expect(verdict('notices: [magic]')).toEqual([])
    expect(verdict('again: true')).toContain('stuck')
  })
})

describe('a roll that several skills can make', () => {
  it('takes the one whoever rolls is best at, and says which', () => {
    const story = createStory({ content: contentOf(D('').replace('skill: charm', 'skill: [charm, spot]')), host: plain })
    const with_ = (skills: Record<string, number | null>) => {
      const step = story.talk(story.start({ ...world({ here: ['character.ann'] }), skills: { hero: skills }, rolls: [10] }, { seed: 3 }).game, { with: 'character.ann' })
      if (step.status !== 'talking') throw new Error(step.status)
      return step.talk
    }
    const view = (skills: Record<string, number | null>) => { const { check } = with_(skills).view.options[0]!; return [check?.skill, check?.bonus] }
    expect([view({ charm: 1, spot: 4 }), view({ charm: 4, spot: 1 }), view({ charm: 2, spot: 2 }), view({ charm: null, spot: 0 })]).toEqual([['spot', 4], ['charm', 4], ['charm', 2], ['spot', 0]])
    const step = story.choose(with_({ charm: 1, spot: 4 }), 'ask')
    if (step.status !== 'talking') throw new Error(step.status)
    expect(step.talk.draft.story.log.filter((e) => e.type === 'check')).toMatchObject([{ skill: 'spot', bonus: 4, success: true }])
  })
})
