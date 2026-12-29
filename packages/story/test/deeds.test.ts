// Deeds that people mind: said once, and everybody who is there takes it their own way.
import { describe, expect, it } from 'vitest'
import { checkStory, createStory, readContent, type Problem, type Step } from '../src/index.ts'
import { parseDefinitions } from '../src/node.ts'
import { newWorld, referenceHost, type RefWorld, type WorldInput } from '../src/testing.ts'
import { host, WORDS } from './helper.ts'

const YAML = `
{ id: settings, deeds: { mercy: Mercy, theft: Theft } }
---
{ id: state.liking, summary: Liking., name: Liking, owner: pair, kind: number, range: [-100, 100], steps: [{ id: friend, name: Friend, from: 10, until: 5 }] }
---
{ id: state.nerve, summary: How calm somebody is., owner: character, kind: number, range: [-9, 9] }
---
{ id: character.ann, summary: Ann., name: Ann, killable: false, dialogue: dialogue.ann, minds: { state.liking: { mercy: 6, theft: -8 } } }
---
{ id: character.bob, summary: Bob., name: Bob, minds: { state.liking: { theft: 4 }, state.nerve: { theft: -2 } } }
---
id: dialogue.ann
summary: Ann talks.
voice: character.ann
start: [{ to: hello }]
nodes:
  - id: hello~aaaaaa
    text: Yes?
    options:
      - { id: steal~aaaaa1, text: Steal., summary: You took the coins., deeds: [theft], to: hello }
      - { id: spare~aaaaa2, text: Spare., summary: You let him go., once: ever, deeds: [mercy], to: hello }
      - { id: bye~aaaaa3, text: Bye., leave: true }
---
{ id: reaction.rumor, summary: R., when: { state: state.liking, of: character.ann, toward: main, step: friend }, effects: [{ deed: mercy }] }
`
const read = (yaml: string) => readContent({ definitions: parseDefinitions(yaml, 'x.yaml'), vocabulary: referenceHost(WORDS).vocabulary })
function play(choose: string[], input: WorldInput = {}, yaml = YAML) {
  const { content, problems } = read(yaml)
  expect(problems).toEqual([])
  const story = createStory({ content, host })
  let step: Step<RefWorld> = story.talk(story.start(newWorld({ main: 'hero', party: ['hero'], here: ['character.ann', 'character.bob'], ...input }), { seed: 1 }).game, { with: 'character.ann' })
  for (const id of choose) { if (step.status !== 'talking') throw new Error(step.status); step = story.choose(step.talk, id) }
  if (step.status !== 'ended') throw new Error(step.status)
  return step.commit
}

describe('deeds', () => {
  it('move everybody who is there and minds them, each their own way', () => {
    expect(play(['steal', 'bye']).game.story.values).toEqual({ 'character.ann>hero': { 'state.liking': -8 }, 'character.bob>hero': { 'state.liking': 4 }, 'character.bob': { 'state.nerve': -2 } })
  })
  it('do not reach who waits at home, is dead or unconscious', () => {
    expect(Object.keys(play(['steal', 'bye'], { here: ['character.ann'], reserve: ['character.bob'] } as WorldInput).game.story.values)).toEqual(['character.ann>hero'])
  })
  it('are heard only by those whom the dialogue names, if it names any', () => {
    expect(Object.keys(play(['steal', 'bye'], {}, YAML.replace('summary: Ann talks.', 'summary: Ann talks.\nhears: [character.ann]')).game.story.values)).toEqual(['character.ann>hero'])
  })
  it('count for the main character, or for whoever has done it if the game says so', () => {
    const talks = (yaml: string) => {
      const story = createStory({ content: read(yaml).content, host })
      const first = story.talk(story.start(newWorld({ main: 'hero', party: ['hero', 'friend'], here: ['character.ann'] }), { seed: 1 }).game, { with: 'character.ann', by: 'friend' })
      const next = first.status === 'talking' ? story.choose(first.talk, 'steal') : first
      return next.status === 'talking' ? Object.keys(next.talk.draft.story.values) : []
    }
    expect([talks(YAML), talks(YAML.replace('id: settings,', 'id: settings, blame: doer,'))]).toEqual([['character.ann>hero'], ['character.ann>friend']])
  })
  it('are remembered, and can be done by effects as well', () => {
    const { game, events } = play(['spare', 'spare', 'bye'].filter((x, i, all) => all.indexOf(x) === i))
    expect(events.filter((e) => e.type === 'deed').map(({ deed, who, heard }) => ({ deed, who, heard }))).toEqual([{ deed: 'mercy', who: 'hero', heard: ['character.ann'] }])
    const story = createStory({ content: read(YAML).content, host })
    const after = story.report(game, { world: game.world, events: [], effects: [{ deed: 'mercy' }] })
    // The second makes her a friend, and the reaction brings a third.
    expect(after.game.story.values['character.ann>hero']).toEqual({ 'state.liking': 18 })
  })
  it('are checked: known words, a summary, and states that can be moved', () => {
    const codes = (yaml: string) => checkStory<RefWorld>(read(yaml).content, { host, casts: { one: newWorld({ main: 'hero', here: ['character.ann', 'character.bob'] }) } }).problems.filter((p: Problem) => p.severity === 'error').map((p) => p.code)
    expect(codes(YAML)).toEqual([])
    expect(codes(YAML.replace('deeds: [theft]', 'deeds: [thefd]'))).toEqual(['unknown-deed'])
    expect(codes(YAML.replace('{ mercy: 6,', '{ mercie: 6,'))).toEqual(['unknown-deed'])
    expect(codes(YAML.replace('{ deed: mercy }', '{ deed: mercie }'))).toEqual(['unknown-deed'])
    expect(codes(YAML.replace('summary: You took the coins., ', ''))).toEqual(['no-summary'])
    expect(codes(YAML.replace('owner: character, kind: number, range: [-9, 9]', 'owner: world, kind: number, range: [-9, 9]'))).toEqual(['cannot-mind'])
  })
  it('are counted when somebody asks whether a step can be reached', () => {
    const report = checkStory<RefWorld>(read(`${YAML.replace('mercy: 6,', 'mercy: 1,').replace('effects: [{ deed: mercy }]', 'effects: []')}`).content, { host, casts: { one: newWorld({ main: 'hero', here: ['character.ann'] }) } })
    expect(report.problems.map((p) => p.code)).toContain('step-out-of-reach')
  })
})
