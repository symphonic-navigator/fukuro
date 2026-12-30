// The points of the brief, one test each. Point 13 is in proof.test.ts.
import { describe, expect, it } from 'vitest'
import { createStory, readContent, type Game, type RawDefinition, type Step, type Talk, type Vocabulary } from '../src/index.ts'
import { loadFolder, parseDefinitions } from '../src/node.ts'
import { newWorld, referenceHost, type RefWorld, type WorldInput } from '../src/testing.ts'
import { answersOf, linesOf } from '../src/texts.ts'
import { hooks } from '../examples/tavern/hooks.ts'

const FOLDER = new URL('../examples/tavern', import.meta.url).pathname
const RAW = loadFolder(FOLDER)

class Tavern {
  readonly story
  game: Game<RefWorld>
  step: Step<RefWorld> | null = null
  constructor(input: WorldInput = {}, extra = '', change: (data: any) => void = () => {}) {
    const definitions: RawDefinition[] = [...structuredClone(RAW.map((r) => ({ data: r.data }))), ...parseDefinitions(extra)]
    for (const { data } of definitions) change(data)
    const words = (definitions.find((d) => (d.data as any).id === 'settings')!.data as any).vocabulary as Partial<Vocabulary>
    const host = referenceHost(words)
    const { content, problems } = readContent({ definitions, vocabulary: host.vocabulary, hooks })
    expect(problems).toEqual([])
    this.story = createStory({ content, host })
    this.game = this.story.start(newWorld({ party: ['hero', 'friend'], here: ['character.innkeeper', 'character.witness'], facts: { hero: { level: 1, body: 'person' } }, ...input }), { seed: 7 }).game
  }
  get talk(): Talk<RefWorld> {
    if (!this.step || !('talk' in this.step)) throw new Error(`Nobody is talking: ${JSON.stringify(this.step)}`)
    return this.step.talk
  }
  get view() {
    return this.talk.view
  }
  took(step: Step<RefWorld> | null): this {
    this.step = step
    if (step && 'commit' in step && step.commit) this.game = step.commit.game
    expect(step && 'problems' in step ? step.problems : []).toEqual([])
    return this
  }
  to(who: string): this {
    return this.took(this.story.talk(this.game, { with: who }))
  }
  say(...options: string[]): this {
    for (const option of options) this.took(this.story.choose(this.talk, option))
    return this
  }
  report(...events: Parameters<typeof this.story.report>[1]['events']): this {
    this.game = this.story.report(this.game, { world: this.game.world, events }).game
    return this
  }
  get(item: string, into: 'carried' | 'stored' | 'equipped' = 'carried'): this {
    const { world } = this.game
    this.game = this.story.report(this.game, { world: { ...world, bags: { ...world.bags, [into]: { ...world.bags[into], [item]: 1 } } }, events: [] }).game
    return this
  }
  options(): string[] {
    return this.view.options.map((o) => o.id.split('~')[0]!)
  }
  option(name: string) {
    return this.view.options.find((o) => o.id.split('~')[0] === name)
  }
}
const rapport = (t: Tavern, who = 'hero') => t.game.story.values[who]?.['state.innkeeper-rapport'] ?? 0
const INN = 'character.innkeeper'

describe('the tavern', () => {
  it('1: mocking the beer lowers the rapport by one declared effect', () => {
    const t = new Tavern().to(INN).say('mock-beer')
    expect(t.view.lines.map((l) => l.text)).toEqual(['The horse has better manners than you.'])
    expect(rapport(t)).toBe(0) // not yet: the conversation is still open
    t.say('continue', 'good-night')
    expect(rapport(t)).toBe(-1)
  })
  it('2: an attempt to persuade leads somewhere, whether it works or not', () => {
    const [yes, no] = [new Tavern({ rolls: [15] }), new Tavern({ rolls: [14] })].map((t) => t.to(INN).say('ask-for-barn')) as [Tavern, Tavern]
    expect(yes.view.lines[0]!.text).toContain('Mind the goat')
    expect(no.view.lines[0]!.text).toContain("don't feed the goat")
    expect(yes.say('continue').options()).not.toContain('ask-for-barn')
    expect(no.say('continue').options()).not.toContain('ask-for-barn') // one attempt
    expect(yes.say('good-night').game.story.values['party']).toEqual({ 'state.barn-is-free': true })
    expect(no.say('good-night').game.story.values['party']).toBeUndefined()
    expect([yes, no].map((t) => t.story.value(t.game, 'state.barn-is-free'))).toEqual([true, false])
    expect(yes.story.value(yes.game, 'state.nobody-declared-this')).toBeUndefined()
  })
  it('3: what is not available is hidden, grey, or grey with the reason', () => {
    const rumors = (unavailable: string) => new Tavern({}, '', (d) => { if (d.id === 'settings') d['unavailable-options'] = unavailable }).to(INN).option('ask-for-rumors')
    expect(rumors('hide')).toBeUndefined()
    expect(rumors('grey')).toMatchObject({ state: 'locked', because: null })
    expect(rumors('explain')).toMatchObject({ state: 'locked', because: 'Rapport with the innkeeper: needs at least 2, is 0' })
  })
  it('4: an item given and taken back within one conversation was never there', () => {
    const t = new Tavern().to(INN).say('order-beer')
    expect(t.talk.draft.world.bags.carried).toEqual({ 'item.beer': 1 })
    t.say('give-back', 'good-night')
    expect(t.game.story.log.filter((e) => e.type === 'gained')).toEqual([])
    expect(new Tavern().to(INN).say('order-beer', 'drink-up', 'good-night').game.story.log.filter((e) => e.type === 'gained')).toHaveLength(1)
  })
  it('5: whoever has the key already when the quest begins, has found it', () => {
    const t = new Tavern().get('item.cellar-key').to(INN).say('ask-about-cellar', 'promise')
    expect(t.view.lines.map((l) => l.text)).toEqual(['You have it already? Well I never.'])
    t.say('continue', 'good-night')
    expect(t.story.journal(t.game)).toMatchObject([{ status: 'active', text: 'The innkeeper is waiting for his key.' }])
    t.to(INN).say('hand-over-key', 'continue', 'good-night')
    expect(t.story.journal(t.game)).toMatchObject([{ status: 'completed', text: 'The cellar is open again.' }])
    expect(rapport(t)).toBe(2)
  })
  it.each(['carried', 'stored', 'equipped'] as const)('6: a key that is %s counts', (where) => {
    const t = new Tavern().to(INN).say('ask-about-cellar', 'promise', 'continue', 'good-night').get('item.cellar-key', where).to(INN)
    expect(t.option('hand-over-key')).toMatchObject({ state: 'open' })
    expect(t.say('hand-over-key', 'continue', 'good-night').game.world.bags).toEqual({ carried: {}, stored: {}, equipped: {} })
  })
  it('7: killing the innkeeper turns the witness hostile and ends the quest openly', () => {
    const t = new Tavern().to(INN).say('ask-about-cellar', 'promise', 'continue', 'good-night').report({ type: 'fate', character: INN, is: 'dead', by: 'hero' })
    expect(t.game.story.hostile).toContain('character.witness')
    expect(t.game.story.staged).toMatchObject([{ start: 'fight', with: { against: ['character.witness'] } }])
    expect(t.story.journal(t.game)).toMatchObject([{ status: 'failed', because: 'Nobody is left to return the key to.' }])
    expect(t.story.talk(t.game, { with: INN })).toMatchObject({ status: 'rejected', reason: { code: 'dead' } })
  })
  it('8: with the override he cannot be killed', () => {
    const t = new Tavern({}, '', (d) => { if (d.id === INN) d.killable = false })
    expect(t.story.mayDie(t.game, INN)).toBe(false)
    t.report({ type: 'fate', character: INN, is: 'dead', by: 'hero' })
    expect(t.game.story.fates[INN]?.is).toBe('unconscious')
  })
  it('9: a contribution adds and removes options without touching the files, but never the way out', () => {
    const t = new Tavern({ bags: { carried: { 'item.bottomless-mug': 1 } } }).to(INN)
    expect(t.options()).toContain('offer-mug')
    expect(t.options()).not.toContain('order-beer')
    expect(t.options().at(-1)).toBe('good-night')
    expect(t.say('offer-mug').view.lines[0]!.text).toBe('By all the barrels.')
    expect(t.say('continue').option('ask-for-rumors')).toMatchObject({ state: 'open' })
    const id = RAW.flatMap((r) => (r.data as any).nodes ?? []).flatMap((n: any) => n.options ?? []).find((o: any) => o.id.startsWith('good-night')).id as string
    const trap = new Tavern({}, `{ id: contribution.trap, summary: A trap., to: { tag: tavern }, remove: [${id}], lock: [{ option: ${id}, because: Haha. }] }`)
    const step = trap.story.talk(trap.game, { with: INN })
    expect(step).toMatchObject({ status: 'talking', problems: [{ code: 'protected' }, { code: 'protected' }] })
    expect('talk' in step && step.talk.view.options.at(-1)).toMatchObject({ id, state: 'open' })
  })
  it('10: a creature made of insects gets another conversation', () => {
    const t = new Tavern({ facts: { hero: { body: 'swarm' }, friend: { body: 'person' } } })
    expect(t.story.preflight(t.game, { on: 'talk', with: INN })).toMatchObject({ verdict: 'redirect', dialogue: 'dialogue.panic' })
    expect(t.to(INN).view.lines[0]!.text).toContain('bees')
    expect(t.story.preflight(t.game, { on: 'talk', with: INN, by: 'friend' })).toMatchObject({ verdict: 'allow' })
  })
  it('11: saving in the middle returns to the last commit, and the same choices give the same result', () => {
    const t = new Tavern({ skills: { hero: { diplomacy: 5 } } }).to(INN).say('mock-beer', 'continue')
    const loaded = t.story.load(t.story.save(t.talk.base)).game
    expect(rapport(Object.assign(new Tavern(), { game: loaded }))).toBe(0)
    const play = (game: Game<RefWorld>) => {
      const again = Object.assign(new Tavern({ skills: { hero: { diplomacy: 5 } } }), { game })
      return again.to(INN).say('mock-beer', 'continue', 'ask-for-barn', 'continue', 'good-night').game
    }
    expect(play(loaded)).toEqual(play(t.talk.base))
  })
  it('12: later it matters whether something was said, held back, or never possible', () => {
    const opinion = (t: Tavern) => t.to('character.witness').view.lines[0]!.text
    expect(opinion(new Tavern().to(INN).say('mock-beer', 'continue', 'good-night'))).toContain('I laughed')
    expect(opinion(new Tavern().to(INN).say('good-night'))).toContain('I saw it')
    expect(opinion(new Tavern())).toContain('Try the beer')
  })
  it('the regular attacks nobody: a fight that ends in surrender goes on with the conversation', () => {
    const t = new Tavern().to(INN).say('draw-steel')
    expect(t.step).toMatchObject({ status: 'paused' })
    const next = t.story.next(t.game)
    expect(next.action).toMatchObject({ start: 'fight' })
    t.game = next.game
    t.game = t.story.load(t.story.save(t.game)).game // even after loading
    t.report({ type: 'action', action: 'fight', outcome: 'surrendered' }).took(t.story.resume(t.game))
    expect(t.view.lines[0]!.text).toBe('Enough! Take it, and never come back.')
    t.say('continue')
    expect(t.game.story).toMatchObject({ hostile: [], open: null })
  })
  it('a hook offers one option per trinket', () => {
    const t = new Tavern({ bags: { stored: { 'item.glass-eye': 1 } } }).to(INN)
    expect(t.view.options.map((o) => o.text)).toContain('Give away a glass eye.')
    t.say('offer-each-trinket:item.glass-eye', 'continue', 'good-night')
    expect(t.game.world.bags.stored).toEqual({})
  })
  it('every text has an ID of its own, and a voice if somebody speaks it', () => {
    const texts = new Tavern().story.texts()
    expect(new Set(texts.map((t) => t.id)).size).toBe(texts.length)
    expect(texts.find((t) => t.text === 'Not the stew.')).toMatchObject({ voice: 'character.witness' })
    expect(texts.find((t) => t.text === 'By all the barrels.')).toBeDefined()
  })
  it('what is said aloud can be listed for a recording, without the answers of the player', () => {
    const lines = linesOf(new Tavern().story.content)
    expect(lines.find((l) => l.text === 'Not the stew.')).toMatchObject({ voice: 'character.witness' })
    expect(lines.find((l) => l.text === 'Give away a glass eye.')).toBeUndefined()
    expect(lines.length).toBeGreaterThan(5)
  })
  it('what the player says is listed apart from what is a deed', () => {
    const { content } = new Tavern().story
    const deeds = new Set(content.all('dialogue').filter((d) => d.thing).flatMap((d) => d.nodes.flatMap((n) => n.options.map((o) => o.id))))
    const answers = answersOf(content)
    expect(answers.length).toBeGreaterThan(5)
    expect(answers.filter((it) => deeds.has(it.id))).toEqual([])
  })
})
