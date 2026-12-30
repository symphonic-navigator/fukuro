import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createStory, defineStoryHook, type AnyHook } from '../src/index.ts'
import { textsOf } from '../src/texts.ts'
import { Bench, contentOf, host, world } from './helper.ts'

const YAML = `
{ id: group.rods, summary: Everything one can fish with., name: Fishing rods }
---
{ id: item.old-rod, summary: A rod., name: Old rod, groups: [group.rods] }
---
{ id: character.ann, summary: A friend., name: Ann }
---
id: bark.pond
summary: At the pond.
lines:
  - { id: has-rod, text: 'At last, a use for my rod, <name>!', when: { held: group.rods } }
  - { id: no-rod, text: I wish I had brought my rod. }
---
id: bark.chat
summary: A short exchange.
pick: all
lines:
  - { id: chat-1, text: Wet in here. }
  - { id: chat-2, voice: character.ann, text: You noticed., pause: 2 }
---
id: bark.steps
summary: Another one each time.
pick: in-turn
lines:
  - { id: step-1, text: One. }
  - { id: step-2, text: Two. }
---
id: bark.mine
summary: Only the hero of the player says it.
voice: main
lines: [{ id: mine-1, text: Mine. }]
`
const said = (b: Bench) => b.draft.events.filter((e) => e.type === 'barked').map((e) => [e['line'], e['who']])

describe('barks', () => {
  it('say the first line that fits', () => {
    expect(said(new Bench(YAML).does({ say: 'bark.pond' }))).toEqual([['no-rod', 'hero']])
    const b = new Bench(YAML, { bags: { carried: { 'item.old-rod': 1 } } }).does({ say: 'bark.pond' })
    expect(said(b)).toEqual([['has-rod', 'hero']])
    expect(b.draft.events.at(-1)!['text']).not.toContain('<')
  })
  it('leave out whoever is not there', () => {
    expect(said(new Bench(YAML).does({ say: 'bark.chat' }))).toEqual([['chat-1', 'hero']])
    expect(said(new Bench(YAML, { here: ['character.ann'] }).does({ say: 'bark.chat' }))).toEqual([['chat-1', 'hero'], ['chat-2', 'character.ann']])
  })
  it('can make a pause before a line', () => {
    const b = new Bench(YAML, { here: ['character.ann'] }).does({ say: 'bark.chat' })
    expect(b.draft.events.filter((e) => e.type === 'barked').map((e) => e['pause'])).toEqual([undefined, 2])
  })
  it('can belong to the hero of the player, whoever goes first', () => {
    const engine = createStory({ content: contentOf(`${YAML}\n---\n{ id: reaction.near, summary: Near., when: { happened: found }, again: true, effects: [{ say: bark.mine }, { say: bark.pond }] }`), host })
    const game = engine.start(world({ here: ['character.ann'] }), { seed: 1 }).game
    const log = engine.report(game, { world: game.world, events: [{ type: 'found', what: 'x' }], by: 'character.ann' }).game.story.log
    expect(log.filter((e) => e.type === 'barked').map((e) => e['who'])).toEqual(['hero', 'character.ann'])
  })
  it('go on in turn, and begin again', () => {
    const b = new Bench(YAML).does({ say: 'bark.steps' }, { say: 'bark.steps' }, { say: 'bark.steps' })
    expect(said(b).map(([line]) => line)).toEqual(['step-1', 'step-2', 'step-1'])
  })
  it('belong to the texts of the story', () => {
    expect(textsOf(contentOf(YAML)).map((t) => t.id)).toEqual(expect.arrayContaining(['has-rod', 'chat-2']))
  })
})

describe('the script of a reaction', () => {
  const hook = defineStoryHook({
    name: 'found-something', doc: 'Says something about what was found.', at: 'reaction', params: z.strictObject({ about: z.string() }),
    run: (ctx) => { if (ctx.event?.['what'] === ctx.params.about) ctx.effect({ say: 'bark.pond' }) },
  }) as AnyHook
  const content = contentOf(`${YAML}
---
id: reaction.found
summary: Something was found.
when: { happened: found }
again: true
effects: []
hooks: [{ hook: found-something, params: { about: horn } }]
`, [hook])
  const engine = createStory({ content, host })
  const said = (what: string, by?: string) => {
    const game = engine.start(world(), { seed: 1 }).game
    return engine.report(game, { world: game.world, events: [{ type: 'found', what }], ...(by ? { by } : {}) }).game.story.log.filter((e) => e.type === 'barked')
  }
  it('sees what has happened and decides', () => {
    expect(said('stone')).toEqual([])
    expect(said('horn')).toMatchObject([{ bark: 'bark.pond', line: 'no-rod', who: 'hero' }])
  })
  it('knows who has brought it about', () => {
    expect(said('horn', 'friend')).toMatchObject([{ who: 'friend' }])
  })
})
