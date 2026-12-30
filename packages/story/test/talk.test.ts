import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { checkContent, createStory, defineStoryHook, readContent, type AnyHook, type Host, type Step } from '../src/index.ts'
import { linesOf } from '../src/texts.ts'
import { referenceHost, type RefWorld, type WorldInput } from '../src/testing.ts'
import { parseDefinitions } from '../src/node.ts'
import { contentOf, host as plain, world } from './helper.ts'

const BASE = `
{ id: state.x, summary: X., owner: world, kind: number, range: [0, 9] }
---
{ id: state.curse, summary: Secret., owner: world, secret: true, hint: Something is off. }
---
{ id: character.ann, summary: Ann., name: Ann, dialogue: dialogue.d, groups: [group.folk] }
---
{ id: group.folk, summary: Folk., name: Folk }
---
{ id: item.key, summary: Key., name: Key }
`
const D = (nodes: string, more = '') => `${BASE}---\nid: dialogue.d\nsummary: D.\nvoice: character.ann\n${more}start: [{ to: a }]\nnodes:\n${nodes}`
const play = (yaml: string, input: WorldInput = {}, hooks: AnyHook[] = [], host: Host<RefWorld> = plain) => {
  const story = createStory({ content: contentOf(yaml, hooks), host })
  const game = story.start(world({ here: ['character.ann'], ...input }), { seed: 3 }).game
  return { story, game, talk: () => story.talk(game, { with: 'character.ann' }) }
}
const talkOf = (step: Step<RefWorld>) => {
  if (!('talk' in step)) throw new Error(JSON.stringify(step))
  return step.talk
}
const endOf = (step: Step<RefWorld>) => {
  if (step.status !== 'ended') throw new Error(JSON.stringify(step))
  return step.commit.game
}

describe('coming back to answers', () => {
  const HUB = (node = '') => D(`
  - id: a
    ${node}
    text: A gate.
    lines: [{ id: once-told, text: It is shut. }, { id: later, text: Still shut., when: { option: knock, was: chosen } }]
    options: [{ id: knock, text: Knock., to: b }, { id: shout, text: Hello?, aloud: true, to: b }, { id: go, text: Go., leave: true }]
  - { id: b, text: Nobody answers., to: a }`, 'thing: true\n')
  const QUIET = '---\n{ id: settings, coming-back: quiet }'
  const round = (yaml: string) => {
    const { story, game, talk } = play(yaml)
    const said = (step: Step<RefWorld>) => talkOf(step).view.lines.map((l) => l.text)
    const steps: Step<RefWorld>[] = [talk()]
    for (const id of ['knock', 'continue', 'knock', 'continue']) steps.push(story.choose(talkOf(steps.at(-1)!), id))
    const over = endOf(story.leave(talkOf(steps.at(-1)!)))
    return { story, game, all: steps.map(said), next: said(story.talk(over, { with: 'character.ann' })), options: talkOf(steps.at(-1)!).view.options }
  }
  it('says everything again, as long as nobody wants it otherwise', () => {
    expect(round(HUB()).all[2]).toEqual(['A gate.', 'It is shut.', 'Still shut.'])
  })
  it('quiet: only what is new, but what somebody asks for again is told again, and the next conversation begins anew', () => {
    const { all, next, options } = round(`${HUB()}\n${QUIET}`)
    expect(all).toEqual([['A gate.', 'It is shut.'], ['Nobody answers.'], ['Still shut.'], ['Nobody answers.'], []])
    expect(options.map((o) => o.id)).toEqual(['knock', 'shout', 'go'])
    expect(next).toEqual(['A gate.', 'It is shut.', 'Still shut.'])
  })
  it('a node can say otherwise', () => {
    expect(round(`${HUB('coming-back: again')}\n${QUIET}`).all[4]).toEqual(['A gate.', 'It is shut.', 'Still shut.'])
    expect(round(HUB('coming-back: quiet')).all[4]).toEqual([])
  })
  it('says which answers are deeds', () => {
    expect(round(HUB()).options.map((o) => o.deed ?? false)).toEqual([true, false, true])
    expect(talkOf(play(D('\n  - { id: a, text: Yes?, options: [{ id: ask, text: Why?, to: end }, { id: nod, text: Nod., aloud: false, to: end }] }')).talk()).view.options.map((o) => o.deed ?? false)).toEqual([false, true])
  })
})
describe('who says it', () => {
  const TOLD = D(`
  - id: a
    lines:
      - { id: one, text: "Is it?" }
      - { id: two, voice: narrator, text: She looks away. }
      - { id: three, text: "It is." }
    to: b
  - { id: b, voice: narrator, text: Nobody speaks., lines: [{ id: four, text: The fire cracks. }, { id: five, voice: character.ann, text: Well. }], to: end }`)
  it('a line of the narrator stands between those of a person, who stays the one we talk to', () => {
    const { story, talk } = play(TOLD)
    const first = talkOf(talk())
    expect(first.view.lines.map((l) => l.voice)).toEqual(['character.ann', null, 'character.ann'])
    expect(first.view.voice).toBe('character.ann')
    const { view } = talkOf(story.choose(first, 'continue'))
    expect(view.lines.map((l) => l.voice)).toEqual([null, null, 'character.ann'])
    expect(view.voice).toBe('character.ann')
  })
  it('the narrator needs no definition, and is recorded on their own', () => {
    const content = contentOf(TOLD)
    expect(checkContent(content).filter((p) => p.severity === 'error' && p.code !== 'no-stamp')).toEqual([])
    expect(linesOf(content).map((l) => l.voice)).toEqual(['character.ann', undefined, 'character.ann', undefined, undefined, 'character.ann'])
  })
  it('a contribution can tell something, too', () => {
    const { talk } = play(`${TOLD}\n---\n{ id: contribution.c, summary: C., to: { node: a }, lines: [{ id: six, voice: narrator, text: A door slams. }] }`)
    expect(talkOf(talk()).view.lines.at(-1)).toMatchObject({ text: 'A door slams.', voice: null })
  })
  it('a whole dialogue has no narrator for a voice: it leaves the voice out', () => {
    const definitions = parseDefinitions(TOLD.replace('voice: character.ann', 'voice: narrator'), 'test.yaml')
    expect(readContent({ definitions, vocabulary: plain.vocabulary, hooks: [] }).problems).toMatchObject([{ path: 'voice', message: 'voice: must look like character.some-name' }])
  })
})
describe('what they do meanwhile', () => {
  const NODE = (gesture: string, more = '') => D(`  - { id: a, text: Welcome., ${gesture}${more}, to: end }`)
  it('whoever says a line does it, or whoever is named', () => {
    const { talk } = play(D(`
  - id: a
    text: Welcome.
    gesture: curtsy
    lines:
      - { id: two, voice: narrator, text: Both of you bow., gesture: { speaker: bow, character.ann: bow } }
      - { id: three, text: So. }
    to: end`))
    expect(talkOf(talk()).view.lines.map((l) => l.gestures)).toEqual([{ 'character.ann': 'curtsy' }, { hero: 'bow', 'character.ann': 'bow' }, undefined])
  })
  it('it is never written down, so it changes nothing', () => {
    const after = (yaml: string) => { const { story, talk } = play(yaml); return endOf(story.choose(talkOf(talk()), 'continue')).story.log }
    expect(after(NODE('gesture: curtsy'))).toEqual(after(D('  - { id: a, text: Welcome., to: end }')))
  })
  it('finds typos, people who do not exist, and lines that nobody says', () => {
    const faults = (yaml: string, gestures?: string[]) => {
      const { content } = readContent({ definitions: parseDefinitions(yaml, 'test.yaml'), vocabulary: referenceHost(gestures ? { gestures } : {}).vocabulary, hooks: [] })
      return checkContent(content).filter((p) => p.severity === 'error' && p.code !== 'no-stamp').map((p) => [p.code, p.path, p.fix])
    }
    expect(faults(NODE('gesture: curtsey'), ['bow', 'curtsy'])).toEqual([['unknown-movement', 'nodes.0.gesture', 'Did you mean "curtsy"?']])
    expect(faults(NODE('gesture: curtsey'))).toEqual([])
    expect(faults(NODE('gesture: { character.nan: bow }'), ['bow'])).toMatchObject([['unknown-character', 'nodes.0.gesture', expect.anything()]])
    expect(faults(NODE('gesture: bow', ', voice: narrator'), ['bow'])).toMatchObject([['gesture-of-nobody', 'nodes.0.gesture', expect.stringContaining('speaker: bow')]])
  })
})

describe('the faces they make', () => {
  it('whoever says a line makes it, whoever is named, or everybody', () => {
    const { talk } = play(D(`
  - id: a
    text: Welcome.
    mood: smile
    lines:
      - { id: two, voice: narrator, text: A bell., mood: { everyone: worried, speaker: grim } }
      - { id: three, text: So., mood: own }
    to: end`))
    expect(talkOf(talk()).view.lines.map((l) => l.moods)).toEqual([{ 'character.ann': 'smile' }, { everyone: 'worried', hero: 'grim' }, { 'character.ann': 'own' }])
  })
  it('finds typos, people who do not exist, and faces of nobody', () => {
    const faults = (mood: string, more = '') => {
      const { content } = readContent({ definitions: parseDefinitions(D(`  - { id: a, text: Welcome., mood: ${mood}${more}, to: end }`), 'test.yaml'), vocabulary: referenceHost({ moods: ['smile', 'worried'] }).vocabulary, hooks: [] })
      return checkContent(content).filter((p) => p.severity === 'error' && p.code !== 'no-stamp').map((p) => [p.code, p.path, p.fix])
    }
    expect(faults('own')).toEqual([])
    expect(faults('{ everyone: worryed }')).toEqual([['unknown-mood', 'nodes.0.mood', 'Did you mean "worried"?']])
    expect(faults('{ character.nan: smile }')).toMatchObject([['unknown-character', 'nodes.0.mood', expect.anything()]])
    expect(faults('smile', ', voice: narrator')).toMatchObject([['mood-of-nobody', 'nodes.0.mood', expect.stringContaining('everyone: smile')]])
  })
})

describe('options', () => {
  it('"once" per conversation, and once ever', () => {
    const { story, talk } = play(D(`
  - id: a
    options:
      - { id: t, text: T, once: talk, to: a }
      - { id: e, text: E, once: ever, to: a }
      - { id: bye, text: Bye, leave: true }`))
    let step = story.choose(talkOf(story.choose(talkOf(talk()), 't')), 'e')
    expect(talkOf(step).view.options.map((o) => o.id)).toEqual(['bye'])
    const after = endOf(story.choose(talkOf(step), 'bye'))
    step = story.talk(after, { with: 'character.ann' })
    expect(talkOf(step).view.options.map((o) => o.id)).toEqual(['t', 'bye'])
  })
  it('that are locked, or do not exist, are rejected with a reason', () => {
    const { story, talk } = play(D(`  - { id: a, options: [{ id: l, text: L, when: { held: item.key }, to: end }, { id: bye, text: Bye, leave: true }] }`))
    expect(story.choose(talkOf(talk()), 'l')).toMatchObject({ status: 'rejected', reason: { code: 'locked' }, because: 'needs Key' })
    expect(story.choose(talkOf(talk()), 'zzz')).toMatchObject({ status: 'rejected', reason: { code: 'no-such-option' } })
  })
  it('do not give a secret away', () => {
    const { talk } = play(D(`  - { id: a, options: [{ id: l, text: L, when: { state: state.curse }, to: end }, { id: bye, text: Bye, leave: true }] }`))
    expect(JSON.stringify(talkOf(talk()).view)).not.toContain('curse')
    expect(talkOf(talk()).view.options[0]!.because).toBe('Something is off.')
  })
  it('there is always a way out, and its absence is reported', () => {
    const { story, talk } = play(D(`  - { id: a, options: [{ id: l, text: L, when: { held: item.key }, to: end }] }`))
    const step = talk()
    expect(step).toMatchObject({ problems: [{ code: 'no-way-out' }] })
    expect(talkOf(step).view.options.at(-1)).toMatchObject({ id: 'leave', leave: true })
    expect(story.choose(talkOf(step), 'leave').status).toBe('ended')
  })
  it('say for the author why each one is there or not', () => {
    const { story, talk } = play(D(`  - { id: a, options: [{ id: h, text: H, unavailable: hide, when: { state: state.curse }, to: end }, { id: bye, text: Bye, leave: true }] }`))
    expect(story.why(talkOf(talk()))).toMatchObject([{ option: 'h', is: 'hidden', reasons: [{ code: 'state', met: false }] }, { option: 'bye', is: 'open' }])
  })
})

describe('a conversation', () => {
  it('that is left early keeps what happened, and does what the author wants', () => {
    const { story, talk } = play(D(`  - { id: a, effects: [{ change: state.x, by: 1 }], options: [{ id: bye, text: Bye, leave: true }] }`, 'early: { effects: [{ change: state.x, by: 5 }] }\n'))
    const game = endOf(story.leave(talkOf(talk())))
    expect(game.story.values).toEqual({ world: { 'state.x': 6 } })
    expect(game.story.log.at(-1)).toMatchObject({ type: 'left', early: true })
    expect(endOf(story.choose(talkOf(talk()), 'bye')).story.values).toEqual({ world: { 'state.x': 1 } })
  })
  it('with a boundary commits there, and goes on there after loading', () => {
    const { story, talk } = play(D(`
  - { id: a, options: [{ id: go, text: Go, effects: [{ change: state.x, by: 1 }], to: b }] }
  - { id: b, commit: true, effects: [{ change: state.x, by: 1 }], options: [{ id: bye, text: Bye, leave: true }] }`))
    const step = story.choose(talkOf(talk()), 'go')
    expect(step.status === 'talking' && step.commit?.game.story.values).toEqual({ world: { 'state.x': 1 } })
    const loaded = story.load(story.save(talkOf(step).base)).game
    expect(story.talk(loaded, { with: 'character.ann' })).toMatchObject({ status: 'rejected', reason: { code: 'busy' } })
    const [a, b] = [step, story.resume(loaded)!].map((s) => endOf(story.choose(talkOf(s), 'bye')))
    expect(a!.story.values).toEqual({ world: { 'state.x': 2 } })
    expect(b).toEqual(a)
    expect(a!.story.open).toBeNull()
  })
  it('whose node is gone after an update ends as if the player had left', () => {
    const nodes = (b: string) => D(`
  - { id: a, options: [{ id: go, text: Go, to: ${b} }] }
  - { id: ${b}, commit: true, options: [{ id: bye, text: Bye, leave: true }] }`)
    const { story, talk } = play(nodes('b'))
    const text = story.save(talkOf(story.choose(talkOf(talk()), 'go')).base)
    const { game } = play(nodes('c')).story.load(text)
    expect(game.story.open).toBeNull()
    expect(game.story.log.at(-1)).toMatchObject({ type: 'left', early: true })
  })
  it('changes nothing until it is over', () => {
    const { story, game, talk } = play(D(`  - { id: a, options: [{ id: go, text: Go, effects: [{ change: state.x, by: 1 }], to: a }, { id: bye, text: Bye, leave: true }] }`))
    const before = JSON.stringify(game)
    const first = talkOf(talk())
    const firstText = JSON.stringify(first)
    story.choose(talkOf(story.choose(first, 'go')), 'bye')
    expect(JSON.stringify(game)).toBe(before)
    expect(JSON.stringify(first)).toBe(firstText)
  })
  it('is plain JSON at every point', () => {
    const { story, talk } = play(D(`  - { id: a, options: [{ id: go, text: Go, effects: [{ change: state.x, by: 1 }], to: a }, { id: bye, text: Bye, leave: true }] }`))
    const direct = story.choose(talkOf(story.choose(talkOf(talk()), 'go')), 'bye')
    const copied = story.choose(JSON.parse(JSON.stringify(story.choose(JSON.parse(JSON.stringify(talkOf(talk()))), 'go'))).talk, 'bye')
    expect(copied).toEqual(direct)
  })
})

describe('checks', () => {
  const CHECK = (more = '') => D(`
  - { id: a, options: [{ id: c, text: C, check: { skill: charm, dc: 11, success: yes, failure: no-way${more} } }, { id: bye, text: Bye, leave: true }] }
  - { id: yes, effects: [{ change: state.x, by: 1 }], to: end }
  - { id: no-way, to: end }`).replace('success: yes', 'success: well').replace('id: yes', 'id: well')
  const skills = { hero: { charm: 1 }, friend: { charm: 5 } }
  it('the best one rolls, unless the author or the player decides otherwise', () => {
    const roller = (more: string, input: WorldInput = {}) => talkOf(play(CHECK(more), { skills, ...input }).talk()).view.options[0]!.check
    expect(roller('')).toMatchObject({ roller: 'friend', dc: 11, bonus: 5, chance: 0.75 })
    expect(roller(', who: speaker')).toMatchObject({ roller: 'hero', bonus: 1, chance: 0.55 })
    expect(roller(', who: player')).toMatchObject({ roller: 'hero', choices: [{ roller: 'hero', chance: 0.55 }, { roller: 'friend', chance: 0.75 }] })
    const { story, talk } = play(CHECK(', who: player'), { skills, rolls: [7] })
    const step = story.choose(talkOf(talk()), 'c', { roller: 'friend' })
    expect(talkOf(step).draft.story.log.find((e) => e.type === 'check')).toMatchObject({ roller: 'friend', success: true, natural: 7, total: 12 })
    expect(story.choose(talkOf(talk()), 'c', { roller: 'character.ann' })).toMatchObject({ status: 'rejected' })
  })
  it('on equal chances whoever talks rolls, whatever the bonus', () => {
    const at = (hero: number, friend: number) => talkOf(play(CHECK(), { skills: { hero: { charm: hero }, friend: { charm: friend } } }).talk()).view.options[0]!.check!.roller
    expect([at(5, 5), at(5, 6), at(40, 50)]).toEqual(['hero', 'friend', 'hero'])
  })
  it('nobody persuades themselves: a companion one talks to leaves it to the others, and still helps with everything else', () => {
    const FRIEND = `\n---\n{ id: character.friend, summary: F., name: Fay }`
    const view = (skill: string) => talkOf(play(CHECK().replace('voice: character.ann', 'voice: character.friend').replace('skill: charm', `skill: ${skill}`) + FRIEND, { party: ['hero', 'character.friend'], skills: { hero: { charm: 1, lift: 0 }, 'character.friend': { charm: 5, lift: 4 } } }).talk()).view.options[0]!.check
    expect(view('charm')).toMatchObject({ roller: 'hero', bonus: 1 })
    expect(view('lift')).toMatchObject({ roller: 'character.friend', bonus: 4 })
  })
  describe('a companion steps in', () => {
    const FRIEND = `\n---\n{ id: character.friend, summary: F., name: Fay, steps-in: [{ id: any~ggggg1, text: Fay steps in. }, { id: sweet~ggggg2, for: [talking], text: Fay smiles. }] }`
    const told = CHECK().replace('id: well, ', "id: well, text: 'All right.', ")
    const after = (yaml: string, roller: 'friend' | 'hero') => {
      const { story, talk } = play(yaml + FRIEND, { party: ['hero', 'character.friend'], skills: { hero: { charm: roller === 'hero' ? 9 : 1 }, 'character.friend': { charm: 5 } }, rolls: [19] })
      return talkOf(story.choose(talkOf(talk()), 'c')).view.lines
    }
    it('and the narrator says so before the answer', () => {
      expect(after(told, 'friend').map(({ voice, text }) => [voice, text])).toEqual([[null, 'Fay smiles.'], ['character.ann', 'All right.']])
      expect(after(told, 'hero').map((l) => l.text)).toEqual(['All right.'])
    })
    it('with the general line where none is made for the skill', () => {
      const { story, talk } = play(told.replace('skill: charm', 'skill: spot') + FRIEND, { party: ['hero', 'character.friend'], skills: { 'character.friend': { spot: 5 } }, rolls: [19] })
      expect(talkOf(story.choose(talkOf(talk()), 'c')).view.lines[0]).toMatchObject({ id: 'any~ggggg1', voice: null, text: 'Fay steps in.' })
    })
    it('with what the game says for everybody, hired companions too, if they have no line of their own', () => {
      const house = `${told}\n---\n{ id: settings, steps-in: [{ id: all~ggggg3, text: Your companion steps in to help. }] }`
      const first = (who: string, more = '') => {
        const { story, talk } = play(house + more, { party: ['hero', who], skills: { [who]: { charm: 5 } }, rolls: [19] })
        return talkOf(story.choose(talkOf(talk()), 'c')).view.lines[0]!.text
      }
      expect(first('hired')).toBe('Your companion steps in to help.')
      expect(first('character.friend', FRIEND)).toBe('Fay smiles.')
      expect(linesOf(contentOf(house)).find((l) => l.in === 'settings')).toMatchObject({ id: 'all~ggggg3', kind: 'line' })
    })
    it('and it is recorded like everything the narrator tells', () => {
      expect(linesOf(contentOf(told + FRIEND)).filter((l) => l.in === 'character.friend')).toEqual([{ id: 'any~ggggg1', text: 'Fay steps in.', kind: 'line', in: 'character.friend' }, { id: 'sweet~ggggg2', text: 'Fay smiles.', kind: 'line', in: 'character.friend' }])
    })
  })
  describe('by skill', () => {
    const view = (skill: string, more: string, input: WorldInput) => talkOf(play(`${CHECK(more).replace('skill: charm', `skill: ${skill}`)}\n---\n{ id: settings, who-rolls: by-skill }`, input).talk()).view.options[0]!
    const able = { hero: { charm: 1, lift: 0 }, friend: { charm: 5, lift: 4 } }
    it('whoever talks persuades, and the best of the party does everything else', () => {
      expect(view('charm', '', { skills: able }).check).toMatchObject({ roller: 'hero', bonus: 1 })
      expect(view('lift', '', { skills: able }).check).toMatchObject({ roller: 'friend', bonus: 4 })
    })
    it('the author has the last word', () => {
      expect(view('charm', ', who: best', { skills: able }).check).toMatchObject({ roller: 'friend', bonus: 5 })
      expect(view('lift', ', who: speaker', { skills: able }).check).toMatchObject({ roller: 'hero', bonus: 0 })
    })
    it('of several skills, companions only use those that do not persuade', () => {
      expect(view('[charm, lift]', '', { skills: able }).check).toMatchObject({ roller: 'friend', skill: 'lift', bonus: 4 })
      expect(view('[charm, lift]', '', { skills: { ...able, hero: { charm: 6, lift: 0 } } }).check).toMatchObject({ roller: 'hero', skill: 'charm', bonus: 6 })
    })
    it('nobody steps in for a hero who cannot persuade', () => {
      expect(view('charm', '', { skills: { ...able, hero: { charm: null } } })).toMatchObject({ state: 'locked', because: 'needs training in charm' })
    })
  })
  describe('with an outcome of its own for a natural 20 and a natural 1', () => {
    const BOTH = ', critical-success: wow, critical-failure: ouch'
    const more = `\n  - { id: wow, to: end, effects: [{ change: state.x, by: 5 }], text: Wow. }\n  - { id: ouch, to: end, text: Ouch. }`
    const at = (check: string, natural: number, dc = 11, charm = 5) => {
      const { story, talk } = play(CHECK(check).replace('dc: 11', `dc: ${dc}`) + more, { skills: { friend: { charm } }, rolls: [natural] })
      const first = talkOf(talk())
      const next = talkOf(story.choose(first, 'c'))
      return { node: next.view.node, chance: first.view.options[0]!.check!.chance, view: first.view.options[0]!.check!, logged: next.draft.story.log.find((e) => e.type === 'check')! }
    }
    it('goes there, and to the usual places with every other number', () => {
      expect([20, 19, 6, 5, 2, 1].map((n) => at(BOTH, n).node)).toEqual(['wow', 'well', 'well', 'no-way', 'no-way', 'ouch'])
      expect(at(BOTH, 20).logged).toMatchObject({ success: true, critical: 'success' })
      expect(at(BOTH, 1).logged).toMatchObject({ success: false, critical: 'failure' })
      expect(at(BOTH, 10).logged).not.toHaveProperty('critical')
    })
    it('a 20 is always enough then, a 1 never, and the chance says so', () => {
      expect(at(BOTH, 20, 40)).toMatchObject({ node: 'wow', chance: 0.05 })
      expect(at(BOTH, 1, 2)).toMatchObject({ node: 'ouch', chance: 0.95 })
      expect(at(BOTH, 10).view).toMatchObject({ one: true, twenty: true })
    })
    it('each may stand alone, and without them both are only numbers', () => {
      expect([at(', critical-success: wow', 20, 40).node, at(', critical-success: wow', 1, 2).node]).toEqual(['wow', 'well'])
      expect([at(', critical-failure: ouch', 20, 40).node, at(', critical-failure: ouch', 1, 2).node]).toEqual(['no-way', 'ouch'])
      expect([at('', 20, 40).node, at('', 1, 2).node]).toEqual(['no-way', 'well'])
      expect(at('', 10).view).not.toHaveProperty('twenty')
    })
    it('a condition can ask for it later', () => {
      const { story, talk } = play(`${CHECK(BOTH)}${more}\n---\n{ id: reaction.r, summary: R., when: { happened: check, with: { critical: success } }, effects: [{ change: state.x, by: 1 }] }`, { skills, rolls: [20] })
      expect(endOf(story.choose(talkOf(story.choose(talkOf(talk()), 'c')), 'continue')).story.values['world']!['state.x']).toBe(6)
    })
  })
  it('that nobody can try are locked with the reason', () => {
    const { talk } = play(CHECK(), { skills: { hero: { charm: null }, friend: { charm: null } } })
    expect(talkOf(talk()).view.options[0]).toMatchObject({ state: 'locked', because: 'needs training in charm' })
  })
  it('difficulty and chance can be kept from the player', () => {
    const { talk } = play(`${CHECK()}\n---\n{ id: settings, show-difficulty: false, show-chance: false }`)
    expect(talkOf(talk()).view.options[0]!.check).toEqual({ skill: 'charm', roller: 'hero' })
  })
  it('fixed dice ask neither who rolls nor what was rolled before; fresh dice are the game’s own', () => {
    const natural = (yaml: string, input: WorldInput) => {
      const { story, talk } = play(yaml, { skills, ...input })
      return talkOf(story.choose(talkOf(talk()), 'c')).draft.story.log.find((e) => e.type === 'check')!['natural']
    }
    expect(natural(CHECK(', who: speaker'), { dice: 1 })).toBe(natural(CHECK(), { dice: 99 }))
    const fresh = `${CHECK()}\n---\n{ id: settings, dice: fresh }`
    expect(new Set([1, 2, 3, 4, 5, 6].map((dice) => natural(fresh, { dice }))).size).toBeGreaterThan(1)
  })
  it('the rules may ask something in the middle of a roll', () => {
    const asking: Host<RefWorld> = {
      ...plain,
      check: (w, c, answers) => (answers.length === 0 ? { status: 'question', question: { id: 'reroll', text: 'Spend a point?', options: [{ id: 'yes', text: 'Yes' }, { id: 'no', text: 'No' }] } } : plain.check({ ...w, rolls: [answers[0] === 'yes' ? 20 : 1] }, c, answers)),
    }
    const { story, talk } = play(CHECK(), { skills }, [], asking)
    const step = story.choose(talkOf(talk()), 'c')
    expect(step).toMatchObject({ status: 'question', question: { id: 'reroll' } })
    expect(talkOf(story.answer(talkOf(step), 'yes')).view.node).toBe('well')
    expect(talkOf(story.answer(talkOf(step), 'no')).view.node).toBe('no-way')
    expect(story.choose(talkOf(step), 'bye')).toMatchObject({ status: 'rejected', reason: { code: 'question-open' } })
  })
})

describe('contributions', () => {
  const NODE = `  - { id: a, tags: [hub], options: [{ id: one, text: One, to: end }, { id: two, text: Two, protected: true, to: end }, { id: bye, text: Bye, leave: true }] }`
  const texts = (more: string, input: WorldInput = {}) => talkOf(play(`${D(NODE)}\n---\n${more}`, input).talk()).view.options.map((o) => `${o.text}${o.state === 'locked' ? ` (${o.because})` : ''}`)
  it('reword, lock and replace', () => {
    expect(texts('{ id: contribution.a, summary: A., to: { tag: hub }, reword: [{ option: one, text: Uno }] }')).toEqual(['Uno', 'Two', 'Bye'])
    expect(texts('{ id: contribution.a, summary: A., to: { node: a }, lock: [{ option: one, because: Not today. }] }')).toEqual(['One (Not today.)', 'Two', 'Bye'])
    expect(texts('{ id: contribution.a, summary: A., to: { node: a }, replace: [{ option: one, by: { id: new, text: New, to: end } }] }')).toEqual(['New', 'Two', 'Bye'])
  })
  it('the higher priority has the last word, and the settings decide in the end', () => {
    const two = '{ id: contribution.a, summary: A., priority: 5, to: { tag: hub }, reword: [{ option: one, text: A }] }\n---\n{ id: contribution.b, summary: B., priority: 1, to: { tag: hub }, reword: [{ option: one, text: B }] }'
    expect(texts(two)[0]).toBe('A')
    expect(texts(`${two}\n---\n{ id: settings, priorities: { contribution.b: 9 } }`)[0]).toBe('B')
  })
  it('only while their condition is met', () => {
    const c = '{ id: contribution.a, summary: A., when: { held: item.key }, to: { tag: hub }, remove: [one] }'
    expect(texts(c)).toEqual(['One', 'Two', 'Bye'])
    expect(texts(c, { bags: { stored: { 'item.key': 1 } } })).toEqual(['Two', 'Bye'])
  })
})

describe('preflight', () => {
  const NODE = `  - { id: a, options: [{ id: bye, text: Bye, leave: true }] }`
  const verdict = (more: string, input: WorldInput = {}, on = 'talk') => {
    const p = play(`${D(NODE)}${more === '' ? '' : `\n---\n${more}`}`, input)
    return p.story.preflight(p.game, { on, with: 'character.ann' })
  }
  it('by itself allows whoever is here', () => {
    expect(verdict('')).toEqual({ verdict: 'allow' })
    expect(verdict('', { here: [] })).toMatchObject({ verdict: 'forbid', reason: { code: 'away' } })
  })
  it('the highest priority decides, groups count, and only the right kind of interaction', () => {
    const no = '{ id: contribution.no, summary: No., preflight: { on: talk, with: group.folk, forbid: Not now. } }'
    expect(verdict(no)).toMatchObject({ verdict: 'forbid', because: 'Not now.', by: 'contribution.no' })
    expect(verdict(no, {}, 'trade')).toEqual({ verdict: 'allow' })
    expect(verdict(`${no}\n---\n{ id: contribution.yes, priority: 1, summary: Yes., preflight: { on: talk, allow: true } }`)).toMatchObject({ verdict: 'allow' })
  })
  it('the dead talk only to those who are meant to', () => {
    const p = play(`${D(NODE)}\n---\n{ id: contribution.seance, summary: S., when: { held: item.key }, preflight: { on: talk, with: character.ann, allow: true, even-if: [dead] } }`)
    const dead = (item: boolean) => p.story.report(p.game, { world: item ? plain.give(p.game.world, 'item.key', 1) : p.game.world, events: [{ type: 'fate', character: 'character.ann', is: 'dead' }] }).game
    expect(p.story.preflight(dead(false), { on: 'talk', with: 'character.ann' })).toMatchObject({ verdict: 'forbid', reason: { code: 'dead' } })
    expect(p.story.talk(dead(true), { with: 'character.ann' }).status).toBe('talking')
  })
})

describe('hooks in code', () => {
  const NODE = (use: string) => D(`  - { id: a, hooks: [${use}], options: [{ id: go, text: Go, to: end }, { id: bye, text: Bye, leave: true }] }`)
  const hook = (run: (ctx: any) => void, at: 'options' | 'chosen' = 'options', more: object = {}): AnyHook => defineStoryHook({ name: 'h', at: at as 'options', doc: 'H.', ...more, run })
  it('may only touch what they declare, and are skipped as a whole otherwise', () => {
    const peek = hook((ctx) => { ctx.offer({ key: 'k', text: 'K', to: 'end' }); ctx.state('state.x') })
    const { talk } = play(NODE('{ hook: h }'), {}, [peek])
    const step = talk()
    expect(step).toMatchObject({ problems: [{ code: 'hook-failed' }] })
    expect(talkOf(step).view.options.map((o) => o.id)).toEqual(['go', 'bye'])
    expect(talkOf(play(NODE('{ hook: h }'), {}, [{ ...peek, reads: ['state.x'] }]).talk()).view.options.map((o) => o.id)).toEqual(['go', 'h:k', 'bye'])
  })
  it('hear that an option was chosen, and answer with effects they declared', () => {
    const run = (ctx: any) => { if (ctx.option === 'go') ctx.effect({ change: 'state.x', by: 2 }) }
    const after = (writes: string[]) => {
      const { story, talk } = play(NODE('{ hook: h }'), {}, [hook(run, 'chosen', { writes })])
      return story.choose(talkOf(talk()), 'go')
    }
    expect(endOf(after(['state.x'])).story.values).toEqual({ world: { 'state.x': 2 } })
    expect(after([])).toMatchObject({ commit: { problems: [{ code: 'hook-failed' }], game: { story: { values: {} } } } })
  })
  it('get their parameters checked, and can decide a preflight', () => {
    const picky = defineStoryHook({ name: 'picky', at: 'preflight', doc: 'P.', params: z.strictObject({ only: z.string() }), run: (ctx) => (ctx.speaker === ctx.params.only ? null : { forbid: 'Not you.' }) })
    const yaml = (only: string) => `${NODE('')}\n---\n{ id: contribution.p, summary: P., preflight: { on: talk, hook: { hook: picky, params: { only: ${only} } } } }`
    const ask = (only: string) => { const p = play(yaml(only), {}, [picky]); return p.story.preflight(p.game, { on: 'talk', with: 'character.ann' }).verdict }
    expect([ask('hero'), ask('friend')]).toEqual(['allow', 'forbid'])
  })
})
it('a staged conversation can be started by a reaction', () => {
  const p = play(`${D('  - { id: a, options: [{ id: bye, text: Bye, leave: true }] }')}\n---\n{ id: reaction.r, summary: R., when: { held: item.key }, effects: [{ start: dialogue.d }] }`)
  const { game } = p.story.report(p.game, { world: plain.give(p.game.world, 'item.key', 1), events: [] })
  const next = p.story.next(game)
  expect(next.action).toMatchObject({ start: 'dialogue.d' })
  expect(p.story.talk(next.game, { with: next.action!.start }).status).toBe('talking')
})

it('an action that went wrong is given up: nothing runs, and nobody waits for it', () => {
  const host = { ...plain, vocabulary: { ...plain.vocabulary, actions: { ...plain.vocabulary.actions, show: { params: {}, outcomes: ['done'] } } } }
  const p = play(D('  - { id: a, options: [{ id: go, text: Go, effects: [{ change: state.x, by: 1 }, { start: show }], then: { done: a } }, { id: bye, text: Bye, leave: true }] }'), {}, [], host)
  const step = p.story.choose(talkOf(p.talk()), 'go')
  if (step.status !== 'paused') throw new Error(step.status)
  const { action, game } = p.story.next(step.commit.game)
  expect(action).toMatchObject({ start: 'show' })
  const after = p.story.giveUp(game)
  expect(after.story).toMatchObject({ running: null, open: null, staged: [], values: { world: { 'state.x': 1 } } })
  expect(p.story.resume(after)).toBeNull()
  expect(p.story.giveUp(p.game).story).toEqual(p.game.story)
})
