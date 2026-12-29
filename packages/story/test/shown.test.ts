// What players get to see of the numbers of a story. The game says it for each state, and nothing else gets out.
import { describe, expect, it } from 'vitest'
import { checkContent, createStory, readContent, type Problem, type Story, type Talk } from '../src/index.ts'
import { parseDefinitions } from '../src/node.ts'
import { newWorld, referenceHost, type RefWorld } from '../src/testing.ts'
import { host, WORDS } from './helper.ts'

const yaml = (show = 'show: [{ at: after-answer }, { at: beside-answers, when: learned }, { at: talk, as: step }]', more = '') => `
{ id: settings, deeds: { mercy: Mercy, theft: Theft } }
---
id: state.liking
summary: Liking.
name: Liking
owner: pair
kind: number
range: [-100, 100]
steps: [{ id: cool, name: Cool, from: -10, until: -5 }, { id: friend, name: Friend, from: 10, until: 5 }]
between: Getting along
${show}
${more}
---
{ id: state.fame, summary: Fame., name: Fame, owner: party, kind: number, range: [0, 9], show: [{ at: sheet }] }
---
{ id: state.fear, summary: Fear., name: Fear, owner: character, kind: number, range: [0, 9], better: lower, show: [{ at: sheet, as: step }], steps: [{ id: scared, name: Scared, from: 3, until: 1 }] }
---
{ id: character.ann, summary: Ann., name: Ann, killable: false, dialogue: dialogue.ann, minds: { state.liking: { mercy: 6, theft: -8 } } }
---
{ id: character.bob, summary: Bob., name: Bob, minds: { state.liking: { theft: 4 } } }
---
id: dialogue.ann
summary: Ann talks.
voice: character.ann
start: [{ to: hello }]
nodes:
  - id: hello~aaaaaa
    text: Yes?
    options:
      - { id: steal~aaaaa1, text: Steal., summary: You took the coins., deeds: [theft], effects: [{ change: state.liking, of: character.ann, toward: main, by: -1 }], to: hello }
      - { id: spare~aaaaa2, text: Spare., summary: You let him go., deeds: [mercy], to: hello }
      - { id: rumor~aaaaa4, text: Tell them., summary: You told them of each other., effects: [{ change: state.liking, of: character.ann, toward: character.bob, by: 3 }, { change: state.fame, by: 2 }, { change: state.fear, of: main, by: 4 }], to: hello }
      - { id: bye~aaaaa3, text: Bye., leave: true }
---
{ id: reaction.scared, summary: Somebody trembles., when: { all: [{ state: state.fear, of: main, step: scared }, { state: state.fame, at-least: 1 }] }, effects: [] }
`
const read = (text: string) => readContent({ definitions: parseDefinitions(text, 'x.yaml'), vocabulary: referenceHost(WORDS).vocabulary })
function play(choose: string[], text = yaml()): { story: Story<RefWorld>; talk: Talk<RefWorld> } {
  const { content, problems } = read(text)
  expect(problems).toEqual([])
  const story = createStory({ content, host })
  let step = story.talk(story.start(newWorld({ main: 'hero', party: ['hero'], here: ['character.ann', 'character.bob'] }), { seed: 1 }).game, { with: 'character.ann' })
  for (const id of choose) if (step.status === 'talking') step = story.choose(step.talk, id)
  if (step.status !== 'talking') throw new Error(step.status)
  return { story, talk: step.talk }
}

describe('moves', () => {
  it('say who was moved, by how much and why, and join what one answer does', () => {
    const { story, talk } = play(['steal', 'spare'])
    expect(story.moves(talk.draft)).toMatchObject([
      { state: 'state.liking', of: 'character.ann', toward: 'hero', by: -9, deeds: ['theft'], because: 'You took the coins.', good: false, value: -9 },
      { state: 'state.liking', of: 'character.bob', toward: 'hero', by: 4, deeds: ['theft'] },
      { state: 'state.liking', of: 'character.ann', toward: 'hero', by: 6, deeds: ['mercy'], because: 'You let him go.', good: true, value: -3 },
    ])
  })
  it('keep the same answer apart when it is given twice', () => {
    const { story, talk } = play(['spare', 'spare'])
    expect(story.moves(talk.draft).map((m) => [m.by, m.crossed])).toEqual([[6, false], [6, true]])
  })
  it('are not written down for a state that nobody shows', () => {
    const { story, talk } = play(['steal'], yaml(''))
    expect(story.moves(talk.draft)).toEqual([])
    expect(talk.draft.story.log.some((e) => e.type === 'moved')).toBe(false)
  })
  it('stop at the end of the range, and nothing is told if nothing moved', () => {
    const { story, talk } = play(['spare', 'spare'], yaml().replace('[-100, 100]', '[-100, 6]').replace('from: 10, until: 5', 'from: 6, until: 5'))
    expect(story.moves(talk.draft).map((m) => m.by)).toEqual([6])
  })
})

describe('a save', () => {
  it('still knows what has moved if somebody has another ID by now', () => {
    const { story, talk } = play(['spare'])
    const later = read(yaml().replaceAll('character.ann', 'character.anna').replace('id: character.anna,', 'id: character.anna, was: [character.ann],')).content
    const next = createStory({ content: later, host })
    expect(next.moves(next.load(story.save(talk.draft)).game).map((m) => [m.of, m.because])).toEqual([['character.anna', 'You let him go.']])
  })
})

describe('regards', () => {
  it('show only what is meant for that place, in the way it says', () => {
    const { story, talk } = play(['spare', 'spare'])
    expect(story.regards(talk.draft, 'talk', 'character.ann')).toEqual([{ state: 'state.liking', name: 'Liking', of: 'character.ann', toward: 'hero', as: 'step', value: 12, range: [-100, 100], step: 'Friend', good: true, steps: [{ name: 'Cool', at: -10, good: false, on: false }, { name: 'Friend', at: 10, good: true, on: true }] }])
    expect(story.regards(talk.draft, 'sheet', 'character.ann').map((r) => [r.state, r.step])).toEqual([['state.fear', null]])
  })
  it('tell on the page of the main character what belongs to the whole party, and a high number can be bad', () => {
    const { story, talk } = play(['rumor'])
    expect(story.regards(talk.draft, 'sheet', 'hero').map((r) => [r.name, r.value, r.step, r.good])).toEqual([['Fame', 2, null, null], ['Fear', 4, 'Scared', false]])
  })
  it('can pretend: the truth counts, and nobody sees it', () => {
    const { story, talk } = play(['steal', 'steal', 'spare'], yaml(undefined, 'pretends: [{ of: character.ann, toward: main, at-least: 0 }]'))
    expect(talk.draft.story.values['character.ann>hero']).toEqual({ 'state.liking': -12 })
    expect(story.regards(talk.draft, 'talk', 'character.ann')).toMatchObject([{ value: 0, step: 'Getting along', good: null }])
    expect(story.moves(talk.draft).filter((m) => m.of === 'character.ann')).toEqual([])
    expect(story.learned(talk.draft, 'character.ann')).toEqual([])
  })
})

describe('before an answer', () => {
  it('only what has been learned is known', () => {
    const start = play([])
    expect(start.story.foreseen(start.talk)).toEqual({})
    const { story, talk } = play(['steal'])
    expect(story.foreseen(talk)).toEqual({ 'steal~aaaaa1': [{ state: 'state.liking', who: 'character.ann', good: false }, { state: 'state.liking', who: 'character.bob', good: true }] })
    expect(story.learned(talk.draft, 'character.ann')).toEqual([{ state: 'state.liking', deed: 'theft', name: 'Theft', by: -8, good: false }])
  })
  it('or everything, if the game wants that, but never what two others think of each other', () => {
    const { story, talk } = play([], yaml('show: [{ at: beside-answers }]'))
    expect(Object.fromEntries(Object.entries(story.foreseen(talk)).map(([id, all]) => [id, all.map((f) => `${f.who} ${f.good}`)]))).toEqual({ 'steal~aaaaa1': ['character.ann false', 'character.bob true'], 'spare~aaaaa2': ['character.ann true'] })
  })
})

describe('the check', () => {
  const codes = (text: string) => { const { content, problems } = read(text); return [...problems, ...checkContent(content)].map((p: Problem) => p.code) }
  it('takes a shown state as read, and says what cannot be shown', () => {
    expect(codes(yaml())).toEqual([])
    expect(codes(yaml(''))).toEqual(['never-read'])
    expect(codes(yaml('show: [{ at: talk, as: face }]'))).toContain('cannot-show')
    expect(codes(yaml('show: [{ at: beside-answers, as: number }]'))).toContain('cannot-show')
    expect(codes(yaml('show: [{ at: talk, when: learned }]'))).toContain('cannot-show')
    expect(codes(yaml('show: [{ at: talk }, { at: talk, as: step }]'))).toContain('cannot-show')
    expect(codes(yaml(undefined, 'pretends: [{ of: character.anne, toward: main, at-least: 0 }]'))).toContain('unknown-character')
    expect(codes(yaml().replace('{ state: state.fame, at-least: 1 }', '{ happened: moved, with: { state: state.fame } }'))).toContain('only-for-players')
  })
})
