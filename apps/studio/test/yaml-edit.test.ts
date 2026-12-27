// Changes to a file of a story: exactly the place that is meant, whatever way it is written in.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { parseDefinitions } from '@fukuro/story/yaml'
import { changeYaml, definitionText, withDefinition, withoutDefinition, type Change } from '../src/yaml-edit.ts'

const text = `# The cellar
id: quest.a
summary: About a cellar. # short
stages:
  # first of all
  - id: in
    journal: >
      A long
      text.
    objectives:
      - { id: open, text: Open it, done: { state: state.open } } # the door
      - id: key
        text: Find the key
        done:
          any:
            - { held: item.key }
  - id: out
    objectives: [{ id: leave, text: Leave, done: { held: item.beer } }]
outcomes:
  - { id: good }
---
id: state.open
summary: It is open.
`
const change = (it: Change, from = text) => changeYaml(from, 'quest.a', it)!
/** What a change takes away and what it adds, line by line. */
const diff = (after: string, before = text) => {
  const [a, b] = [before.split('\n'), after.split('\n')]
  return { gone: a.filter((l) => !b.includes(l)), new: b.filter((l) => !a.includes(l)) }
}

test('sets a text, a field that is missing, and takes one away', () => {
  expect(diff(change({ at: ['summary'], set: 'Beer: a tragedy' }))).toEqual({ gone: ['summary: About a cellar. # short'], new: ['summary: "Beer: a tragedy" # short'] })
  expect(change({ at: ['name'], set: 'The Cellar' })).toContain('# short\nname: The Cellar\nstages:')
  expect(diff(change({ at: ['stages', 0, 'objectives', 0, 'optional'], set: true })).new).toEqual(['      - { id: open, text: Open it, done: { state: state.open }, optional: true } # the door'])
  expect(change({ at: ['stages', 0, 'objectives', 1, 'optional'], set: true })).toContain('        text: Find the key\n        optional: true\n        done:\n')
  const without = change({ at: ['stages', 0, 'journal'], set: undefined })
  expect(diff(without)).toEqual({ gone: ['    journal: >', '      A long', '      text.'], new: [] })
})
test('a condition on many lines comes up beside its name', () => {
  expect(change({ at: ['stages', 0, 'objectives', 1, 'done'], set: { all: [{ held: 'item.key' }, { state: 'state.open', is: false }] } })).toContain('        done: { all: [{ held: item.key }, { state: state.open, is: false }] }\n  - id: out')
})
test('adds, removes and moves entries', () => {
  const stage = { id: 'more', journal: 'More.', objectives: [{ id: 'x', text: 'Do it', done: { held: 'item.key' } }] }
  expect(change({ at: ['stages'], insert: stage, index: 1 })).toContain('            - { held: item.key }\n  - id: more\n    journal: More.\n    objectives:\n      - { id: x, text: Do it, done: { held: item.key } }\n  - id: out\n')
  expect(change({ at: ['stages', 1, 'objectives'], insert: { id: 'more-beer' } })).toContain('done: { held: item.beer } }, { id: more-beer }]')
  expect(diff(change({ at: ['stages', 0, 'objectives'], remove: 0 }))).toEqual({ gone: ['      - { id: open, text: Open it, done: { state: state.open } } # the door'], new: [] })
  expect(change({ at: ['lock-outs'], insert: { id: 'late', because: 'Too late' } })).toContain('  - { id: good }\nlock-outs: [{ id: late, because: Too late }]\n---')
  const moved = change({ at: ['stages'], swap: 0 })
  expect(parseDefinitions(moved)[0]!.data).toMatchObject({ stages: [{ id: 'out' }, { id: 'in' }] })
  expect(changeYaml(moved, 'quest.a', { at: ['stages'], swap: 0 })).toBe(text)
})
test('the last entry of a list takes the list with it', () => {
  const locked = change({ at: ['lock-outs'], insert: { id: 'late', because: 'Too late' } })
  expect(change({ at: ['lock-outs'], remove: 0 }, locked)).toBe(text)
})
test('says no to what is not there', () => {
  expect(changeYaml(text, 'quest.b', { at: ['name'], set: 'x' })).toBeNull()
  expect(changeYaml(text, 'quest.a', { at: ['nothing', 0, 'name'], set: 'x' })).toBeNull()
  expect(changeYaml('id: [', 'quest.a', { at: ['name'], set: 'x' })).toBeNull()
})
test('whatever it is, every place in the quests we have can be changed and nothing else moves', () => {
  for (const path of ['stories/tavern/dry-cellar.yaml', 'packages/story/examples/tavern/lost-key.yaml', 'packages/story/examples/tavern/lucky-bell.yaml', 'packages/story/examples/greenhouse/garden.yaml']) {
    const file = readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8')
    const quest = parseDefinitions(file).map((it) => it.data as any).find((it) => it.id.startsWith('quest.'))
    const tries: Change[] = [
      ...['name', 'summary', 'main', 'visibility'].map((key): Change => ({ at: [key], set: 'Other: words' })),
      ...quest.stages.flatMap((s: any, i: number): Change[] => [
        { at: ['stages', i, 'journal'], set: 'Two\nlines' }, { at: ['stages', i, 'then'], set: [{ outcome: 'x', when: { any: [{ held: 'item.a' }] } }] }, { at: ['stages', i, 'then'], insert: { outcome: 'x' } }, { at: ['stages'], remove: i }, { at: ['stages'], insert: { id: 'new', objectives: [{ id: 'o', text: 'O', done: { held: 'item.x' } }] }, index: i },
        ...s.objectives.flatMap((_: unknown, j: number): Change[] => [{ at: ['stages', i, 'objectives', j, 'done'], set: { state: 'state.x' } }, { at: ['stages', i, 'objectives', j, 'hidden'], set: true }, { at: ['stages', i, 'objectives'], insert: { id: 'n' }, index: j + 1 }]),
      ]),
      ...quest.outcomes.flatMap((_: unknown, i: number): Change[] => [{ at: ['outcomes', i, 'text'], set: 'Done.' }, { at: ['outcomes', i, 'effects'], insert: { give: 'item.x' } }]),
    ]
    for (const it of tries) {
      // A single way on is no list, and nobody inserts into it.
      if ('insert' in it && it.at.at(-1) === 'then' && !Array.isArray(quest.stages[it.at[1] as number].then ?? [])) continue
      const next = changeYaml(file, quest.id, it)
      expect(next, `${path} ${JSON.stringify(it)}`).not.toBeNull()
      // Comments survive, unless they are inside of what was replaced or removed.
      const [before, after] = [file.split('\n'), next!.split('\n')]
      expect(before.filter((l) => !after.includes(l)).length, `${path} ${JSON.stringify(it)}`).toBeLessThan('remove' in it ? 40 : 8)
    }
  }
})
test('whole definitions come and go', () => {
  const state = { id: 'state.b', summary: 'Something: else', owner: 'world' }
  const more = withDefinition(text, state)
  expect(more).toBe(`${text}---\nid: state.b\nsummary: "Something: else"\nowner: world\n`)
  expect(withoutDefinition(more, 'state.b')).toBe(text)
  expect(withoutDefinition(text, 'state.b')).toBe(text)
  expect(parseDefinitions(definitionText({ id: 'x', stages: [{ id: 'a', objectives: [{ id: 'b', text: 'yes' }] }], empty: [] }))[0]!.data).toEqual({ id: 'x', stages: [{ id: 'a', objectives: [{ id: 'b', text: 'yes' }] }], empty: [] })
})
