// Whoever has something to say has a speech bubble, for as long as the story says so.
import { describe, expect, it } from 'vitest'
import { checkStory, createStory } from '../src/index.ts'
import { DialogueSchema } from '../src/schema.ts'
import { contentOf, host, world } from './helper.ts'

const VILLAGE = `
{ id: character.mayor, summary: Has a task., name: Mayor, dialogue: dialogue.mayor }
---
{ id: character.ann, summary: Would come along., name: Ann, dialogue: dialogue.ann }
---
{ id: character.bob, summary: Would come along too., name: Bob, dialogue: dialogue.bob }
---
{ id: state.sent, summary: The party has been sent to the mill., owner: world }
---
id: dialogue.mayor
summary: The mayor has a task.
voice: character.mayor
speech-bubble: { until: { state: state.sent } }
start: [{ to: task~aaaaa1 }]
nodes: [{ id: task~aaaaa1, text: Will you go?, options: [{ id: go~aaaaa2, text: Yes., summary: You go., effects: [{ set: state.sent, to: true }], to: end }, { id: later~aaaaa3, text: Later., leave: true }] }]
---
id: dialogue.ann
summary: What Ann always says.
voice: character.ann
start: [{ to: ann-1~aaaaa4 }]
nodes: [{ id: ann-1~aaaaa4, text: Hello., to: end }]
---
id: dialogue.bob
summary: What Bob always says.
voice: character.bob
start: [{ to: bob-1~aaaaa5 }]
nodes: [{ id: bob-1~aaaaa5, text: Hello., to: end }]
---
id: dialogue.choice
summary: One of the two comes along.
voice: character.ann
speech-bubble: { when: { state: state.sent }, until: { any: [{ in-party: character.ann }, { in-party: character.bob }] }, over: [character.ann, character.bob] }
start: [{ to: which~aaaaa6 }]
nodes: [{ id: which~aaaaa6, text: Who is it?, options: [{ id: bob~aaaaa7, text: Bob., summary: Bob comes., effects: [{ do: join, with: { character: character.bob } }], to: end }, { id: wait~aaaaa8, text: Wait., leave: true }] }]
---
{ id: contribution.ann, summary: Both at once., when: { state: state.sent }, preflight: { on: talk, with: character.ann, redirect: dialogue.choice } }
---
{ id: contribution.bob, summary: Both at once., when: { state: state.sent }, preflight: { on: talk, with: character.bob, redirect: dialogue.choice } }
`
const there = () => world({ party: ['hero'], here: ['character.mayor', 'character.ann', 'character.bob'] })
function begin(yaml = VILLAGE) {
  const story = createStory({ content: contentOf(yaml), host })
  let { game } = story.start(there(), { seed: 1 })
  return {
    story, get game() { return game },
    does(...effects: any[]) { const done = story.report(game, { world: game.world, events: [], effects }); expect(done.problems).toEqual([]); game = done.game },
    over: () => story.bubbles(game).map((b) => b.who),
    says(who: string, option: string) {
      const step = story.talk(game, { with: who })
      if (step.status !== 'talking') throw new Error(step.status)
      const end = story.choose(step.talk, option)
      if (end.status !== 'ended') throw new Error(end.status)
      game = end.commit.game
    },
  }
}

describe('speech-bubble', () => {
  it('stays after a talk that has settled nothing, and is gone with the one that has', () => {
    const it = begin()
    expect(it.over()).toEqual(['character.mayor'])
    it.says('character.mayor', 'later')
    expect(it.over()).toEqual(['character.mayor'])
    it.says('character.mayor', 'go')
    expect(it.over()).toEqual(['character.ann', 'character.bob'])
  })
  it('is over everybody it is about, until one of them has been chosen', () => {
    const it = begin()
    it.does({ set: 'state.sent', to: true })
    expect(it.story.bubbles(it.game)).toEqual([{ who: 'character.ann', dialogue: 'dialogue.choice' }, { who: 'character.bob', dialogue: 'dialogue.choice' }])
    it.says('character.ann', 'wait')
    expect(it.over()).toHaveLength(2)
    it.says('character.bob', 'bob')
    expect(it.over()).toEqual([])
  })
  it('follows the story back, and writes nothing down', () => {
    const it = begin()
    const before = it.game.story.log.length
    it.over()
    expect(it.game.story.log).toHaveLength(before)
    it.does({ set: 'state.sent', to: true }, { set: 'state.sent', to: false })
    expect(it.over()).toEqual(['character.mayor'])
  })
  it('is not over somebody who is away, hostile, or may not talk', () => {
    const it = begin()
    it.does({ do: 'walk-off', with: { character: 'character.mayor' } })
    expect(it.over()).toEqual([])
    const foe = begin()
    foe.does({ hostile: 'character.mayor' })
    expect(foe.over()).toEqual([])
    expect(begin(`${VILLAGE}
---
{ id: contribution.busy, summary: Busy., preflight: { on: talk, with: character.mayor, forbid: The mayor is busy. } }
`).over()).toEqual([])
  })
})

describe('the check', () => {
  const codes = (yaml: string) => checkStory(contentOf(yaml), { host, casts: { all: there() } }).problems.map((p) => p.code)
  it('finds nothing wrong with the village', () => {
    expect(codes(VILLAGE).filter((c) => c.startsWith('bubble'))).toEqual([])
  })
  it('says so if a bubble is over nobody, or over somebody who talks of something else', () => {
    expect(codes(VILLAGE.replace('voice: character.mayor\n', ''))).toContain('bubble-over-nobody')
    expect(codes(VILLAGE.replace(', redirect: dialogue.choice } }\n---\n{ id: contribution.bob', ', forbid: No. } }\n---\n{ id: contribution.bob'))).toContain('bubble-leads-elsewhere')
  })
  it('wants to know when it goes away', () => {
    const bubble = (it: unknown) => DialogueSchema.safeParse({ id: 'dialogue.x', summary: 'X.', 'speech-bubble': it, start: [{ to: 'end' }], nodes: [{ id: 'a' }] })
    expect(bubble({}).error?.message).toMatch(/never goes away/)
    expect(bubble({ until: { state: 'state.sent' } }).success).toBe(true)
  })
})
