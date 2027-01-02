// What the validator must catch, and what it must let pass.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkStory, createStory, KINDS, readContent, StoryContent, TEMPLATES, type AnyHook, type Problem } from '../src/index.ts'
import { loadProject, parseDefinitions, stamp } from '../src/node.ts'
import { newWorld, referenceHost, type RefWorld } from '../src/testing.ts'
import { sliceOf } from '../src/slice.ts'
import { allDefinitions } from '../src/sites.ts'
import { contentOf, host, WORDS } from './helper.ts'

const EXAMPLES = new URL('../examples/', import.meta.url).pathname
const PEOPLE = `
{ id: character.ann, summary: Ann., name: Ann, dialogue: dialogue.ann }
---
{ id: item.key, summary: Key., name: Key, sources: [{ where: under the mat }] }
---
{ id: place.crypt, summary: Crypt., name: Crypt }
`
const talk = (options: string, more = '') => `---
id: dialogue.ann
summary: Ann talks.
voice: character.ann
start: [{ to: hello }]
nodes:
  - id: hello~aaaaaa
    text: Yes?
    options:
${options}
      - { id: bye~zzzzzz, text: Bye., leave: true }
${more}`
const quest = (body: string) => `---\nid: quest.q\nsummary: Q.\nname: Q\n${body}`
const check = (yaml: string, hooks: AnyHook[] = []) => {
  const { content, problems } = readContent({ definitions: parseDefinitions(yaml, 'x.yaml'), vocabulary: referenceHost(WORDS).vocabulary, hooks })
  const report = checkStory<RefWorld>(content, { host, casts: { one: newWorld({ main: 'hero', here: ['character.ann'] }) }, budget: { situations: 3000, steps: 200_000 } })
  return { ...report, problems: [...problems, ...report.problems] }
}
const errors = (problems: Problem[]) => problems.filter((p) => p.severity === 'error')
const codes = (yaml: string, hooks: AnyHook[] = []) => errors(check(yaml, hooks).problems).map((p) => p.code)

const START = '      - { id: yes~start1, text: I will., summary: Takes the quest., effects: [{ quest: quest.q, do: start }], to: hello }'
const GIVE = '      - { id: here~give01, text: Here., summary: Gives the key., when: { all: [{ held: item.key }, { quest: quest.q, is: active }] }, effects: [{ take: item.key }], to: hello }'
const NEEDS = 'needs: [{ character: character.ann, because: Ann is gone. }]\n'
const FETCH = `${NEEDS}stages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: Give, done: { option: here~give01, was: chosen } }] }]\noutcomes: [{ id: ok }]\n`

describe('point 13: the validator finds', () => {
  it('a misspelled state, with file, line and the right name', () => {
    const { problems } = check(`${PEOPLE}---\n{ id: state.gate-open, summary: S., owner: world }\n${talk('      - { id: a~bbbbbb, text: A, to: hello,\n          when: { state: state.gate-opne } }')}`)
    expect(errors(problems)).toMatchObject([{ code: 'unknown-state', id: 'dialogue.ann', file: 'x.yaml', line: 19, fix: 'Did you mean "state.gate-open"?' }])
  })
  it('a dialogue without an exit', () => {
    const yaml = `${PEOPLE}${talk('      - { id: a~bbbbbb, text: A, to: trap }', '  - { id: trap~cccccc, text: Trapped., options: [{ id: b~dddddd, text: B, to: trap }] }\n')}`
    expect(errors(check(yaml).problems)).toMatchObject([{ code: 'no-exit', id: 'dialogue.ann', line: 18 }])
  })
  it('a quest that can get stuck, with the way into the trap; and is content once it is declared', () => {
    const stuck = `${PEOPLE}${talk(`${START}\n${GIVE}`)}${quest(FETCH)}`
    const found = errors(check(stuck).problems)
    expect(found.map((p) => p.code)).toContain('stuck')
    // The key is no story item: it can be sold.
    expect(found.find((p) => p.code === 'stuck')!.message).toContain('lose: item.key')
    expect(errors(check(stuck.replace('name: Key,', 'name: Key, story: true,')).problems)).toEqual([])
  })
  it('that a quest about a companion can be done, because somebody can join', () => {
    const join = '      - { id: come~joinme, text: Come along., summary: Ann joins the party., effects: [{ do: join, with: { character: character.ann } }], to: end }'
    const yaml = `${PEOPLE}${talk(join)}${quest('needs: [{ character: character.ann, because: Ann is gone. }]\nstart: { none: [{ in-party: character.ann }] }\nstages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: Find company, done: { in-party: character.ann } }] }]\noutcomes: [{ id: ok }]\n')}`
    expect(check(yaml).quests).toMatchObject([{ quest: 'quest.q', verdict: 'proven', problems: 0 }])
  })
})

describe('played through', () => {
  const story = (q: string, options = `${START}\n${GIVE}`) => `${PEOPLE.replace('name: Key,', 'name: Key, story: true,')}${talk(options)}${quest(q)}`
  it('a quest giver who dies without a word is found', () => {
    expect(codes(story(FETCH.replace(NEEDS, '')))).toEqual(['stuck', 'silently-lost'])
  })
  it('a quest whose dialogue is only reached by a redirect is played through', () => {
    const yaml = story(FETCH).replaceAll('dialogue.ann', 'dialogue.other').replace(', dialogue: dialogue.other', '')
    const { problems, quests } = check(`${yaml}---\nid: contribution.c\nsummary: C.\npreflight: { on: talk, with: character.ann, redirect: dialogue.other }\n`)
    expect([errors(problems), quests[0]!.verdict]).toEqual([[], 'proven'])
  })
  it('options that go wherever a tag is can lead to nodes that exist everywhere there', () => {
    const more = (to: string) => `${story(FETCH).replace('voice: character.ann', 'voice: character.ann\ntags: [t]')}---\nid: contribution.c\nsummary: C.\nto: { tag: t }\nadd: [{ id: x~xxxxxx, text: X, to: ${to} }]\n`
    const second = '---\nid: dialogue.two\nsummary: Two.\ntags: [t]\nstart: [{ to: hi }]\nnodes: [{ id: hi~twotwo, text: Hi., to: end }]\n'
    expect([codes(more('hello')), codes(more('helo'))]).toEqual([[], ['unknown-node']])
    expect(codes(more('hello') + second)).toEqual(['unknown-node'])
  })
  it('a talk is not multiplied by who may talk to somebody else', () => {
    const tokens = (more: string, id = 'dialogue.pond') => sliceOf(contentOf(`${story(FETCH)}---\nid: dialogue.pond\nsummary: P.\nstart: [{ to: a }]\nnodes: [{ id: a~pppppp, text: A, options: [{ id: b~pppppp, text: B, leave: true, when: { fact: level, of: main, at-least: 1 } }] }]\n---\n{ id: state.other, summary: Other., owner: world }\n---\n${more}`), [id]).tokens
    const rule = (on: string) => `{ id: contribution.c, summary: C., when: { state: state.other }, preflight: { on: talk${on}, forbid: No. } }\n`
    expect(tokens(rule(', with: character.ann')).has('state.other')).toBe(false)
    expect(tokens(rule(', with: character.ann'), 'dialogue.ann').has('state.other')).toBe(true)
    expect(tokens(rule(', with: dialogue.pond')).has('state.other')).toBe(true)
    expect(tokens(rule('')).has('state.other')).toBe(true)
    // Whoever joins changes nothing about the main character, but something about "anyone".
    const joins = (of: string) => sliceOf(contentOf(`${PEOPLE}${talk('      - { id: come~joinme, text: Come along., summary: Ann joins the party., effects: [{ do: join, with: { character: character.ann } }], to: end }')}---\nid: reaction.r\nsummary: R.\nwhen: { fact: level, of: ${of}, at-least: 1 }\n`), ['reaction.r']).tokens.has('dialogue.ann')
    expect([joins('main'), joins('anyone')]).toEqual([false, true])
  })
  it('an effect that says which fact it changes matters only to those who ask for that fact', () => {
    const facts = { level: { kind: 'number' as const }, blessing: { kind: 'set' as const, values: ['light'] } }
    const pulls = (fact: string, changes?: string[]) => {
      const base = contentOf(`${PEOPLE}${talk('      - { id: drink~drinks, text: Drink., summary: Ann shines., effects: [{ do: bless, with: { character: character.ann } }], to: end }')}---\nid: reaction.r\nsummary: R.\nwhen: ${fact}\n`)
      const effects = { ...base.vocabulary.effects, bless: { params: { character: 'character' as const }, ...(changes ? { changes } : {}) } }
      return sliceOf(new StoryContent(allDefinitions(base), base.settings, { ...base.vocabulary, facts: { ...base.vocabulary.facts, ...facts }, effects }, []), ['reaction.r']).tokens.has('dialogue.ann')
    }
    const [level, blessing] = ['{ fact: level, of: anyone, at-least: 1 }', '{ fact: blessing, of: anyone, includes: light }']
    expect([pulls(level), pulls(level, ['blessing']), pulls(blessing, ['blessing'])]).toEqual([true, false, true])
    // It cannot bring Ann along or send her away, so nobody who needs her cares.
    expect(pulls('{ in-party: character.ann }', ['blessing'])).toBe(false)
  })
  it('a quest is not multiplied by another one that only adds something at the same place', () => {
    const yaml = story(FETCH)
    const other = (what: string) => `---\n{ id: state.other, summary: Other., owner: world }\n---\n{ id: reaction.other, summary: R., when: { happened: entered, with: { place: place.crypt } }, effects: [{ set: state.other, to: true }] }\n---\nid: contribution.c\nsummary: C.\nwhen: { state: state.other }\nto: { node: hello~aaaaaa }\n${what}\n`
    const count = (more: string) => { const r = check(yaml + more); return [errors(r.problems).map((p) => p.code), r.quests[0]!.situations] as const }
    const alone = count('')
    expect(count(other('add: [{ id: x~xxxxxx, text: X, to: hello }]\nlines: [{ id: l~llllll, text: Psst. }]'))).toEqual(alone)
    // What takes away an option of the quest does count, and shows the trap.
    expect(count(other('remove: [here~give01]'))[0]).toEqual(['stuck', 'silently-lost'])
  })
  it('lines of a contribution come after those of the node, while its condition is met', async () => {
    const { content, host, casts } = await loadProject(`${EXAMPLES}tavern`)
    const story = createStory({ content, host })
    const heard = (setup: boolean) => {
      const { game } = story.start(casts['gruff'], { seed: 1 })
      const now = setup ? story.report(game, { world: game.world, events: [], effects: [{ quest: 'quest.lucky-bell', do: 'start' }] }).game : game
      const step = story.talk(now, { with: 'character.innkeeper' })
      return step.status === 'talking' ? step.talk.view.lines.map((l) => l.text) : []
    }
    expect(heard(false)).toEqual(['What can I get you?', 'Not the stew.'])
    expect(heard(true)).toEqual(['What can I get you?', 'Not the stew.', "It's quiet without her bell. I miss it already."])
  })
  it('a thing that is no person can be turned to, and stays out of fights', () => {
    const yaml = `${PEOPLE.replace(', dialogue: dialogue.ann', '')}---\n{ id: state.lit, summary: Lit., owner: world }\n---\nid: dialogue.lamp\nsummary: A lamp.\nthing: true\nstart: [{ to: dark, when: { state: state.lit, is: false } }]\nnodes: [{ id: dark~darkaa, text: Dark., options: [{ id: light~lighta, text: Light it., summary: Lights it., effects: [{ set: state.lit, to: true }], to: end }, { id: no~nooooo, text: No., leave: true }] }]\n${quest('start: { state: state.lit, is: false }\nstages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: Light, done: { state: state.lit } }] }]\noutcomes: [{ id: ok }]\n')}`
    const { problems, quests } = check(`${yaml}---\nid: playthrough.p\nsummary: P.\ndo: [{ talk: dialogue.lamp, choose: [light] }]\nexpect: [{ quest: quest.q, is: completed }]\n`)
    expect([errors(problems), quests[0]!.verdict]).toEqual([[], 'proven'])
  })
  it('a state of the party that is asked with "of:"', () => {
    expect(codes(`${PEOPLE.replace(', dialogue: dialogue.ann', '')}---\n{ id: state.gold, summary: Gold., owner: party }\n---\n{ id: reaction.r, summary: R., when: { state: state.gold, of: main }, effects: [] }`)).toEqual(['needless-of'])
  })
  it('a node in "happened: said" that does not exist', () => {
    expect(codes(`${story(FETCH)}---\n{ id: reaction.r, summary: R., when: { happened: said, with: { node: helo~zzzzzz } }, effects: [] }`)).toEqual(['unknown-node'])
  })
  it('a lock-out can do something, whether the quest was begun or not', () => {
    const yaml = story(`${FETCH}lock-outs: [{ id: late~late01, when: { happened: entered, with: { place: place.crypt } }, because: Too late., warned: true, effects: [{ fate: character.ann, becomes: departed }] }]\n`)
    const p = (first: string) => `---\nid: playthrough.p\nsummary: P.\ndo: [${first}{ enter: place.crypt }]\nexpect: [{ fate: character.ann, is: departed }]\n`
    for (const first of ['', '{ talk: character.ann, choose: [yes] }, ']) expect(codes(yaml + p(first))).toEqual([])
  })
  it('an active quest whose deadline is not declared is found, and its declared version is fine', () => {
    const late = `stages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: Go, done: { all: [{ happened: entered, with: { place: place.crypt } }, { quest: quest.q, is: active }, { none: [{ since: { happened: quest, with: { quest: quest.q } }, at-least: { days: 1 } }] }] } }] }]\noutcomes: [{ id: ok }]\n${NEEDS}`
    // Entering does not end by itself here: what counts is whether it was done in time.
    expect(codes(story(late, START))).toEqual(['stuck'])
    const declared = `${late}lock-outs: [{ id: late~lockou, when: { all: [{ quest: quest.q, is: active }, { since: { happened: quest, with: { quest: quest.q } }, at-least: { days: 1 } }] }, because: Too late., warned: true }]\n`
    expect(codes(story(declared, START))).toEqual([])
  })
  it('a check that can only be tried once and holds up the quest is found', () => {
    const options = `${START}\n      - { id: here~give01, text: Please., summary: Begs., when: { quest: quest.q, is: active }, check: { skill: charm, dc: 10, success: well, failure: hello } }`
    const yaml = `${PEOPLE}${talk(options, '  - { id: well~eeeeee, text: Fine., to: hello }\n')}---\n{ id: state.won, summary: W., owner: world }\n${quest(`${NEEDS}stages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: W, done: { state: state.won } }] }]\noutcomes: [{ id: ok }]\n`)}`.replace('text: Fine.,', 'text: Fine., effects: [{ set: state.won, to: true }],')
    const problems = errors(check(yaml).problems)
    expect(problems.map((p) => p.code)).toEqual(['stuck'])
    expect(problems[0]!.message).toContain('rolls: [1]')
    expect(codes(yaml.replace('summary: Begs.,', 'summary: Begs., once: no,'))).toEqual([])
  })
  it('plays through what follows a natural 20 and a natural 1, too', () => {
    const roll = (check: string) => `${PEOPLE}${talk(`      - { id: here~give01, text: Please., summary: Begs., check: { skill: charm, dc: 10, success: hello, failure: hello, ${check} } }`, '  - { id: well~eeeeee, text: Fine., to: hello }\n')}---\n{ id: state.won, summary: W., owner: world }\n${quest(`${NEEDS}start: { state: state.won, is: false }\nstages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: W, done: { state: state.won } }] }]\noutcomes: [{ id: ok }]\n`)}`.replace('text: Fine.,', 'text: Fine., effects: [{ set: state.won, to: true }],')
    // Only the 20 leads to the end of the quest, and only once. The way into the trap can be played as it is.
    const problems = errors(check(roll('critical-success: well')).problems)
    expect(problems.map((p) => p.code)).toEqual(['stuck'])
    expect(problems[0]!.message).toMatch(/rolls: \[(1|19)\]/)
    expect(codes(roll('critical-success: well').replace('summary: Begs.,', 'summary: Begs., once: no,'))).toEqual([])
    expect(codes(roll('critical-failure: wel'))).toContain('unknown-node')
  })
  it('faults that show only while playing are found, with the way to them', () => {
    const loop = `${PEOPLE}---\n{ id: state.on, summary: On., owner: world }\n---\n{ id: reaction.a, summary: A., when: { all: [{ held: item.key }, { state: state.on, is: false }] }, effects: [{ set: state.on, to: true }] }\n---\n{ id: reaction.b, summary: B., when: { state: state.on }, effects: [{ set: state.on, to: false }] }\n${talk('      - { id: a~bbbbbb, text: A, when: { state: state.on }, to: hello }')}`
    const problem = errors(check(loop).problems).find((p) => p.code === 'reaction-loop')
    expect(problem?.message).toContain('get: item.key')
  })
  it('says what it proved, and what it only tried', () => {
    const yaml = story(FETCH)
    expect(check(yaml).quests).toMatchObject([{ quest: 'quest.q', cast: 'one', verdict: 'proven' }])
    const { content } = readContent({ definitions: parseDefinitions(yaml), vocabulary: host.vocabulary })
    const small = checkStory<RefWorld>(content, { host, casts: { one: newWorld({ main: 'hero', here: ['character.ann'] }) }, budget: { situations: 3, steps: 10_000 } })
    expect(small.quests).toMatchObject([{ verdict: 'sampled', samples: expect.any(Number) }])
    expect(small.quests[0]!.samples).toBeGreaterThan(0)
  })
  it('a conversation that only a reaction begins is not lost', () => {
    // Whoever walks up to Ann hears something else.
    const yaml = `${PEOPLE}---\n{ id: reaction.a, summary: She speaks up., when: { held: item.key }, effects: [{ start: dialogue.late }] }\n---\n{ id: dialogue.late, summary: A word., voice: character.ann, start: [{ to: hello~cccccc }], nodes: [{ id: hello~cccccc, text: Hm., to: end }] }\n${talk('      - { id: a~bbbbbb, text: A, to: hello }')}`
    expect(check(yaml).problems).toEqual([])
  })
  it('names options that no way ever reaches', () => {
    const { problems } = check(`${PEOPLE}---\n{ id: state.never, summary: N., owner: world }\n${talk('      - { id: a~bbbbbb, text: A, when: { state: state.never }, to: hello }')}`)
    expect(problems.filter((p) => p.severity === 'warning').map((p) => [p.code, p.message.includes('a~bbbbbb')])).toContainEqual(['never-reached', true])
  })
})

describe('read', () => {
  const option = (o: string, more = '') => `${PEOPLE}---\n{ id: state.n, summary: N., owner: character, kind: number, range: [0, 3] }\n${talk(`      - { id: a~bbbbbb, text: A, ${o} }`, more)}`
  it.each<[string, string, string]>([
    ['unknown-item', option('when: { held: item.kye }, to: hello'), 'item.key'],
    ['unknown-node', option('to: helo'), 'hello'],
    ['unknown-fact', option('when: { fact: levle, of: main, at-least: 1 }, to: hello'), 'level'],
    ['unknown-event', option('when: { happened: enterd }, to: hello'), 'entered'],
    ['unknown-skill', option('summary: S, check: { skill: charn, dc: 1, success: hello, failure: hello }'), 'charm'],
    ['unknown-effect', option('summary: S, effects: [{ do: advance-clok }], to: hello'), 'advance-clock'],
    ['unknown-action', option('summary: S, effects: [{ start: figth }], to: hello'), 'fight'],
    ['unknown-option', option('when: { option: a~bbbbbc, was: chosen }, to: hello'), 'a~bbbbbb'],
    ['unknown-parameter', option('summary: S, effects: [{ do: join, with: { charakter: character.ann } }], to: hello'), 'character'],
    ['unknown-outcome', option('summary: S, effects: [{ start: fight, with: { against: character.ann } }], then: { won: end, lost: end, fledd: end }'), 'fled'],
  ])('%s, and offers the right word', (code, yaml, right) => {
    const found = check(yaml).problems.filter((p) => p.code === code)
    expect(found.length).toBeGreaterThan(0)
    expect(found[0]!.fix).toContain(right)
  })
  it.each<[string, string]>([
    ['missing-of', option('when: { state: state.n, at-least: 1 }, to: hello')],
    ['nobody', option('to: hello').concat('---\n{ id: reaction.r, summary: R., when: { state: state.n, of: speaker, at-least: 1 }, effects: [] }')],
    ['no-such-value', option('when: { state: state.n, of: speaker, is: many }, to: hello')],
    ['no-stamp', option('to: hello').replace('a~bbbbbb', 'a')],
    ['same-stamp', option('to: hello').replace('a~bbbbbb', 'a~zzzzzz')],
    ['old-name', option('when: { option: farewell~zzzzzz, was: chosen }, to: hello')],
    ['no-summary', option('effects: [{ give: item.key }], to: hello')],
    ['leads-nowhere', option('when: { held: item.key }')],
    ['missing-outcome', option('summary: S, effects: [{ start: fight, with: { against: character.ann } }], then: { won: end }')],
    ['no-range', option('to: hello').replace(', range: [0, 3]', '')],
    ['circle', option('to: hello').concat('---\n{ id: state.p, summary: P., owner: world, when: { state: state.q } }\n---\n{ id: state.q, summary: Q., owner: world, when: { state: state.p } }')],
    ['derived-written', option('summary: S, effects: [{ set: state.d, to: true }], to: hello').concat('---\n{ id: state.d, summary: D., owner: world, when: { held: item.key } }')],
    ['protected', option('to: hello').concat('---\n{ id: contribution.c, summary: C., to: { node: hello~aaaaaa }, remove: [bye~zzzzzz] }')],
    ['unknown-hook', option('hooks: [{ hook: nope }], to: hello')],
    ['unknown-character', option('to: hello').concat(quest('stages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: O, where: character.nobody, done: { held: item.key } }] }]\noutcomes: [{ id: ok }]\n'))],
    ['no-place', option('to: hello').concat(quest('stages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: O, where: [a-key, item.key], done: { held: item.key } }] }]\noutcomes: [{ id: ok }]\n'))],
    ['nothing-required', option('to: hello').concat(quest('stages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: O, optional: true, done: { held: item.key } }] }]\noutcomes: [{ id: ok }]\n'))],
    ['main-can-end', option('to: hello').concat(quest(`main: true\n${FETCH}`).replace('here~give01', 'a~bbbbbb'))],
  ])('%s', (code, yaml) => {
    expect(check(yaml).problems.map((p) => p.code)).toContain(code)
  })
  it('warns about states nobody reads or writes, and lock-outs without a warning', () => {
    const yaml = option('summary: S, effects: [{ change: state.n, of: speaker, by: 1 }], to: hello').concat(quest(`${FETCH.replace('here~give01', 'a~bbbbbb')}lock-outs: [{ id: l~lockou, when: { state: state.w }, because: B. }]\n`), '---\n{ id: state.w, summary: W., owner: world }')
    expect(check(yaml).problems.filter((p) => p.severity === 'warning').map((p) => p.code)).toEqual(expect.arrayContaining(['never-read', 'never-written', 'no-warning']))
  })
  it('turns what is missing into notes while the content is not built yet', () => {
    const planned = option('to: later-on').replace('summary: Ann talks.', 'summary: Ann talks.\nnot-built-yet: true')
    expect(errors(check(planned).problems)).toEqual([])
    expect(check(planned).problems.map((p) => p.severity)).toContain('note')
  })
  it('finds the way to what waits for a state that nobody sets yet', () => {
    const waits = (more: string) => `${PEOPLE}---\n{ id: state.home, summary: Home., owner: world${more} }\n${talk('      - { id: a~bbbbbb, text: A, when: { state: state.home }, to: hello }')}`
    const never = (yaml: string) => check(yaml).problems.filter((p) => p.code === 'never-reached').length
    expect(never(waits(''))).toBe(1)
    expect(never(waits(', not-built-yet: true'))).toBe(0)
  })
  it('takes a planned quest that cannot be finished as a note as well', () => {
    const planned = option('to: hello').concat(quest('not-built-yet: true\nstages: [{ id: s~stage1, objectives: [{ id: o~objec1, text: O, done: { state: state.w } }] }]\noutcomes: [{ id: ok }]\n'), '---\n{ id: state.w, summary: W., owner: world }')
    const mine = (yaml: string) => check(yaml).problems.filter((p) => p.code === 'silently-lost').map((p) => p.severity)
    expect(mine(planned)).toEqual(['note'])
    expect(mine(planned.replace('not-built-yet: true\n', ''))).toEqual(['error'])
  })
  it('still looks far for what nobody finds close by', () => {
    const far = (steps: number) => `${PEOPLE}---\n{ id: state.patience, summary: How long she was asked., owner: world, kind: number, range: [0, ${steps}] }\n${talk('      - { id: ask~bbbbbb, text: Please., summary: Asks once more., effects: [{ change: state.patience, by: 1 }], to: hello }\n      - { id: far~cccccc, text: At last., when: { state: state.patience, at-least: 300 }, to: hello }')}`
    const never = (yaml: string) => check(yaml).problems.filter((p) => p.code === 'never-reached').length
    expect(never(far(300))).toBe(0)
    expect(never(far(299))).toBe(1)
  })
  it('proves a quest once for all parties that make no difference to it, and again for one that does', () => {
    const casts = { one: newWorld({ main: 'hero', party: ['hero'], here: ['character.ann'] }), two: newWorld({ main: 'other', party: ['other'], here: ['character.ann'], facts: { other: { level: 5 } } }) }
    const all = (yaml: string) => checkStory(contentOf(yaml), { host, casts }).quests.map(({ quest: _, cast, ...found }) => found)
    const plain = `${PEOPLE.replace('name: Key,', 'name: Key, story: true,')}${talk(`${START}\n${GIVE}`)}${quest(FETCH)}`
    const [one, two] = all(plain)
    expect(two).toEqual(one)
    // Only the second one is good enough.
    const [low, high] = all(plain.replace('stages:', 'start: { fact: level, of: main, at-least: 5 }\nstages:'))
    expect(high!.situations).not.toBe(low!.situations)
  })
})

describe('playthroughs', () => {
  const base = `${PEOPLE.replace('name: Key,', 'name: Key, story: true,')}${talk(`${START}\n${GIVE}`)}${quest(FETCH)}`
  const run = (steps: string) => check(`${base}---\nid: playthrough.p\nsummary: P.\n${steps}`).playthroughs[0]!
  it('do things, and say what did not come out as expected', () => {
    expect(run('do: [{ get: item.key }, { talk: character.ann, choose: [yes~start1, here~give01, bye~zzzzzz] }]\nexpect: [{ quest: quest.q, outcome: ok }]')).toMatchObject({ playthrough: 'playthrough.p', ok: true })
    const bad = run('do: [{ talk: character.ann, choose: [yes~start1] }]\nexpect: [{ quest: quest.q, outcome: ok }]')
    expect(bad).toMatchObject({ ok: false, because: expect.stringContaining('quest.q') })
  })
  it('stop at an option that is not there, and name those that are', () => {
    expect(run('do: [{ talk: character.ann, choose: [other~zzzzz1] }]').because).toContain('yes~start1')
  })
  it('can wait, reload, attack and finish fights', () => {
    expect(run('do: [{ enter: place.crypt }, { wait: { days: 2 } }, { reload: true }, { attack: character.ann }, { finish: fight, outcome: won }]\nexpect: [{ hostile: character.ann }, { quest: quest.q, is: missed }]')).toMatchObject({ ok: true })
  })
})

describe('the fixtures', () => {
  it.each(['tavern', 'greenhouse'])('%s has no fault, and every quest is proven', async (name) => {
    const project = await loadProject(`${EXAMPLES}${name}`)
    const report = checkStory(project.content, project)
    expect([...project.problems, ...report.problems].filter((p) => p.severity !== 'note')).toEqual([])
    expect(report.quests.filter((q) => q.verdict !== 'proven')).toEqual([])
    expect(report.quests.length).toBeGreaterThan(0)
    expect(report.playthroughs.filter((p) => !p.ok)).toEqual([])
    expect(report.playthroughs.length).toBeGreaterThan(2)
  }, 60_000)
  it('the engine contains no word of either', () => {
    const src = new URL('../src/', import.meta.url).pathname
    const code = readdirSync(src).map((f) => readFileSync(src + f, 'utf8')).join('\n').toLowerCase()
    for (const word of ['beer', 'tavern', 'innkeeper', 'gold', 'persua', 'diplomacy', 'greenhouse', 'orbital', 'caretaker', 'pump', 'cellar']) expect(code.includes(word), word).toBe(false)
  })
})

describe('templates', () => {
  it.each(KINDS)('"new %s" gives something valid', (kind) => {
    const [file] = stamp([{ path: 'x.yaml', text: `${TEMPLATES[kind]('some-name')}${kind === 'contribution' ? '---\nid: dialogue.d\nsummary: D.\ntags: [some-tag]\nstart: [{ to: a }]\nnodes: [{ id: a, text: A, options: [{ id: b, text: B, leave: true }] }]\n' : ''}${kind === 'dialogue' ? '---\nid: character.some-name\nsummary: S.\nname: S\ndialogue: dialogue.some-name\n' : ''}` }])
    expect(errors(check(file!.text).problems)).toEqual([])
  })
})

// Whoever can only fall unconscious gets up again, so the search need not try what happens meanwhile, unless somebody asks.
describe('somebody who cannot be killed', () => {
  const story = (more: string) => `${PEOPLE.replace('name: Key,', 'name: Key, story: true,')}${talk([START, GIVE].join('\n'))}\n${quest(FETCH)}\n---\n{ id: settings, npcs-killable: false }\n${more}`
  const [plain, asked] = [check(story('')), check(story('---\nid: reaction.down\nsummary: Ann lies on the ground.\nwhen: { fate: character.ann, is: unconscious }\neffects: [{ quest: quest.q, do: fail, because: Ann is down. }]\n'))]
  it('makes fewer situations, and all is still proven', () => {
    expect([errors(plain.problems), plain.quests[0]!.verdict]).toEqual([[], 'proven'])
    expect(plain.quests[0]!.situations).toBeLessThan(asked.quests[0]!.situations)
  })
  it('still shows that an attack ends the quest, and how to get there', () => {
    const silent = check(story('').replace(NEEDS, '')).problems.find((p) => ['stuck', 'silently-lost'].includes(p.code))
    expect(silent?.message).toContain('- { attack: character.ann')
  })
})
describe('a quest at the end of a long story', () => {
  const LATE = `---
{ id: state.home, summary: Home., owner: world }
---
{ id: state.lost, summary: Lost., owner: world }
---
id: reaction.home
summary: Comes home.
when: { happened: entered, with: { place: place.crypt } }
effects: [{ set: state.home, to: true }]
---
id: playthrough.home
summary: Goes home.
do: [{ enter: place.crypt }]
---
id: playthrough.lost
summary: Goes home, and has lost the key.
do: [{ enter: place.crypt }, { given: state.lost, is: true }]
`
  const give = '      - { id: here~give01, text: Here., summary: Gives it., when: { all: [{ state: state.home }, { state: state.lost, is: false }, { quest: quest.q, is: active }] }, to: hello }'
  const story = (from: string) => check(`${PEOPLE}${talk(`${START}\n${give}`)}${quest(`proof-begins-after: [${from}]\n${FETCH}`)}${LATE}`)
  it('is proven from where a playthrough ends', () => {
    const { problems, quests } = story('playthrough.home')
    expect(errors(problems)).toEqual([])
    expect(quests).toMatchObject([{ quest: 'quest.q', cast: 'one, after playthrough.home', verdict: 'proven' }])
  })
  it('can get stuck there, and the way begins where the playthrough ends', () => {
    const { problems, quests } = story('playthrough.home, playthrough.lost')
    expect(quests).toHaveLength(2)
    expect(errors(problems).find((p) => p.code === 'stuck')?.message).toContain('It begins where playthrough.lost ends.')
  })
  it('needs playthroughs that are there', () => {
    expect(errors(story('playthrough.hom').problems).map((p) => p.code)).toContain('unknown-playthrough')
  })
})
