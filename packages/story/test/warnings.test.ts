// Before a step: a question that can call it off, and which quests the step would break.
import { describe, expect, it } from 'vitest'
import { checkStory, createStory, readContent } from '../src/index.ts'
import { parseDefinitions } from '../src/node.ts'
import { contentOf, host, world } from './helper.ts'

const asking = { ...host, vocabulary: { ...host.vocabulary, interactions: [...host.vocabulary.interactions, 'travel'], asks: ['travel'] } }
const FRIENDS = `
id: quest.friends
summary: Find a friend before you go.
name: Find a Friend
start: { happened: entered, with: { place: place.gate } }
stages: [{ id: look~bbbbb1, objectives: [{ id: friend~bbbbb2, text: Find somebody, done: { in-party: character.ann } }] }]
outcomes: [{ id: together~bbbbb3 }]
lock-outs: [{ id: alone~bbbbb4, when: { all: [{ happened: entered, with: { place: place.forest } }, { none: [{ in-party: character.ann }] }] }, because: You went alone.WARNING }]
---
{ id: character.ann, summary: Ann., name: Ann }
---
{ id: place.gate, summary: A gate., name: Gate }
---
{ id: place.forest, summary: A forest., name: Forest }
`
function begin(warning = '', more = '') {
  const story = createStory({ content: contentOf(FRIENDS.replace('WARNING', warning) + more), host: asking })
  const { game } = story.start(world(), { seed: 1 })
  return { story, game: story.report(game, { world: game.world, events: [{ type: 'entered', place: 'place.gate' }] }).game }
}
const into = (game: { world: ReturnType<typeof world> }) => ({ world: game.world, events: [{ type: 'entered', place: 'place.forest' }] })

describe('foresee', () => {
  it('names the quests that would fail, and changes nothing', () => {
    const { story, game } = begin()
    const before = JSON.stringify(game)
    expect(story.foresee(game, into(game))).toEqual([{ quest: 'quest.friends', name: 'Find a Friend', warning: null, because: 'You went alone.' }])
    expect(JSON.stringify(game)).toBe(before)
    expect(story.foresee(game, { world: game.world, events: [] })).toEqual([])
  })
  it('has the words of the author, or keeps quiet for a surprise', () => {
    const own = begin(', warning: Nobody comes along.')
    expect(own.story.foresee(own.game, into(own.game))).toMatchObject([{ warning: 'Nobody comes along.' }])
    const quiet = begin(', warning: false')
    expect(quiet.story.foresee(quiet.game, into(quiet.game))).toEqual([])
  })
  it('gives nothing away about a quest the player does not know', () => {
    const { story } = begin()
    const { game } = story.start(world(), { seed: 1 })
    expect(story.foresee(game, into(game))).toEqual([])
  })
})
describe('a preflight that asks', () => {
  const rule = (on: string, ask = '{ text: Alone?, no: Not yet }') => `---\nid: contribution.sure\nsummary: Asks first.\npreflight: { on: ${on}, with: forest, ask: ${ask} }\n`
  it('is a verdict with the question, also for where a way leads', () => {
    const { story, game } = begin('', rule('travel'))
    expect(story.preflight(game, { on: 'travel', with: 'north-gate', to: 'forest' })).toEqual({ verdict: 'ask', ask: { text: 'Alone?', yes: 'Go on', no: 'Not yet' }, by: 'contribution.sure' })
    expect(story.preflight(game, { on: 'travel', with: 'north-gate', to: 'sea' })).toEqual({ verdict: 'allow' })
  })
  it('is a mistake where nothing can wait for an answer', () => {
    const codes = (on: string) => checkStory(readContent({ definitions: parseDefinitions(FRIENDS.replace('WARNING', '') + rule(on), 'test.yaml'), vocabulary: asking.vocabulary }).content, { host: asking, casts: { one: world() } }).problems.map((p) => p.code)
    expect(codes('talk')).toContain('cannot-ask')
    expect(codes('travel')).not.toContain('cannot-ask')
  })
})
