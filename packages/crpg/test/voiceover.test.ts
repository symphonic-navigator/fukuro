import { parseDefinitions } from '@fukuro/story/node'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { heroVoiceOf, noteSpoken, openStory, storyProblems, voiceInventory, VoicesSchema, type SpokenNotes } from '../src/index.ts'

const STORY = `
{ id: character.ann, summary: A friend., name: Ann }
---
id: dialogue.ann
summary: At the pond.
voice: character.ann
start: [{ to: hello }]
nodes:
  - id: hello~aaaaa1
    text: Good evening.
    options:
      - { id: who~aaaaa2, text: Who are you?, to: rain }
      - { id: bow~aaaaa3, text: Bow., aloud: false, to: rain }
      - { id: bye~aaaaa4, text: Good night., leave: true }
  - { id: rain~aaaaa5, voice: narrator, text: It begins to rain., options: [{ id: off~aaaaa6, text: I have to go., leave: true }] }
---
id: dialogue.lever
summary: A lever.
thing: true
start: [{ to: rusty }]
nodes:
  - { id: rusty~aaaaa7, text: Rust all over., options: [{ id: pull~aaaaa8, text: Pull it., leave: true }, { id: ask~aaaaa9, text: "Ann, your turn.", aloud: true, leave: true }] }
---
{ id: contribution.more, summary: More to say., to: { node: hello~aaaaa1 }, add: [{ id: cold~aaaab1, text: Are you cold?, to: rain~aaaaa5 }] }
---
{ id: bark.wet, summary: It is wet., voice: main, lines: [{ id: wet~aaaab2, text: "I am <name>, and I am wet." }] }
`
const definitions = parseDefinitions(STORY, 'pond.yaml')
const stories = [{ name: 'pond', content: openStory(loadRules(), { definitions }).content }]
const two = VoicesSchema.parse({ hero: { 'hero-woman': { for: 'she' }, 'hero-man': { for: 'he' } }, cast: { 'character.ann': { voice: 'Ida', id: 'x1' } } })
const none = VoicesSchema.parse({})
const look = (voices = none, spoken: SpokenNotes = {}, files: string[] = []) => voiceInventory({ stories, voices, spoken, here: (it) => files.includes(it) })

test('the story of these tests is in order', () => expect(storyProblems(loadRules(), { definitions }).filter((it) => it.severity === 'error')).toEqual([]))
test('a game without a voice for the hero lists what the others say', () => {
  expect(look().lines.map((it) => [it.speaker, it.text])).toEqual([['character.ann', 'Good evening.'], ['narrator', 'It begins to rain.'], ['narrator', 'Rust all over.'], ['main', 'I am <name>, and I am wet.']])
  expect(look().lines.at(-1)).toMatchObject({ kind: 'remark', varies: true, in: 'bark.wet', story: 'pond' })
})
test('the hero says answers in every voice, and no deeds', () => {
  const { lines, speakers } = look(two)
  const answers = lines.filter((it) => it.kind === 'answer')
  expect(answers.filter((it) => it.speaker === 'hero-woman').map((it) => it.text)).toEqual(['Who are you?', 'Good night.', 'I have to go.', 'Ann, your turn.', 'Are you cold?'])
  expect(answers).toHaveLength(10)
  expect(answers[1]!.recording).toBe('line-who~aaaaa2.hero-man')
  expect(speakers.find((it) => it.speaker === 'hero-man')).toMatchObject({ name: 'The hero (he)', lines: 6, missing: 6 })
  expect(speakers.find((it) => it.speaker === 'character.ann')).toMatchObject({ name: 'Ann', voice: 'Ida', id: 'x1', letters: 'Good evening.'.length })
})
test('a recording counts if it lies here or is noted, and is out of date once the text is another one', () => {
  const spoken = { 'line-hello~aaaaa1': { text: 'Good morning.', file: 'f1' }, 'line-rain~aaaaa5': { text: 'It begins to rain.', file: 'f2' } }
  const { lines, speakers } = look(none, spoken, ['line-rusty~aaaaa7'])
  expect(lines.map((it) => it.state)).toEqual(['changed', 'recorded', 'recorded', 'missing'])
  expect(lines[0]!.said).toBe('Good morning.')
  expect(lines.map((it) => it.here)).toEqual([false, false, true, false])
  expect(speakers.find((it) => it.speaker === 'narrator')).toMatchObject({ lines: 2, recorded: 2, letters: 0 })
})
test('notes follow the files, and know when a line was recorded anew', () => {
  const key = 'line-hello~aaaaa1'
  const { lines } = look()
  const old = { [key]: { text: 'Good morning.', file: 'f1' }, 'line-gone~zzzzz1': { text: 'Gone.', file: 'f9' } }
  // The same file still says what it said. What no story says any more is gone.
  expect(noteSpoken(lines, old, { [key]: 'f1' })).toEqual({ [key]: old[key] })
  expect(noteSpoken(lines, old, {})).toEqual({ [key]: old[key] })
  expect(noteSpoken(lines, old, { [key]: 'f2' })).toEqual({ [key]: { text: 'Good evening.', file: 'f2' } })
  expect(noteSpoken(lines, old, { [key]: 'f1' }, ['hello~aaaaa1'])).toEqual({ [key]: { text: 'Good evening.', file: 'f1' } })
})
test('the voice of the hero: the chosen one, or the one for the pronoun', () => {
  expect(heroVoiceOf(two, { own: null, pronoun: 'he', hero: true })).toBe('hero-man')
  expect(heroVoiceOf(two, { own: 'hero-woman', pronoun: 'he', hero: true })).toBe('hero-woman')
  expect(heroVoiceOf(two, { own: 'hero-deep', pronoun: 'she', hero: true })).toBe('hero-woman')
  expect(heroVoiceOf(two, { own: 'brana', pronoun: 'she', hero: false })).toBeNull()
  expect(heroVoiceOf(two, { own: null, pronoun: 'they', hero: true })).toBeNull()
  // Whoever tries the game out in the Studio has not made a hero.
  expect(heroVoiceOf(two, { own: null, pronoun: undefined, hero: true })).toBe('hero-woman')
  expect(heroVoiceOf(none, { own: null, pronoun: undefined, hero: true })).toBeNull()
})
test('what the narrator tells when somebody steps in is told for all stories, and recorded once', () => {
  const steps = parseDefinitions('{ id: settings, steps-in: [{ id: steps-in~aaaac1, text: Your companion steps in to help. }] }', 'settings.yaml')
  const both = ['pond', 'lake'].map((name) => ({ name, content: openStory(loadRules(), { definitions: [...definitions, ...steps] }).content }))
  expect(voiceInventory({ stories: both, voices: none, spoken: {}, here: () => false }).lines.filter((it) => it.in === 'settings')).toMatchObject([{ speaker: 'narrator', recording: 'line-steps-in~aaaac1' }])
})
