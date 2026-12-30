// What a hook asks counts like the same condition in YAML.
import { describe, expect, it } from 'vitest'
import { checkStory, createStory, defineStoryHook, readContent, type AnyHook, type Condition, type StoryReport } from '../src/index.ts'
import { parseDefinitions } from '../src/node.ts'
import { newWorld, referenceHost, type RefWorld } from '../src/testing.ts'
import { WORDS } from './helper.ts'

const plain = referenceHost({ ...WORDS, effects: { learn: { params: {} } } })
/** Learning raises the level of the main character. */
const host: typeof plain = {
  ...plain,
  apply: (world, effect, who) => (effect.do === 'learn' ? { ...world, facts: { ...world.facts, hero: { level: Math.min(5, Number(world.facts['hero']?.['level'] ?? 0) + 1) } } } : plain.apply(world, effect, who)),
}
/** One can pick herbs and learn as often as one likes. The quest is to have a brew. */
const story = (brew: string, more = '') => `
id: settings
npcs-killable: false
---
{ id: item.herb, summary: Herb., name: Herb, story: true }
---
{ id: item.brew, summary: Brew., name: Brew, story: true }
---
{ id: state.idle, summary: Nothing depends on it., owner: world, kind: number, range: [0, 9] }
---
{ id: character.witch, summary: Witch., name: Witch, dialogue: dialogue.witch }
---
id: quest.brew
summary: Get a brew.
name: Brew
needs: [{ character: character.witch, because: She is gone. }]
start: { happened: talk }
stages: [{ id: one~ssssss, objectives: [{ id: get~oooooo, text: Get it., done: { obtained: item.brew } }] }]
outcomes: [{ id: ok }]
---
id: dialogue.witch
summary: The witch talks.
voice: character.witch
start: [{ to: hut }]
nodes:
  - id: hut~nnnnnn
    text: Hm.
    options:
      - { id: herb~aaaaaa, text: Pick a herb., summary: Picks a herb., effects: [{ give: item.herb, count: 1 }], to: hut }
      - { id: learn~bbbbbb, text: Learn., summary: Learns., effects: [{ do: learn, with: {} }], to: hut }
      - { id: idle~dddddd, text: Wait., summary: Waits., effects: [{ change: state.idle, by: 1 }], to: hut }
      - { id: brew~cccccc, text: Brew., summary: Brews., ${brew}, to: hut }
      - { id: bye~eeeeee, text: Bye., leave: true }
${more}`
const check = (yaml: string, hooks: AnyHook[] = [], budget = { situations: 3000, steps: 200_000 }): StoryReport => {
  const { content, problems } = readContent({ definitions: parseDefinitions(yaml, 'x.yaml'), vocabulary: host.vocabulary, hooks })
  expect(problems).toEqual([])
  return checkStory<RefWorld>(content, { host, casts: { one: newWorld({ main: 'hero', here: ['character.witch'] }) }, budget })
}
const errors = (report: StoryReport) => report.problems.filter((p) => p.severity === 'error')
const brewIf = (condition: Condition, reads: string[]) => defineStoryHook({
  name: 'brew', at: 'chosen', doc: 'Brews.', reads, writes: ['item.brew'],
  run(ctx) { if (ctx.test(condition)) ctx.effect({ give: 'item.brew', count: 1 }) },
})
const HOOK = 'hooks: [{ hook: brew }]'

describe('a question of a hook', () => {
  it.each<[string, Condition, string, string[]]>([
    ['a fact', { fact: 'level', of: 'main', 'at-least': 3 }, '{ fact: level, of: main, at-least: 3 }', ['level']],
    ['three of something endless', { held: 'item.herb', 'at-least': 3 }, '{ held: item.herb, at-least: 3 }', ['item.herb']],
  ])('about %s is proven like the same condition in YAML', (_, condition, yaml, reads) => {
    const written = check(story(`when: ${yaml}, effects: [{ give: item.brew, count: 1 }]`))
    const hooked = check(story(HOOK), [brewIf(condition, reads)])
    expect([errors(written), written.quests[0]!.verdict]).toEqual([[], 'proven'])
    expect([errors(hooked), hooked.quests[0]!.verdict]).toEqual([[], 'proven'])
    expect(hooked.quests[0]!.situations).toBe(written.quests[0]!.situations)
  })
  it('that nobody can answer with yes still leaves the quest stuck', () => {
    expect(errors(check(story(HOOK), [brewIf({ fact: 'level', of: 'main', 'at-least': 6 }, ['level'])])).map((p) => p.code)).toEqual(['stuck', 'silently-lost'])
  })
  it('that only comes up after another one is found, too', () => {
    const hook = defineStoryHook({
      name: 'brew', at: 'chosen', doc: 'Brews.', reads: ['item.herb', 'level'], writes: ['item.brew'],
      run(ctx) { if (ctx.test({ held: 'item.herb', 'at-least': 3 }) && ctx.test({ fact: 'level', of: 'main', 'at-least': 3 })) ctx.effect({ give: 'item.brew', count: 1 }) },
    })
    const report = check(story(HOOK), [hook])
    expect([errors(report), report.quests[0]!.verdict]).toEqual([[], 'proven'])
  })
  it('of a hook that has nothing to do with the quest does not multiply it', () => {
    const other = (condition: Condition) => defineStoryHook({ name: 'other', at: 'chosen', doc: 'Something else.', reads: ['level'], writes: ['state.idle'], run(ctx) { if (ctx.test(condition)) ctx.effect({ set: 'state.idle', to: 0 }) } })
    const with_ = (yaml: string) => yaml.replace('effects: [{ change: state.idle, by: 1 }]', 'hooks: [{ hook: other }]')
    const brew = 'effects: [{ give: item.brew, count: 1 }]'
    const { quests } = check(with_(story(brew)), [other({ fact: 'level', of: 'main', 'at-least': 5 })])
    expect(quests[0]).toMatchObject({ verdict: 'proven', situations: check(story(brew)).quests[0]!.situations })
  })
  it('that is a new one every time ends, and the report names the hook', () => {
    let n = 0 // Against the law, and the fastest way to a hook that never runs out of questions.
    const endless = defineStoryHook({ name: 'brew', at: 'chosen', doc: 'Brews.', reads: ['item.herb'], writes: ['item.brew'], run(ctx) { if (ctx.test({ held: 'item.herb', 'at-least': 2 + n++ })) ctx.effect({ give: 'item.brew', count: 1 }) } })
    const report = check(story(HOOK), [endless], { situations: 60, steps: 3000 })
    expect(report.quests[0]!.verdict).toBe('sampled')
    expect(report.problems.find((p) => p.code === 'not-proven')?.message).toContain('"brew"')
  })
})

describe('code that runs when a node is reached', () => {
  const teach = (writes: string[], reads: string[] = []) => defineStoryHook({ name: 'teach', at: 'reached', doc: 'Teaches a little.', reads, writes, run(ctx) { ctx.effect({ do: 'learn', with: {} }) } })
  const withNode = (yaml: string) => yaml.replace('text: Hm.', 'lines: [{ id: hm~hhhhhh, text: Hm. }, { id: clever~iiiiii, text: How clever., when: { fact: level, of: main, at-least: 1 } }]\n    hooks: [{ hook: teach }]').replace(', effects: [{ do: learn, with: {} }]', '')
  const yaml = withNode(story('when: { fact: level, of: main, at-least: 3 }, effects: [{ give: item.brew, count: 1 }]'))
  it('changes something before the lines are said, each time', () => {
    const { content } = readContent({ definitions: parseDefinitions(yaml, 'x.yaml'), vocabulary: host.vocabulary, hooks: [teach(['learn'])] })
    const told = createStory<RefWorld>({ content, host })
    const first = told.talk(told.start(newWorld({ main: 'hero', here: ['character.witch'] }), { seed: 1 }).game, { with: 'character.witch' })
    if (first.status !== 'talking') throw new Error(first.status)
    expect(first.talk.view.lines.map((l) => l.text)).toEqual(['Hm.', 'How clever.'])
    const level = (step: typeof first) => step.talk.draft.world.facts['hero']?.['level']
    expect(level(first)).toBe(1)
    const again = told.choose(first.talk, 'herb~aaaaaa')
    expect(again.status === 'talking' && level(again)).toBe(2)
  })
  it('is followed by the proof, by what it says it changes', () => {
    const report = check(yaml, [teach(['learn'])])
    expect([errors(report), report.quests[0]!.verdict]).toEqual([[], 'proven'])
  })
  it('may only do what it says', () => { expect(check(yaml, [teach([])]).problems.map((p) => p.code)).toContain('hook-failed') })
  it('belongs to a node, not to an option', () => {
    expect(check(story('effects: [{ give: item.brew, count: 1 }], hooks: [{ hook: teach }]'), [teach(['learn'])]).problems.map((p) => p.code)).toContain('wrong-hook')
  })
})
