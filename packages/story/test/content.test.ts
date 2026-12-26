import { describe, expect, it } from 'vitest'
import { formatProblem, readContent } from '../src/index.ts'
import { parseDefinitions, stamp } from '../src/node.ts'
import { contentOf, host } from './helper.ts'

const read = (yaml: string) => readContent({ definitions: parseDefinitions(yaml, 'a.yaml'), vocabulary: host.vocabulary })

describe('reading content', () => {
  it('reads several definitions from one file and finds options by their stamp alone', () => {
    const content = contentOf(`
id: state.gate
summary: The gate is open.
owner: world
---
id: dialogue.guard
summary: The guard.
start: [{ to: hello }]
nodes:
  - id: hello~aaaaaa
    text: Halt.
    options:
      - { id: bye~bbbbbb, text: Bye., leave: true }
`)
    expect(content.get('state', 'state.gate').kind).toBe('flag')
    expect(content.option('any-other-name~bbbbbb')?.option.text).toBe('Bye.')
  })
  it('names file, line and the likely word for a misspelled kind', () => {
    const { problems } = read('id: state.a\nsummary: A.\nowner: world\n---\nid: qest.b\nsummary: B.\n')
    expect(problems).toMatchObject([{ code: 'unknown-kind', file: 'a.yaml', line: 5, fix: 'Did you mean "quest"?' }])
    expect(formatProblem(problems[0]!)).toContain('a.yaml:5: error unknown-kind')
  })
  it('points at the line of a wrong condition deep inside, and offers the right word', () => {
    const { problems } = read(`id: reaction.r
summary: R.
when:
  all:
    - { hold: item.key }
effects: []
`)
    expect(problems).toMatchObject([{ code: 'shape', line: 5 }])
    expect(problems[0]!.message).toContain('Did you mean "held"?')
  })
  it('refuses the same ID twice', () => {
    expect(read('id: group.a\nsummary: A.\nname: A\n---\nid: group.a\nsummary: A.\nname: A\n').problems).toMatchObject([{ code: 'declared-twice', line: 5 }])
  })
  it('reports broken YAML with its line', () => {
    expect(read('id: group.a\nsummary: "A\nname: [\n').problems[0]).toMatchObject({ code: 'yaml', file: 'a.yaml' })
  })
  it('has the same fingerprint in any order, and another one after a change', () => {
    const [a, b] = ['id: group.a\nsummary: A.\nname: A\n', 'id: group.b\nsummary: B.\nname: B\n']
    expect(contentOf(`${a}---\n${b}`).fingerprint).toBe(contentOf(`${b}---\n${a}`).fingerprint)
    expect(contentOf(a).fingerprint).not.toBe(contentOf(a.replace('name: A', 'name: C')).fingerprint)
  })
})

describe('stamping', () => {
  const file = `# keep this comment
id: dialogue.d
summary: D.
start: [{ to: hello }]
nodes:
  - id: hello
    options:
      - { id: mock, text: Boo., to: hello }   # and this one
      - { id: "bye", text: Bye., leave: true }
`
  const other = `id: reaction.r
summary: R.
when: { option: mock, was: chosen }
effects: []
`
  it('adds stamps, follows references and leaves everything else as it was', () => {
    let n = 0
    const out = stamp([{ path: 'd.yaml', text: file }, { path: 'r.yaml', text: other }], () => `stamp${n++}`)
    expect(out[0]!.text).toBe(file.replace('id: hello', 'id: hello~stamp0').replace('id: mock', 'id: mock~stamp1').replace('"bye"', '"bye~stamp2"'))
    expect(out[1]!.text).toContain('option: mock~stamp1,')
  })
  it('changes nothing the second time', () => {
    const once = stamp([{ path: 'd.yaml', text: file }])
    expect(stamp(once)).toEqual(once)
  })
  it('corrects a reference whose name is out of date', () => {
    const out = stamp([{ path: 'd.yaml', text: file.replace('id: mock', 'id: insult~abc123') }, { path: 'r.yaml', text: other.replace('mock', 'mock~abc123') }])
    expect(out[1]!.text).toContain('option: insult~abc123,')
  })
})
