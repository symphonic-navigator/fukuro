// Quests that are parts of another one, and quests that change their name.
import { describe, expect, it } from 'vitest'
import { checkStory, createStory } from '../src/index.ts'
import { contentOf, host, world } from './helper.ts'

const flag = (id: string) => `---\n{ id: state.${id}, summary: It is so., owner: world }\n---\n{ id: place.${id}, summary: Here., name: ${id} }\n---\n{ id: reaction.${id}, summary: It is so now., when: { happened: entered, with: { place: place.${id} } }, effects: [{ set: state.${id}, to: true }] }\n`
const VILLAGE = `
id: quest.trouble
summary: Something is wrong in the village.
name: Trouble
names:
  - { name: The Lost Priest, when: { state: state.found-out } }
main: true
start: { state: state.begun }
stages:
  - id: listen~aaaaa1
    journal: Something is wrong.
    objectives: [{ id: know~aaaaa2, text: Find out what has happened, done: { quest: quest.ask, is: completed } }]
  - id: find~aaaaa3
    journal: The priest is gone.
    objectives: [{ id: him~aaaaa4, text: Find the priest, done: { state: state.priest } }]
outcomes: [{ id: home, text: He is home again. }]
---
id: quest.ask
summary: Ask the mayor.
name: Ask the mayor
part-of: quest.trouble
start: { quest: quest.trouble, is: active }
stages: [{ id: ask~aaaaa5, objectives: [{ id: asked~aaaaa6, text: Talk to her, done: { state: state.found-out } }] }]
outcomes: [{ id: asked }]
---
id: quest.friends
summary: Find friends.
name: Friends
part-of: quest.trouble
start: { state: state.lonely }
stages: [{ id: look~aaaaa7, objectives: [{ id: friend~aaaaa8, text: Find somebody, done: { state: state.friend } }] }]
outcomes: [{ id: together }]
${['begun', 'found-out', 'priest', 'lonely', 'friend'].map(flag).join('')}`
function begin(yaml = VILLAGE) {
  const story = createStory({ content: contentOf(yaml), host })
  let { game } = story.start(world(), { seed: 1 })
  return {
    story, get game() { return game },
    is(...states: string[]) { const done = story.report(game, { world: game.world, events: [], effects: states.map((s) => ({ set: `state.${s}`, to: true })) as never }); expect(done.problems).toEqual([]); game = done.game; return done.events },
    status: (id: string) => game.story.quests[`quest.${id}`]?.status ?? 'unknown',
    entry: (id: string) => story.journal(game).find((q) => q.quest === `quest.${id}`),
  }
}

describe('part-of', () => {
  it('a part begins by itself only while the main quest is running', () => {
    const it = begin()
    it.is('lonely')
    expect(it.status('friends')).toBe('unknown')
    it.is('begun')
    expect([it.status('ask'), it.status('friends')]).toEqual(['active', 'active'])
    expect(it.entry('friends')).toMatchObject({ partOf: 'quest.trouble' })
    expect(it.entry('trouble')).not.toHaveProperty('partOf')
  })
  it('stand in the journal as the author has written them, not by their ids', () => {
    const it = begin(VILLAGE.replaceAll('quest.ask', 'quest.talk'))
    it.is('begun', 'lonely')
    expect(it.story.journal(it.game).map((q) => q.quest)).toEqual(['quest.trouble', 'quest.talk', 'quest.friends'])
  })
  it('the main quest goes on when an objective of it asks for a part', () => {
    const it = begin()
    it.is('begun')
    it.is('found-out')
    expect(it.status('ask')).toBe('completed')
    expect(it.entry('trouble')!.objectives.map((o) => o.status)).toEqual(['done', 'open'])
  })
  it('is over with the main quest, unless it has ended itself at the same moment', () => {
    const it = begin()
    it.is('begun', 'lonely', 'found-out')
    it.is('priest')
    expect([it.status('trouble'), it.status('friends')]).toEqual(['completed', 'abandoned'])
    expect(it.entry('friends')!.because).toBe('“The Lost Priest” is over.')
    const both = begin()
    both.is('begun', 'lonely', 'found-out')
    both.is('priest', 'friend')
    expect(both.status('friends')).toBe('completed')
    // What has never begun is not listed as missed: nobody has heard of it.
    const without = begin()
    without.is('begun', 'found-out')
    without.is('priest')
    without.is('lonely')
    expect([without.status('friends'), without.entry('friends')]).toEqual(['missed', undefined])
  })
  it('stands on its own in the journal while the player knows nothing of the main quest', () => {
    const it = begin(VILLAGE.replace('main: true', 'main: true\nvisibility: secret'))
    it.is('begun')
    expect([it.entry('trouble'), it.entry('ask')?.partOf]).toEqual([undefined, undefined])
  })
})

describe('names', () => {
  it('follow the story, are told to the player, and the journal remembers the last one', () => {
    const it = begin()
    expect(it.is('begun').map((e) => e.type)).not.toContain('renamed')
    expect(it.entry('trouble')).toMatchObject({ name: 'Trouble' })
    expect(it.entry('trouble')).not.toHaveProperty('before')
    expect(it.is('found-out').filter((e) => e.type === 'renamed')).toMatchObject([{ quest: 'quest.trouble', name: 'The Lost Priest', before: 'Trouble' }])
    expect(it.entry('trouble')).toMatchObject({ name: 'The Lost Priest', before: 'Trouble' })
    expect(it.story.journal(it.story.load(it.story.save(it.game)).game).find((q) => q.quest === 'quest.trouble')).toMatchObject({ name: 'The Lost Priest', before: 'Trouble' })
  })
  it('whoever knows from the beginning never hears the old one, and nor does anybody of a secret', () => {
    const it = begin()
    it.is('found-out')
    expect(it.is('begun').map((e) => e.type)).not.toContain('renamed')
    expect(it.entry('trouble')).toMatchObject({ name: 'The Lost Priest' })
    const secret = begin(VILLAGE.replace('main: true', 'main: true\nvisibility: surprise'))
    secret.is('begun')
    expect(secret.is('found-out').map((e) => e.type)).not.toContain('renamed')
    secret.is('priest')
    expect(secret.entry('trouble')).not.toHaveProperty('before')
  })
  it('a save from before there were names gets the right one without a word', () => {
    const it = begin()
    it.is('begun', 'found-out')
    const save = JSON.parse(it.story.save(it.game))
    delete save.story.quests['quest.trouble'].called
    const { game } = it.story.load(JSON.stringify(save))
    const done = it.story.report(game, { world: game.world, events: [] })
    expect(done.events).toEqual([])
    expect(it.story.journal(done.game).find((q) => q.quest === 'quest.trouble')).toMatchObject({ name: 'The Lost Priest' })
  })
})

describe('the check', () => {
  const check = (yaml: string) => checkStory(contentOf(yaml), { host, casts: { all: world() } })
  it('proves the whole and its parts', () => {
    const { problems, quests } = check(VILLAGE)
    expect(problems.filter((p) => p.severity === 'error')).toEqual([])
    expect(quests.map((q) => q.verdict)).toEqual(['proven', 'proven', 'proven'])
  })
  it('looks at the condition of a place, and proves nothing twice because of it', () => {
    const at = (when: string) => check(VILLAGE.replace('text: Find the priest,', `text: Find the priest, where: { at: hut, when: ${when} },`))
    expect(at('{ state: state.nonsense }').problems.map((p) => p.code)).toContain('unknown-state')
    expect(at('{ state: state.friend }').quests).toEqual(check(VILLAGE).quests)
  })
  it('finds a quest that is a part of itself', () => {
    expect(check(VILLAGE.replace('main: true', 'part-of: quest.friends')).problems.map((p) => p.code)).toContain('part-of-itself')
  })
})
