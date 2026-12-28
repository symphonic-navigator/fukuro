// What somebody may do outside of their turn. The reactions here are made up, except for the two the engine brings.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { answer, checkContent, CORE, defineReaction, execute, formatIssue, keepSettings, loadGame, openQuestion, reactionSetting, reactionsOf, saveGame, setReaction, type GameState, type Result } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const more = [
  { id: 'feature.duck', name: 'Duck', kind: 'feat', reactions: ['reaction.duck'], resources: { ducks: { max: 2, per: 'rest' } } },
  { id: 'reaction.duck', name: 'Duck', cue: 'A blow hits you', verb: 'Duck', on: 'attack.hit', as: 'target', uses: 'ducks', handler: 'no-blow', params: { chance: 60 } },
  { id: 'feature.venom', name: 'Venom', kind: 'feat', state: { drops: 0, tries: 0 }, on: { 'attack.hit': [{ handler: 'count', params: { key: 'tries' } }, { handler: 'count', params: { key: 'drops' }, band: 'late' }] } },
  { id: 'feature.shove', name: 'Shove', kind: 'feat', reactions: ['reaction.shove'] },
  { id: 'reaction.shove', name: 'Shove', cue: 'A blow hits a friend', on: 'attack.hit', as: 'ally of target', handler: 'no-blow', params: { chance: 100 },
    limit: { name: 'Against', start: 5, steps: [{ from: 0, name: 'every blow' }, { from: 5, name: '5 and more' }, { from: 20, name: '20 and more' }] } },
]
/** With a chance of 100 it always works, otherwise if a d2 shows 2. */
const noBlow = defineReaction({
  name: 'no-blow', on: 'attack.hit', doc: 'x', params: z.strictObject({ chance: z.number() }),
  offer: (ctx, event) => (event.negated ? null : { good: 'The blow misses', chance: ctx.params.chance, weight: event.total }),
  run(ctx, event) { event.negated = ctx.params.chance === 100 || ctx.die(2) === 2 },
})
const content = contentOf(pack('fixture', [...definitions, ...more], [...handlers, noBlow]))
const at = (x: number, y: number) => ({ x, y, layer: 0 })
/** Two friends beside each other, and a brute before the first. */
function scene() {
  const t = new Table(content)
  const mira = t.hero(soldier('Mira', { feats: ['feature.duck'] }))
  const joss = t.hero(soldier('Joss', { feats: ['feature.shove'] }))
  const brute = t.monster('creature.brute')
  t.fight({ [mira]: [5, 5], [joss]: [5, 6], [brute]: [6, 5] })
  // Everybody has had a turn, so nobody is flat-footed.
  for (const id of [mira, joss, brute]) t.turnOf(id)
  const hit = (...die: number[]) => { t.turnOf(brute).dice(...(die.length ? die : [15, 3])); return execute(t.state, { type: 'attack', actor: brute, target: mira }, content) }
  const set = (who: string | null, id: string, part: Parameters<typeof setReaction>[4]) => t.edit((w) => setReaction(w.state, content, who, id, part))
  return { t, mira, joss, brute, hit, set }
}
const asked = (r: Result) => { if (r.status !== 'question') throw new Error(`${r.status}: ${JSON.stringify(r).slice(0, 300)}`); return r }
const finished = (r: Result) => { if (r.status !== 'done') throw new Error(`${r.status}: ${JSON.stringify(r).slice(0, 300)}`); return r }
const outcome = (r: Result) => finished(r).events.flatMap((e) => (e.type === 'attack' ? [e.outcome] : []))

describe('a reaction', () => {
  it('is one question for the whole party, with what each can do, and what happens', () => {
    const { hit, mira, joss, brute } = scene()
    const { question } = asked(hit())
    expect(question.kind).toBe('reaction')
    expect(question.options).toEqual([
      { id: `${mira}/reaction.duck`, label: 'Mira: Duck' }, { id: `${joss}/reaction.shove`, label: 'Joss: Shove' }, { id: 'no', label: 'Let it happen' },
    ])
    expect(question.offers).toMatchObject([
      { who: mira, name: 'Duck', good: 'The blow misses', chance: 60, cost: 'immediate', left: 2 }, { who: joss, name: 'Shove', chance: 100, cost: 'immediate', left: null },
    ])
    // 15 + 1 base attack + 2 strength against 10 + 1 dexterity. 1d8 + 2 hurts 6 on average.
    expect(question.prompt).toBe('Brute hits Mira with Sword')
    expect(question.about).toMatchObject({ moment: 'attack.hit', cause: brute, sub: '18 against armor class 11', victims: [{ who: mira, harm: 6, saves: null }] })
  })
  it('costs the next swift action and its uses, and does what it says', () => {
    const { t, hit, joss, mira } = scene()
    const done = finished(answer(asked(hit()).state, `${joss}/reaction.shove`, content))
    expect(outcome(done)).toEqual(['negated'])
    expect(done.events.filter((e) => e.type === 'reacted')).toMatchObject([{ who: joss, reaction: 'reaction.shove', cost: 'immediate' }])
    expect(done.state.encounter!.turns[joss]!.swift).toBe(-1)
    t.state = done.state
    // Used up until the next turn of theirs: only the other one is left.
    expect(asked(hit()).question.offers!.map((o) => o.who)).toEqual([mira])
  })
  it('that fails leaves the others, and whoever has tried is not asked again', () => {
    const { hit, mira, joss } = scene()
    const first = asked(hit(15, 1, 3))
    const second = asked(answer(first.state, `${mira}/reaction.duck`, content))
    expect(second.question.offers!.map((o) => o.who)).toEqual([joss])
    const done = finished(answer(second.state, 'no', content))
    expect(outcome(done)).toEqual(['hit'])
    expect(done.state.creatures[mira]!.resources['ducks']).toBe(1)
  })
  it('let pass ends it for all, and costs nothing', () => {
    const { hit, joss, mira } = scene()
    const done = finished(answer(asked(hit()).state, 'no', content))
    expect(outcome(done)).toEqual(['hit'])
    expect([done.state.encounter!.turns[joss]!.swift, done.state.creatures[mira]!.resources['ducks']]).toEqual([1, undefined])
  })
  it('comes before what follows from a blow, and a blow that came to nothing has no consequences', () => {
    const { t, hit, joss, brute } = scene()
    t.edit((w) => w.applyFeature(brute, 'feature.venom', { source: brute }))
    const venom = (r: Result) => Object.values(finished(r).state.instances).find((it) => it.feature === 'feature.venom')!.state
    const { state } = asked(hit())
    expect(venom(answer(state, 'no', content))).toEqual({ tries: 1, drops: 1 })
    expect(venom(answer(state, `${joss}/reaction.shove`, content))).toEqual({ tries: 1, drops: 0 })
  })
  it('is not there for those who are flat-footed', () => {
    const { t, mira, brute } = scene()
    t.turnOf(brute)
    t.edit((w) => { w.state.encounter!.acted = [brute] })
    expect(execute(t.dice(15, 3).state, { type: 'attack', actor: brute, target: mira }, content).status).toBe('done')
  })
  it('gives the same fight for the same answers', () => {
    const run = () => { const { hit, mira } = scene(); const second = asked(answer(asked(hit(15, 1, 3)).state, `${mira}/reaction.duck`, content)); return finished(answer(second.state, 'no', content)) }
    expect(JSON.stringify(run())).toBe(JSON.stringify(run()))
  })
})

describe('what it is set to', () => {
  it('never: nobody is asked. always: it happens, the surest first', () => {
    const { t, hit, set, mira, joss } = scene()
    set(null, 'reaction.duck', { mode: 'never' })
    expect(asked(hit()).question.offers!.map((o) => o.who)).toEqual([joss])
    set(null, 'reaction.duck', { mode: 'always' })
    set(joss, 'reaction.shove', { mode: 'always' })
    const done = finished(hit())
    expect(done.events.filter((e) => e.type === 'reacted')).toMatchObject([{ who: joss }])
    expect(done.state.creatures[mira]!.resources['ducks']).toBeUndefined()
    expect(t.state.creatures[joss]!.reactions).toEqual({ 'reaction.shove': { mode: 'always' } })
  })
  it('for one hero counts before what is set for everybody, and the same as everybody is nothing of their own', () => {
    const { t, set, mira } = scene()
    const now = (who: string | null) => reactionSetting(t.state, content, who, 'reaction.duck')
    expect(now(mira)).toEqual({ mode: 'ask', from: null, own: false })
    set(null, 'reaction.duck', { mode: 'never' })
    expect(now(mira)).toEqual({ mode: 'never', from: null, own: false })
    set(mira, 'reaction.duck', { mode: 'always' })
    expect(now(mira)).toEqual({ mode: 'always', from: null, own: true })
    set(mira, 'reaction.duck', { mode: 'never' })
    expect([now(mira).own, t.state.creatures[mira]!.reactions]).toEqual([false, {}])
    set(null, 'reaction.duck', { mode: 'ask' })
    expect(t.state.reactions).toEqual({})
  })
  it('has a limit, below which nothing is asked', () => {
    const { hit, set, mira } = scene()
    set(null, 'reaction.shove', { from: 20 })
    expect(asked(hit()).question.offers!.map((o) => o.who)).toEqual([mira])
  })
  it('can change while a question is open: that one stays, the next one follows it', () => {
    const { hit, mira, joss } = scene()
    const open = asked(hit(15, 1, 3))
    const state: GameState = structuredClone(open.state)
    setReaction(state, content, joss, 'reaction.shove', { mode: 'always' })
    expect(openQuestion(state, content)!.question).toEqual(open.question)
    // Saved in between, too.
    const loaded = loadGame(saveGame(state), content)
    if (!loaded.ok) throw new Error(loaded.problems.join())
    // The first one tries and fails, then the other one steps in without a word.
    const done = finished(answer(loaded.state, `${mira}/reaction.duck`, content))
    expect(outcome(done)).toEqual(['negated'])
    expect(done.state.creatures[joss]!.reactions).toEqual({ 'reaction.shove': { mode: 'always' } })
    expect(done.state.pending).toBeNull()
  })
  it('who is handed over to somebody else answers the open question no more', () => {
    const { hit, joss, mira } = scene()
    const state: GameState = structuredClone(asked(hit(15, 1, 3)).state)
    keepSettings(state)
    state.creatures[joss]!.controller = 'ai'
    expect(openQuestion(state, content)!.question.offers).toHaveLength(2)
    const next = asked(answer(state, `${mira}/reaction.duck`, content))
    expect(next.question.decider).toBe(joss)
    expect(next.state.creatures[joss]!.controller).toBe('ai')
  })
  it('old saves keep their words', () => {
    const { t, mira, brute } = scene()
    const old = JSON.parse(saveGame(t.state))
    old.version = old.state.formatVersion = 4
    delete old.state.reactions
    for (const it of Object.values<any>(old.state.creatures)) delete it.reactions
    old.state.creatures[mira].policies = { opportunity: 'yes', reroll: 'no' }
    old.state.creatures[brute].policies = { ready: 'no' }
    const loaded = loadGame(JSON.stringify(old), content)
    if (!loaded.ok) throw new Error(loaded.problems.join())
    const of = (id: string) => { const { policies, reactions } = loaded.state.creatures[id]!; return { policies, reactions } }
    expect(of(mira)).toEqual({ policies: { reroll: 'no' }, reactions: { 'reaction.opportunity': { mode: 'always' } } })
    expect(of(brute)).toEqual({ policies: {}, reactions: { 'reaction.readied-attack': { mode: 'never' } } })
  })
})

describe('attacks of opportunity and readied attacks', () => {
  it('are asked for side by side, and once for a whole walk', () => {
    const { t, mira, joss, brute } = scene()
    t.turnOf(brute).dice(1, 1, 1)
    const first = asked(execute(t.state, { type: 'move', actor: brute, path: [at(6, 6), at(6, 7), at(7, 8)] }, content))
    expect(first.question.offers).toMatchObject([
      // 1 base attack + 3 strength against 11: from 7 on, 14 of 20 sides. 1d8 + 3 is 7 on average.
      { who: mira, name: 'Strike with Sword', good: '7 damage on average', chance: 70, cost: 'opportunity', roll: { goal: 11, bonus: 4 } }, { who: joss },
    ])
    expect(first.question.prompt).toBe('Brute runs past')
    const second = asked(answer(first.state, `${mira}/reaction.opportunity`, content))
    expect(second.question.offers!.map((o) => o.who)).toEqual([joss])
    const done = finished(answer(second.state, 'no', content))
    expect(done.events.filter((e) => e.type === 'attack')).toMatchObject([{ attacker: mira, opportunity: true }])
    expect([done.state.encounter!.opportunities[mira], done.state.encounter!.opportunities[joss]]).toEqual([1, undefined])
  })
  it('have a limit by the chance to hit', () => {
    const { t, set, brute } = scene()
    set(null, 'reaction.opportunity', { from: 75 })
    t.turnOf(brute)
    expect(execute(t.state, { type: 'move', actor: brute, path: [at(6, 6), at(6, 7)] }, content).status).toBe('done')
  })
  it('a readied attack happens by itself, and its bearer acts before the other from then on', () => {
    const { t, mira, brute, joss } = scene()
    t.turnOf(mira).do({ type: 'ready', actor: mira, trigger: 'enemy-attacks' })
    expect(t.state.encounter!.ready[mira]).toEqual({ trigger: 'enemy-attacks', command: { reaction: 'reaction.readied-attack' } })
    t.edit((w) => { w.state.encounter!.order.reverse() })
    t.turnOf(brute).dice(10, 1, 2).do({ type: 'attack', actor: brute, target: joss })
    expect(t.happened('attack').map((e) => e.attacker)).toEqual([mira, brute])
    expect(t.state.encounter!.ready[mira]).toBeUndefined()
    const order = t.state.encounter!.order.map((o) => o.creature)
    expect(order.indexOf(mira)).toBe(order.indexOf(brute) - 1)
  })
  it('a game can go without them', () => {
    const none = contentOf({ ...pack('fixture', [...definitions, ...more], [...handlers, noBlow]) }, { name: 'gone', definitions: [{ data: { without: ['reaction.opportunity'] }, layer: 'game' }] })
    const t = new Table(none)
    const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
    t.fight({ [mira]: [5, 5], [brute]: [6, 5] }).turnOf(brute)
    t.do({ type: 'move', actor: brute, path: [at(7, 6), at(8, 7)] }, 'yes')
    expect(t.happened('attack')).toEqual([])
    expect(t.look((w) => reactionsOf(w, mira).map((r) => r.id))).toEqual(['reaction.readied-attack'])
  })
})

it('mistakes are said in sentences', () => {
  const problems = (it: object) => checkContent([CORE, pack('fixture', [...definitions, ...more, { id: 'reaction.x', name: 'X', cue: 'x', on: 'attack.hit', handler: 'no-blow', params: { chance: 1 }, ...it }], [...handlers, noBlow])]).issues.map(formatIssue).join('\n')
  expect(problems({})).toBe('')
  expect(problems({ on: 'attack.hits' })).toContain('did you mean "attack.hit"')
  expect(problems({ on: 'actions.listing' })).toContain('nothing happens at actions.listing')
  expect(problems({ as: 'ally of victim' })).toContain('ally of target')
  expect(problems({ handler: 'count' })).toContain('"count"')
  expect(problems({ uses: 'duks' })).toContain('did you mean "ducks"')
  expect(problems({ limit: { name: 'With', start: 3, steps: [{ from: 0, name: 'a' }, { from: 1, name: 'b' }] } })).toContain('one of the steps')
})
