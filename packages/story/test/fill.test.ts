// Texts that speak of the player's hero: a name and a pronoun that the author does not know.
import { describe, expect, it } from 'vitest'
import { checkContent, createStory, type Pronoun } from '../src/index.ts'
import { fill, fillFor } from '../src/fill.ts'
import { contentOf, host, world } from './helper.ts'

const STORY = `
{ id: character.ann, summary: Ann., name: Ann, dialogue: dialogue.d }
---
{ id: character.friend, summary: Friend., name: Bo }
---
{ id: state.seen, summary: Seen., owner: world }
---
id: dialogue.d
summary: D.
voice: character.ann
start: [{ to: a }]
nodes:
  - id: a
    text: You are <name>! <She/He/They> <is/is/are> here, <speaker.name>.
    effects: [{ quest: quest.q, do: start }]
    options:
      - { id: locked, text: I am <name>., label: <name>, when: { state: state.seen }, to: end }
      - { id: bye, text: Bye, leave: true }
---
id: contribution.c
summary: C.
to: { node: a }
lock: [{ option: locked, because: nobody knows <her/him/them> }]
---
id: quest.q
summary: Q.
name: Q
stages:
  - { id: s, journal: Ann waits for <name>., objectives: [{ id: o, text: Tell Ann what <she wants/he wants/they want>., done: { state: state.seen } }] }
outcomes: [{ id: done, text: Over. }]
---
{ id: contribution.no, summary: No., preflight: { on: open, forbid: <She/He/They> will not. } }
`
const hero = (name: string, pronoun?: Pronoun) => world({ here: ['character.ann'], party: ['hero', 'character.friend'], facts: { hero: { name, ...(pronoun ? { pronoun } : {}) } } })
const talk = (name: string, pronoun?: Pronoun, by = 'hero') => {
  const story = createStory({ content: contentOf(STORY), host })
  const step = story.talk(story.start(hero(name, pronoun), { seed: 1 }).game, { with: 'character.ann', by })
  if (step.status !== 'talking') throw new Error(step.status)
  return { story, step, view: step.talk.view }
}

describe('fill', () => {
  const mira = fillFor({ main: { name: 'Mira', pronoun: 'she' }, speaker: { name: 'Bo', pronoun: 'he' } })
  it('puts in the name, and one of three forms', () => {
    expect(mira('<name>, <she/he/they> <knows/knows/know>. <speaker.name> <speaker.she/he/they>.')).toBe('Mira, she knows. Bo he.')
    expect(fill('<sister/brother/friend>', { main: { name: 'X', pronoun: 'they' } })).toBe('friend')
  })
  it('allows empty forms, and leaves everything else alone', () => {
    expect(mira('they know<s/s/>, 3 < 4 > 2, <unknown>')).toBe('they knows, 3 < 4 > 2, <unknown>')
  })
  it('does not read what a player has typed', () => {
    expect(fill('<name>', { main: { name: '<she/he/they>', pronoun: 'she' } })).toBe('<she/he/they>')
  })
})
describe('a story', () => {
  it('says it in lines, options, labels and reasons', () => {
    const { view } = talk('Mira', 'she')
    expect(view.lines[0]!.text).toBe('You are Mira! She is here, Mira.')
    expect(view.options[0]).toMatchObject({ text: 'I am Mira.', label: 'Mira' })
    expect(view.options[0]!.because).toContain('nobody knows her')
  })
  it('speaks of the main character, also when a companion talks', () => {
    expect(talk('Mira', 'she', 'character.friend').view.lines[0]!.text).toBe('You are Mira! She is here, Bo.')
  })
  it('says "they" of whom nobody has said it', () => {
    expect(talk('Kim').view.lines[0]!.text).toBe('You are Kim! They are here, Kim.')
  })
  it('says it in the journal and where something is forbidden', () => {
    const { story, step } = talk('Rolf', 'he')
    const ended = story.choose(step.talk, 'bye')
    if (ended.status !== 'ended') throw new Error(ended.status)
    const { game } = ended.commit
    const [quest] = story.journal(game)
    expect([quest!.text, quest!.objectives[0]!.text]).toEqual(['Ann waits for Rolf.', 'Tell Ann what he wants.'])
    expect(story.preflight(game, { on: 'open', with: 'dialogue.d' })).toMatchObject({ because: 'He will not.' })
  })
})
describe('the validator', () => {
  const codes = (yaml: string) => checkContent(contentOf(yaml)).filter((p) => p.code.includes('placeholder')).map((p) => [p.severity, p.code, p.path])
  it('is content with the story above', () => expect(codes(STORY)).toEqual([]))
  it('finds what cannot be filled in', () => {
    expect(codes(STORY.replace('I am <name>', 'I am <nmae>'))).toEqual([['error', 'unknown-placeholder', 'nodes.0.options.0.text']])
    expect(codes(STORY.replace('<is/is/are>', '<is/are>'))).toEqual([['error', 'unknown-placeholder', 'nodes.0.text']])
  })
  it('knows that a journal has no speaker, and that names stay what they are', () => {
    expect(codes(STORY.replace('waits for <name>', 'waits for <speaker.name>'))).toEqual([['error', 'no-speaker-placeholder', 'stages.0.journal']])
    expect(codes(STORY.replace('name: Bo', 'name: <name>'))).toEqual([['error', 'placeholder-in-name', 'name']])
  })
})
