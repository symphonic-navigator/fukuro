// Whoever has something to say waits for a quiet moment, and nobody is forgotten.
import { describe, expect, it } from 'vitest'
import { checkStory, createStory, type Game } from '../src/index.ts'
import type { RefWorld } from '../src/testing.ts'
import { contentOf, host, world } from './helper.ts'

const PEOPLE = `
{ id: character.ann, summary: A friend., name: Ann, dialogue: dialogue.ann }
---
{ id: character.bob, summary: Another one., name: Bob }
---
{ id: state.storm, summary: There was a storm., owner: world }
---
{ id: state.home, summary: They are home again., owner: world }
---
id: reaction.storm
summary: A storm comes and goes.
when: { happened: found }
again: true
effects: [{ set: state.storm, to: true }]
---
id: dialogue.ann
summary: What she always says.
voice: character.ann
start: [{ to: hello~aaaaa1 }]
nodes: [{ id: hello~aaaaa1, text: Hello., to: end }]
`
const scene = (name: string, voice: string, wish: string, stamp: string) => `
---
id: dialogue.${name}
summary: Something to talk about.
voice: character.${voice}
wants-to-talk: ${wish}
start: [{ to: ${name}-1~${stamp} }]
nodes: [{ id: ${name}-1~${stamp}, text: Listen., to: end }]
`
const STORM = scene('storm', 'ann', '{ when: { state: state.storm }, until: { state: state.home } }', 'aaaaa2')
const there = () => world({ party: ['hero', 'character.ann', 'character.bob'] })
function begin(yaml: string, w = there()) {
  const story = createStory({ content: contentOf(PEOPLE + yaml), host })
  let { game } = story.start(w, { seed: 1 })
  return {
    story, get game() { return game }, set game(g: Game<RefWorld>) { game = g },
    does(...effects: any[]) { const done = story.report(game, { world: game.world, events: [], effects }); expect(done.problems).toEqual([]); game = done.game; return done.events.map((e) => e.type) },
    names: () => story.wanting(game).map((w) => w.dialogue),
    hears(who: string) {
      let step = story.talk(game, { with: who })
      if (step.status !== 'talking') throw new Error(step.status)
      const { dialogue } = step.talk.at
      while (step.status === 'talking') step = story.choose(step.talk, step.talk.view.options[0]!.id)
      if (step.status === 'ended') game = step.commit.game
      return dialogue
    },
  }
}

describe('wants-to-talk', () => {
  it('begins with its condition, and lasts when that is over', () => {
    const it = begin(STORM)
    expect(it.names()).toEqual([])
    expect(it.does({ set: 'state.storm', to: true })).toContain('wants-to-talk')
    expect(it.names()).toEqual(['dialogue.storm'])
    expect(it.does({ set: 'state.storm', to: false })).not.toContain('wants-to-talk')
    expect(it.names()).toEqual(['dialogue.storm'])
  })
  it('comes first when somebody talks to them, and only once', () => {
    const it = begin(STORM)
    it.does({ set: 'state.storm', to: true })
    expect(it.hears('character.ann')).toBe('dialogue.storm')
    expect(it.names()).toEqual([])
    expect(it.hears('character.ann')).toBe('dialogue.ann')
    expect(it.does({ set: 'state.storm', to: false }, { set: 'state.storm', to: true })).not.toContain('wants-to-talk')
  })
  it('is over once the story has overtaken it, for good', () => {
    const it = begin(STORM)
    it.does({ set: 'state.storm', to: true })
    expect(it.does({ set: 'state.home', to: true })).toContain('too-late')
    it.does({ set: 'state.home', to: false })
    expect(it.names()).toEqual([])
  })
  it('never begins if it is too late already', () => {
    expect(begin(STORM).does({ set: 'state.home', to: true }, { set: 'state.storm', to: true })).not.toContain('wants-to-talk')
  })
  it('waits while somebody is away, and is there when they are back', () => {
    const it = begin(scene('two', 'ann', '{ when: { state: state.storm }, with: [character.bob] }', 'aaaaa3'))
    it.does({ set: 'state.storm', to: true })
    expect(it.names()).toEqual(['dialogue.two'])
    expect(it.story.wanting(it.game)[0]!.people).toEqual(['character.ann', 'character.bob'])
    it.does({ do: 'part', with: { character: 'character.bob' } }, { do: 'walk-off', with: { character: 'character.bob' } })
    expect(it.names()).toEqual([])
    it.does({ do: 'arrive', with: { character: 'character.bob' } })
    expect(it.names()).toEqual(['dialogue.two'])
  })
  it('the most urgent comes first, then whoever has waited longest', () => {
    const it = begin(scene('late', 'bob', '{ when: { state: state.home } }', 'aaaaa4') + STORM.replace(', until: { state: state.home }', '') + scene('fire', 'bob', '{ when: { state: state.home }, urgent: 5 }', 'aaaaa5'))
    it.does({ set: 'state.storm', to: true })
    it.does({ set: 'state.home', to: true })
    expect(it.names()).toEqual(['dialogue.fire', 'dialogue.storm', 'dialogue.late'])
  })
  it('stays out of a talk on the road if it is only for a rest', () => {
    const it = begin(scene('night', 'ann', '{ when: { state: state.storm }, only-at-rest: true }', 'aaaaa6'))
    it.does({ set: 'state.storm', to: true })
    expect(it.hears('character.ann')).toBe('dialogue.ann')
    expect(it.names()).toEqual(['dialogue.night'])
    expect(it.hears('dialogue.night')).toBe('dialogue.night')
    expect(it.names()).toEqual([])
  })
  it('survives saving and loading', () => {
    const it = begin(STORM)
    it.does({ set: 'state.storm', to: true })
    expect(it.story.wanting(it.story.load(it.story.save(it.game)).game).map((w) => w.dialogue)).toEqual(['dialogue.storm'])
  })
})

describe('the proof', () => {
  const QUEST = `
---
{ id: state.told, summary: Ann has told of it., owner: world }
---
id: quest.secret
summary: Ann has a secret.
name: The secret
start: { state: state.storm }
stages: [{ id: hear~aaaab1, objectives: [{ id: listen~aaaab2, text: Hear her out, done: { said: 1 } }] }]
outcomes: [{ id: heard~aaaab3 }]
`.replace('{ said: 1 }', '{ happened: left, with: { dialogue: dialogue.night } }')
  const check = (yaml: string) => {
    const report = checkStory(contentOf(PEOPLE + yaml), { host, casts: { all: there() } })
    return { codes: report.problems.filter((p) => p.severity === 'error').map((p) => p.code), never: report.problems.filter((p) => p.code === 'never-reached').map((p) => p.id), verdict: report.quests[0]?.verdict, plays: report.playthroughs.map((p) => p.because) }
  }
  const night = (more = '') => scene('night', 'ann', `{ when: { state: state.storm }, only-at-rest: true${more} }`, 'aaaaa6')
  // Whoever loses somebody loses what they had to say.
  it('reaches what is only said at a rest', () => {
    const { codes, never, verdict } = check((QUEST + night()).replace('start: { state', 'needs: [{ character: character.ann }]\nstart: { state'))
    expect([codes, verdict]).toEqual([[], 'proven'])
    expect(never).not.toContain('dialogue.night')
  })
  it('finds a quest that is stuck because the scene was missed', () => {
    const home = `
---
{ id: reaction.home, summary: Home., when: { happened: entered, with: { place: place.home } }, effects: [{ set: state.home, to: true }] }
---
{ id: place.home, summary: Home., name: Home }
`
    expect(check(home + QUEST.replace('start: { state', 'needs: [{ character: character.ann }]\nstart: { state') + night(', until: { state: state.home }')).codes).toContain('stuck')
  })
  it('says so if a dialogue has no voice, and if a playthrough comes too early', () => {
    expect(check(night().replace('voice: character.ann\n', '')).codes).toContain('nobody-wants')
    const early = `
---
{ id: playthrough.early, summary: Too early., do: [{ talk: dialogue.night }] }
---
{ id: playthrough.right, summary: Right., do: [{ report: found, with: { what: x } }, { talk: dialogue.night, choose: [continue] }] }
`
    expect(check(night() + early).plays).toEqual([expect.stringContaining('nobody wants to talk'), null])
  })
})
