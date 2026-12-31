// Values from one character to another, and the steps on them.
import { describe, expect, it } from 'vitest'
import { checkStory, createStory, loadGame, readContent, saveGame, type Effect, type Problem } from '../src/index.ts'
import { parseDefinitions } from '../src/node.ts'
import { newWorld, referenceHost, type RefWorld } from '../src/testing.ts'
import { Bench, contentOf, host, WORDS } from './helper.ts'

const LIKING = `
id: state.liking
summary: How much somebody likes somebody.
name: Liking
owner: pair
kind: number
range: [-100, 100]
starts: [{ of: character.ann, toward: main, is: 14 }, { of: character.ann, toward: character.bob, is: -64 }]
steps:
  - { id: loathes, name: Can't stand, from: -50, until: -40 }
  - { id: friend, name: Friend, from: 25, until: 18 }
  - { id: close, name: Close friend, from: 60, until: 50 }
between: Getting along
`
const YAML = `${LIKING}---
{ id: state.met, summary: Whether they have met., owner: pair }
---
{ id: state.secrets, summary: What somebody knows about somebody., owner: pair, kind: set, values: [name, past] }
---
{ id: state.fame, summary: Fame of the party., name: Fame, owner: party, kind: number, range: [0, 10], steps: [{ id: known, name: Known, from: 5, until: 3 }] }
---
{ id: character.ann, summary: Ann., name: Ann }
---
{ id: character.bob, summary: Bob., name: Bob }
`
const bench = () => new Bench(YAML)
const ANN = { of: 'character.ann', toward: 'main' }
const likes = (by: number): Effect => ({ change: 'state.liking', ...ANN, by })
const events = (b: Bench) => b.draft.events.filter((e) => e.type === 'step').map(({ state, of, toward, step, is }) => ({ state, of, toward, step, is }))

describe('a value between two', () => {
  it('is kept in each direction on its own', () => {
    const b = bench().does({ set: 'state.met', of: 'character.ann', toward: 'character.bob', to: true })
    expect(b.test({ state: 'state.met', of: 'character.ann', toward: 'character.bob' })).toBe(true)
    expect(b.test({ state: 'state.met', of: 'character.bob', toward: 'character.ann' })).toBe(false)
    expect(b.draft.story.values).toEqual({ 'character.ann>character.bob': { 'state.met': true } })
  })
  it('begins where "starts" says, otherwise at the start of all', () => {
    const b = bench()
    expect(b.test({ state: 'state.liking', ...ANN, is: 14 })).toBe(true)
    expect(b.test({ state: 'state.liking', of: 'character.ann', toward: 'character.bob', is: -64 })).toBe(true)
    expect(b.test({ state: 'state.liking', of: 'character.bob', toward: 'main', is: 0 })).toBe(true)
  })
  it('counts on from there, and leaves no trace once it is back', () => {
    const b = bench().does(likes(6))
    expect(b.draft.story.values).toEqual({ 'character.ann>hero': { 'state.liking': 20 } })
    expect(b.does(likes(-6)).draft.story.values).toEqual({})
    expect(b.does({ set: 'state.liking', ...ANN, to: 0 }).test({ state: 'state.liking', ...ANN, is: 0 })).toBe(true)
  })
  it('can be a set, too', () => {
    const b = bench().does({ add: 'state.secrets', of: 'speaker', toward: 'character.bob', value: 'past' })
    expect(b.test({ state: 'state.secrets', of: 'speaker', toward: 'character.bob', includes: 'past' })).toBe(true)
  })
  it('of everyone means everyone, and nobody feels anything about themselves', () => {
    const b = bench().does({ change: 'state.liking', of: 'everyone', toward: 'main', by: 30 })
    expect(Object.keys(b.draft.story.values)).toEqual(['friend>hero'])
    expect(b.test({ state: 'state.liking', of: 'everyone', toward: 'main', 'at-least': 30 })).toBe(true)
  })
})

describe('steps', () => {
  it('are reached at "from" and kept until "until"', () => {
    const b = bench()
    const friend = () => b.test({ state: 'state.liking', ...ANN, step: 'friend' })
    const seen = [friend()]
    for (const by of [10, 1, -5, -2, -1, 5]) { b.does(likes(by)); seen.push(friend()) }
    expect(seen).toEqual([false, false, true, true, true, false, false])
  })
  it('lie on top of each other: a close friend is a friend', () => {
    const b = bench().does(likes(50))
    expect(['friend', 'close', 'loathes'].map((step) => b.test({ state: 'state.liking', ...ANN, step }))).toEqual([true, true, false])
  })
  it('tell the log what was reached and what was left', () => {
    const b = bench().does(likes(1), likes(50), likes(-20), likes(-20), likes(-80))
    const it = { state: 'state.liking', of: 'character.ann', toward: 'hero' }
    expect(events(b)).toEqual([{ ...it, step: 'friend', is: 'reached' }, { ...it, step: 'close', is: 'reached' }, { ...it, step: 'close', is: 'left' }, { ...it, step: 'friend', is: 'left' }, { ...it, step: 'loathes', is: 'reached' }])
    expect(b.test({ happened: 'step', with: { state: 'state.liking', ...ANN, step: 'friend', is: 'reached' } })).toBe(true)
  })
  it('work for values with one owner as well', () => {
    const b = bench().does({ change: 'state.fame', by: 5 }, { change: 'state.fame', by: -1 })
    expect(b.test({ state: 'state.fame', step: 'known' })).toBe(true)
    expect(events(b)).toEqual([{ state: 'state.fame', of: 'party', toward: null, step: 'known', is: 'reached' }])
  })
  it('explain themselves with their names', () => {
    const b = bench()
    expect(b.asks({ state: 'state.liking', ...ANN, step: 'friend' }).values).toMatchObject({ value: 14, step: 'friend', on: [] })
  })
  it('are remembered in saves, and saves from before are read', () => {
    const b = bench().does(likes(11), likes(-5))
    const game = b.draft.finish()
    const text = saveGame(game, host)
    expect(loadGame(text, b.content, host).game).toEqual(game)
    const { steps: _, ...old } = game.story
    const loaded = loadGame(JSON.stringify({ ...JSON.parse(text), story: old }), b.content, host).game
    expect(loaded.story.steps).toEqual({})
  })
  it('and pairs follow somebody who gets another ID', () => {
    const game = bench().does(likes(11), likes(-5)).draft.finish()
    const content = contentOf(YAML.replaceAll('character.ann', 'character.anna').replace('id: character.anna,', 'id: character.anna, was: [character.ann],'))
    const { story } = loadGame(saveGame(game, host), content, host).game
    expect([story.values, story.steps]).toEqual([{ 'character.anna>hero': { 'state.liking': 20 } }, { 'character.anna>hero': { 'state.liking': ['friend'] } }])
  })
})

// ---- the proof ----

const check = (yaml: string) => {
  const { content, problems } = readContent({ definitions: parseDefinitions(yaml, 'x.yaml'), vocabulary: referenceHost(WORDS).vocabulary })
  const report = checkStory<RefWorld>(content, { host, casts: { one: newWorld({ main: 'hero', here: ['character.ann'] }) }, budget: { situations: 3000, steps: 200_000 } })
  return { ...report, problems: [...problems, ...report.problems] }
}
const errors = (problems: Problem[]) => problems.filter((p) => p.severity === 'error').map((p) => p.code)
const letters = 'abcdefghijklmnopqrstuvwxyz'
/** Deeds that can be done once each. */
const deeds = (count: number, by = 5) => Array.from({ length: count }, (_, i) => `      - { id: deed-${letters[i]}~deed0${letters[i]}, text: Deed., summary: A deed., once: ever, effects: [{ change: state.liking, of: character.ann, toward: main, by: ${by} }], to: hello }`).join('\n')
const story = (quest: string, options = deeds(3), more = '') => `${LIKING.replace(', { of: character.ann, toward: character.bob, is: -64 }', '')}---
{ id: character.ann, summary: Ann., name: Ann, killable: false, dialogue: dialogue.ann }
---
id: dialogue.ann
summary: Ann talks.
voice: character.ann
start: [{ to: hello }]
nodes:
  - id: hello~aaaaaa
    text: Yes?
    options:
${options}
      - { id: bye~zzzzzz, text: Bye., leave: true }
---
{ id: place.lake, summary: A lake., name: Lake }
---
id: quest.q
summary: Q.
name: Q
needs: [{ character: character.ann, because: Ann is angry. }]
${quest}
outcomes: [{ id: ok }]
${more}`
const FRIEND = '{ state: state.liking, of: character.ann, toward: main, step: friend }'
const WALK = 'stages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: Walk, done: { happened: entered, with: { place: place.lake } } }] }]'

describe('the proof', () => {
  it('takes steps as given, however many deeds there are', () => {
    const run = (count: number) => check(story(`start: ${FRIEND}\n${WALK}`, deeds(count))).quests[0]!
    const [few, many] = [run(3), run(20)]
    expect([few.verdict, many.verdict]).toEqual(['proven', 'proven'])
    expect(many.situations).toBe(few.situations)
  })
  it('lets a quest wait for a step before it begins', () => {
    expect(errors(check(story(`start: ${FRIEND}\n${WALK}`)).problems)).toEqual([])
  })
  it('finds a quest that has begun and needs a step nobody can count on', () => {
    const yaml = story(`start: { happened: entered, with: { place: place.lake } }\nstages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: Be friends, done: ${FRIEND} }] }]`)
    const found = check(yaml).problems.find((p) => p.severity === 'error')!
    expect([found.code, found.id]).toEqual(['waits-for-step', 'quest.q'])
    expect(found.message).toContain('Liking')
    const closed = yaml.replace('outcomes:', 'lock-outs: [{ id: l~lockou, when: { since: { happened: quest, with: { quest: quest.q, is: active } }, at-least: { days: 1 } }, because: Too late., warned: true }]\noutcomes:')
    expect(errors(check(closed).problems)).toEqual([])
  })
  it('follows a step that is lost in the middle of a quest', () => {
    const yaml = story(`start: ${FRIEND}\nstages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: Ask, done: { option: ask~askask, was: chosen } }] }]`, `${deeds(3)}\n      - { id: ask~askask, text: Ask., when: ${FRIEND}, to: hello }`)
    expect(errors(check(yaml).problems)).toEqual(['waits-for-step'])
  })
  it('plays what hangs on a step, such as somebody who leaves', () => {
    const leaves = `---\n{ id: reaction.leaves, summary: Ann leaves., when: { happened: step, with: { state: state.liking, of: character.ann, toward: main, step: loathes, is: reached } }, effects: [{ fate: character.ann, becomes: departed }] }\n`
    const ask = 'stages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: Ask, done: { option: ask~askask, was: chosen } }] }]'
    const options = `${deeds(1)}\n${deeds(15, -5).replaceAll('deed-', 'evil-').replaceAll('~deed0', '~evil0')}\n      - { id: ask~askask, text: Ask., to: hello }`
    const yaml = story(`start: { happened: entered, with: { place: place.lake } }\n${ask}`, options, leaves)
    expect(errors(check(yaml).problems)).toEqual([])
    expect(errors(check(yaml.replace('needs: [{ character: character.ann, because: Ann is angry. }]\n', '')).problems)).toContain('stuck')
  })
  it('still counts every deed where a bare number is asked for', () => {
    const run = (count: number) => check(story(`start: ${FRIEND.replace('step: friend', 'at-least: 20')}\n${WALK}`, deeds(count))).quests[0]!.situations
    expect(run(4)).toBeGreaterThan(run(2))
  })
  it('says when all deeds together cannot reach a step', () => {
    const yaml = (count: number, once = 'ever') => story(`start: ${FRIEND.replace('friend', 'close')}\n${WALK}`, deeds(count).replaceAll('once: ever', `once: ${once}`))
    const said = (it: string) => check(it).problems.filter((p) => p.code === 'step-out-of-reach').map((p) => p.message.includes('59'))
    expect([said(yaml(9)), said(yaml(10)), said(yaml(1, 'no'))]).toEqual([[true], [], []])
  })
})

describe('playthroughs', () => {
  it('count deed by deed, or take a value as given', () => {
    const yaml = story(`start: ${FRIEND}\n${WALK}`, deeds(3), `---
id: playthrough.deeds
summary: Three deeds make a friend.
do: [{ talk: character.ann, choose: [deed-a, deed-b] }, { expect: [{ quest: quest.q, is: unknown }] }, { talk: character.ann, choose: [deed-c] }]
expect: [{ quest: quest.q, is: active }]
---
id: playthrough.given
summary: Without the deeds.
do: [{ given: state.liking, of: character.ann, toward: main, is: 25 }]
expect: [{ quest: quest.q, is: active }]
`)
    expect(check(yaml).playthroughs.map((p) => p.because)).toEqual([null, null])
  })
})

describe('a playthrough can do what the game does', () => {
  const yaml = (effect: string) => `{ id: character.ann, summary: Ann., name: Ann }\n---\nid: playthrough.along\nsummary: She is there without a word.\ndo: [{ do: ${effect}, with: { character: character.ann } }]\nexpect: [{ in-party: character.ann }]\n`
  it('so that the world is as it is needed', () => {
    expect(check(yaml('join')).playthroughs.map((p) => p.because)).toEqual([null])
  })
  it('and a wrong word is found', () => {
    expect(check(yaml('jion')).problems.filter((p) => p.severity === 'error').map((p) => p.code)).toEqual(['unknown-effect'])
  })
})

describe('faults', () => {
  const only = (state: string) => check(`${state}\n---\n{ id: character.ann, summary: Ann., name: Ann }\n`).problems.filter((p) => p.severity === 'error').map((p) => p.code)
  const pair = (more: string) => `{ id: state.x, summary: X., owner: pair, kind: number, range: [0, 9]${more} }`
  const asked = (condition: string) => only(`${pair(', steps: [{ id: a, name: A, from: 5, until: 4 }]')}\n---\n{ id: state.w, summary: W., owner: world }\n---\n{ id: reaction.r, summary: R., when: ${condition}, effects: [{ change: state.x, of: main, toward: character.ann, by: 1 }] }`)
  it.each([
    ['same-step', pair(', steps: [{ id: a, name: A, from: 5, until: 4 }, { id: a, name: B, from: 7, until: 6 }]')],
    ['step-without-edge', pair(', steps: [{ id: a, name: A, from: 5, until: 5 }]')],
    ['step-out-of-reach', pair(', steps: [{ id: a, name: A, from: 50, until: 4 }]')],
    ['steps-need-a-number', '{ id: state.x, summary: X., owner: world, steps: [{ id: a, name: A, from: 5, until: 4 }] }'],
    ['starts-need-a-pair', '{ id: state.x, summary: X., owner: world, starts: [{ of: main, toward: character.ann, is: true }] }'],
    ['no-such-value', pair(', starts: [{ of: main, toward: character.ann, is: many }]')],
    ['unknown-character', pair(', starts: [{ of: main, toward: character.anne, is: 1 }]')],
    ['pair-derived', '{ id: state.x, summary: X., owner: pair, when: { in-party: character.ann } }'],
  ])('%s', (code, yaml) => expect(only(yaml)).toContain(code))
  it('in conditions', () => {
    expect(asked('{ state: state.x, of: main, step: a }')).toContain('missing-toward')
    expect(asked('{ state: state.w, toward: main }')).toContain('needless-of')
    expect(asked('{ state: state.x, of: main, toward: character.ann, step: b }')).toContain('unknown-step')
    expect(asked('{ happened: step, with: { state: state.x, step: b } }')).toContain('unknown-step')
    expect(asked('{ happened: step, with: { step: a } }')).toContain('missing-parameter')
    expect(asked('{ state: state.x, of: main, toward: character.ann, step: a }')).toEqual([])
  })
})

it('a game reads and writes them while it runs', () => {
  const content = contentOf(YAML)
  const engine = createStory({ content, host })
  const { game } = engine.start(newWorld({ main: 'hero' }), { seed: 1 })
  const after = engine.report(game, { world: game.world, events: [], effects: [likes(11)] })
  expect(after.events.map((e) => e.type)).toEqual(['step'])
})
