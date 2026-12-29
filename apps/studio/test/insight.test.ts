// What the author sees of a story that is being played, and what they change in it.
import { createStory, StoryContent, readContent } from '@fukuro/story'
import { newWorld, referenceHost } from '@fukuro/story/testing'
import { describe, expect, it } from 'vitest'
import { parseAllDocuments } from 'yaml'
import { insightOf, seek, setting } from '../src/story/insight.ts'

const TEXT = `
{ id: state.gate, summary: The gate stands open., owner: world }
---
{ id: state.rapport, summary: How much the guard likes a character., owner: character, kind: number, range: [-5, 5], name: Rapport }
---
{ id: state.friends, summary: He would do them a favor., owner: character, when: { state: state.rapport, of: owner, at-least: 2 } }
---
{ id: state.knows, summary: Who knows the secret., owner: world, kind: set, values: [hero, friend, nobody] }
---
{ id: state.moon, summary: The moon., owner: world, kind: stage, values: [new, half, full] }
---
{ id: character.guard, summary: He guards., name: Old Guard }
---
{ id: state.liking, summary: Liking., name: Liking, owner: pair, kind: number, range: [-9, 9], starts: [{ of: character.guard, toward: main, is: 4 }], steps: [{ id: friend, name: Friend, from: 5, until: 3 }], between: Indifferent }
---
{ id: item.key, summary: A key., name: Brass key }
---
id: quest.way-out
summary: Get out.
name: The way out
stages:
  - { id: open~aaaaa1, objectives: [{ id: open-gate~aaaaa2, text: Open the gate, done: { state: state.gate } }] }
  - { id: leave~aaaaa3, objectives: [{ id: say-bye~aaaaa4, text: Say goodbye, done: { fate: character.guard, is: departed } }] }
outcomes: [{ id: free~aaaaa5, text: You are out. }]
`
function begin() {
  const read = readContent({ definitions: parseAllDocuments(TEXT).map((d) => ({ data: d.toJS() })) } as never)
  expect(read.problems.filter((p) => p.severity === 'error')).toEqual([])
  const story = createStory({ content: read.content as StoryContent, host: referenceHost() })
  let { game } = story.start(newWorld({ party: ['hero', 'friend'] }), { seed: 1 })
  return {
    see: () => insightOf(story, game),
    state(id: string, of?: string) { return this.see().states.find((s) => s.id === id && (of === undefined || s.of === of))! },
    does(effects: Parameters<typeof story.report>[1]['effects']) {
      const done = story.report(game, { world: game.world, events: [], effects })
      expect(done.problems).toEqual([])
      game = done.game
    },
  }
}

describe('what the author sees of a running story', () => {
  it('a state with its value, and whether it was touched', () => {
    const b = begin()
    expect(b.state('state.gate')).toMatchObject({ name: 'Gate', value: false, changed: false, because: null })
    b.does(setting(b.state('state.gate'), true))
    expect(b.state('state.gate')).toMatchObject({ value: true, changed: true })
    b.does(setting(b.state('state.gate'), false))
    expect(b.state('state.gate').changed).toBe(false)
  })
  it('states of characters once for everybody who travels, and changes only the one', () => {
    const b = begin()
    const all = b.see().states.filter((s) => s.id === 'state.rapport')
    expect(all.length).toBeGreaterThan(1)
    b.does(setting(all[1]!, 3))
    expect(b.state('state.rapport', all[1]!.of!).value).toBe(3)
    expect(b.state('state.rapport', all[0]!.of!).value).toBe(0)
  })
  it('what somebody feels about somebody else, with the step it stands on', () => {
    const b = begin()
    const row = () => b.state('state.liking', 'character.guard>hero')
    expect(row()).toMatchObject({ value: 4, step: 'Indifferent', changed: false })
    b.does(setting(row(), 5))
    expect(row()).toMatchObject({ value: 5, step: 'Friend', changed: true })
  })
  it('a derived state says from what it is worked out', () => {
    const b = begin()
    const friends = b.state('state.friends')
    expect(friends.value).toBe(false)
    expect(friends.because).toContain('needs at least 2, is 0')
    b.does(setting(b.state('state.rapport', friends.of!), 2))
    expect(b.state('state.friends', friends.of!).value).toBe(true)
  })
  it('puts things into a set and takes them out', () => {
    const b = begin()
    b.does(setting(b.state('state.knows'), ['hero', 'friend']))
    b.does(setting(b.state('state.knows'), ['friend', 'nobody']))
    expect([...(b.state('state.knows').value as string[])].sort()).toEqual(['friend', 'nobody'])
  })
  it('a quest goes on step by step, and says what it waits for', () => {
    const b = begin()
    const quest = () => b.see().quests[0]!
    expect(quest()).toMatchObject({ name: 'The way out', status: 'unknown', stage: null })
    b.does([{ quest: 'quest.way-out', do: 'start' }])
    expect(quest()).toMatchObject({ status: 'active', stage: 'Open', steps: [{ text: 'Open the gate', status: 'open' }] })
    expect(quest().steps[0]!.because).toContain('state.gate: needs yes, is false')
    b.does([{ objective: quest().steps[0]!.id, do: 'complete' }])
    expect(quest()).toMatchObject({ status: 'active', stage: 'Leave', steps: [{ text: 'Say goodbye', status: 'open' }] })
    b.does([{ fate: 'character.guard', becomes: 'departed' }])
    expect(quest()).toMatchObject({ status: 'completed', outcome: 'Free' })
    expect(b.see().people[0]).toMatchObject({ name: 'Old Guard', fate: 'departed' })
  })
  it('counts what the party has', () => {
    const b = begin()
    b.does([{ give: 'item.key', count: 2 }])
    expect(b.see().items).toEqual([{ id: 'item.key', name: 'Brass key', count: 2 }])
  })
  it('finds by name, ID and summary', () => {
    const { states, people } = begin().see()
    expect(seek(states, 'secret').map((s) => s.id)).toEqual(['state.knows'])
    expect(seek(people, 'old gua')).toHaveLength(1)
    expect(seek(people, '')).toHaveLength(1)
    expect(seek(people, 'dragon')).toHaveLength(0)
  })
})
