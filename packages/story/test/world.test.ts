import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { createStory, type Commit, type Game, type OutsideEvent, type StoryContent } from '../src/index.ts'
import type { RefWorld, WorldInput } from '../src/testing.ts'
import { contentOf, host, world } from './helper.ts'

const PEOPLE = `
{ id: group.guards, summary: Guards., name: Guards }
---
{ id: character.ann, summary: A guard., name: Ann, groups: [group.guards] }
---
{ id: character.bob, summary: A guard., name: Bob, groups: [group.guards] }
---
{ id: character.eve, summary: A stranger., name: Eve }
---
{ id: character.saint, summary: Cannot be killed., name: Saint, killable: false }
---
{ id: item.key, summary: The key., name: Key }
---
{ id: item.gem, summary: A gem., name: Gem, story: true }
---
{ id: state.count, summary: A number., owner: world, kind: number, range: [0, 9] }
---
{ id: state.alarm, summary: The alarm., owner: world }
---
{ id: place.crypt, summary: The crypt., name: Crypt }
`
class Play {
  readonly story
  game: Game<RefWorld>
  last: Commit<RefWorld>
  constructor(yaml: string, input: WorldInput = {}, content: StoryContent = contentOf(`${PEOPLE}---\n${yaml}`)) {
    this.story = createStory({ content, host })
    this.last = this.story.start(world({ here: ['character.ann', 'character.bob', 'character.eve', 'character.saint'], ...input }), { seed: 1 })
    this.game = this.last.game
  }
  tell(change: (w: RefWorld) => RefWorld, ...events: OutsideEvent[]): this {
    this.last = this.story.report(this.game, { world: change(this.game.world), events })
    this.game = this.last.game
    return this
  }
  report(...events: OutsideEvent[]): this {
    return this.tell((w) => w, ...events)
  }
  get(item: string, n = 1): this {
    return this.tell((w) => host.give(w, item, n))
  }
  lose(item: string, n = 1): this {
    return this.tell((w) => host.take(w, item, n))
  }
  quest(id: string) {
    return this.game.story.quests[id]
  }
  count(): unknown {
    return this.game.story.values['world']?.['state.count'] ?? 0
  }
}
const NOTHING = '{ id: state.unused, summary: Unused., owner: world }'

describe('a commit', () => {
  it('logs what was gained and lost since the last one, and nothing in between', () => {
    const p = new Play(NOTHING).get('item.key', 2)
    expect(p.last.events).toMatchObject([{ type: 'gained', item: 'item.key', count: 2, have: 2 }])
    p.tell((w) => host.take(host.give(w, 'item.gem', 1), 'item.gem', 1))
    expect(p.last.events).toEqual([])
    p.lose('item.key')
    expect(p.last.events).toMatchObject([{ type: 'lost', item: 'item.key', count: 1, have: 1 }])
  })
  it('counts the log on, and stamps entries with the time', () => {
    const p = new Play(NOTHING, { clock: 60 }).report({ type: 'entered', place: 'place.crypt' }, { type: 'entered', place: 'place.crypt' })
    expect(p.game.story.log.map((e) => [e.n, e.at])).toEqual([[1, 60], [2, 60]])
  })
  it('reports an event nobody declared instead of losing it silently', () => {
    expect(new Play(NOTHING).report({ type: 'entred' }).last.problems).toMatchObject([{ code: 'unknown-event' }])
  })
})

describe('reactions', () => {
  const COUNTING = '{ id: reaction.a, summary: Counts., when: { held: item.key }, effects: [{ change: state.count, by: 1 }] }'
  it('fire when their condition becomes true, and again only after it was false', () => {
    const p = new Play(COUNTING).get('item.key').get('item.key')
    expect(p.count()).toBe(1)
    p.lose('item.key', 2).get('item.key')
    expect(p.count()).toBe(2)
  })
  it('"once" means once in the whole game', () => {
    const p = new Play(COUNTING.replace('summary', 'once: true, summary')).get('item.key').lose('item.key').get('item.key')
    expect(p.count()).toBe(1)
  })
  it('"again" means every time it happens, as long as the rest is met', () => {
    const p = new Play('{ id: reaction.a, summary: Counts., again: true, when: { all: [{ happened: entered, with: { place: place.crypt } }, { held: item.key }] }, effects: [{ change: state.count, by: 1 }] }')
    const enter = (place = 'place.crypt') => p.report({ type: 'entered', place })
    enter()
    expect(p.count()).toBe(0)
    // The key alone is not enough: nobody has entered just now.
    p.get('item.key')
    expect(p.count()).toBe(0)
    enter()
    enter()
    enter('place.tower')
    expect(p.count()).toBe(2)
  })
  it('all see the same picture, and what they cause is seen in the next round', () => {
    const p = new Play(`
{ id: reaction.a, summary: First., when: { held: item.key }, effects: [{ set: state.alarm, to: true }] }
---
{ id: reaction.b, summary: Second., when: { state: state.alarm }, effects: [{ change: state.count, by: 5 }] }`).get('item.key')
    expect(p.count()).toBe(5)
    expect(p.last.events.filter((e) => e.type === 'reacted').map((e) => e['reaction'])).toEqual(['reaction.a', 'reaction.b'])
  })
  it('that chase each other stop and are reported', () => {
    const p = new Play(`
{ id: reaction.on, summary: On., when: { all: [{ held: item.key }, { state: state.alarm, is: false }] }, effects: [{ set: state.alarm, to: true }] }
---
{ id: reaction.off, summary: Off., when: { state: state.alarm }, effects: [{ set: state.alarm, to: false }] }`).get('item.key')
    expect(p.last.problems).toMatchObject([{ code: 'reaction-loop', id: 'reaction.on' }])
  })
  it('that disagree about a state are reported; the later one wins', () => {
    const p = new Play(`
{ id: reaction.a, summary: A., when: { held: item.key }, effects: [{ set: state.count, to: 1 }] }
---
{ id: reaction.b, summary: B., when: { held: item.key }, effects: [{ set: state.count, to: 2 }] }`).get('item.key')
    expect(p.count()).toBe(2)
    expect(p.last.problems).toMatchObject([{ code: 'conflict', severity: 'warning' }])
  })
})

const QUEST = `
id: quest.key
summary: Find the key and use it.
name: The Key
needs: [{ character: character.eve, because: Eve is dead. }]
stages:
  - id: search
    journal: Search.
    objectives:
      - { id: find, text: Find the key, done: { obtained: item.key } }
      - { id: ask, text: Ask around, optional: true, done: { state: state.count, at-least: 1 } }
  - id: open
    journal: Open.
    objectives: [{ id: unlock, text: Open the crypt, done: { happened: entered, with: { place: place.crypt } } }]
outcomes:
  - { id: opened, text: Well done., effects: [{ set: state.count, to: 7 }] }
lock-outs:
  - { id: too-late, when: { state: state.alarm }, because: The alarm went off., warned: true }
`
const started = (yaml = QUEST, input: WorldInput = {}) => {
  const p = new Play(`${yaml}---\n{ id: reaction.go, summary: Begins the quest., when: { happened: entered, with: { place: place.tower } }, effects: [{ quest: quest.key, do: start }] }\n---\n{ id: place.tower, summary: The tower., name: Tower }`, input)
  return p
}
const go = (p: Play) => p.report({ type: 'entered', place: 'place.tower' })

describe('quests', () => {
  it('go from stage to stage and end with an outcome and its effects', () => {
    const p = go(started())
    expect(p.quest('quest.key')).toMatchObject({ status: 'active', stage: 'search' })
    p.get('item.key')
    expect(p.quest('quest.key')).toMatchObject({ stage: 'open', objectives: { find: 'done', ask: 'passed' } })
    p.report({ type: 'entered', place: 'place.crypt' })
    expect(p.quest('quest.key')).toMatchObject({ status: 'completed', outcome: 'opened' })
    expect(p.count()).toBe(7)
  })
  it('count what was done before they began', () => {
    const p = go(started().get('item.key'))
    expect(p.quest('quest.key')).toMatchObject({ status: 'active', stage: 'open' })
  })
  it('can be finished before they were ever taken up', () => {
    expect(go(started().get('item.key').report({ type: 'entered', place: 'place.crypt' })).quest('quest.key')).toMatchObject({ status: 'completed' })
  })
  it('jump over a stage; what was left open there has passed', () => {
    const p = go(started()).report({ type: 'entered', place: 'place.crypt' })
    expect(p.quest('quest.key')).toMatchObject({ status: 'completed', objectives: { find: 'passed', unlock: 'done' } })
  })
  it('keep what is done, even if the item is gone', () => {
    const p = go(started()).get('item.key').lose('item.key')
    expect(p.quest('quest.key')).toMatchObject({ stage: 'open', objectives: { find: 'done' } })
  })
  it('check "must-hold" objectives anew', () => {
    const both = QUEST.replace('done: { obtained: item.key }', 'done: { held: item.key }, must-hold: true').replace('optional: true, ', '')
    const p = go(started(both)).get('item.key')
    expect(p.quest('quest.key')!.objectives).toEqual({ find: 'done' })
    p.lose('item.key')
    expect(p.quest('quest.key')!.objectives).toEqual({})
  })
  it('end with a reason when somebody they need dies, is gone or turns hostile', () => {
    for (const event of [{ is: 'dead' }, { is: 'departed' }]) {
      const p = go(started()).report({ type: 'fate', character: 'character.eve', ...event })
      expect(p.quest('quest.key')).toMatchObject({ status: 'failed', because: 'Eve is dead.' })
    }
    expect(go(started()).report({ type: 'attacked', character: 'character.eve', by: 'hero' }).quest('quest.key')?.status).toBe('failed')
  })
  it('go on when somebody they need is only unconscious', () => {
    expect(go(started()).report({ type: 'fate', character: 'character.eve', is: 'unconscious' }).quest('quest.key')?.status).toBe('active')
  })
  it('wait for peace with "even-if: [hostile]"', () => {
    const p = go(started(QUEST.replace('because: Eve is dead.', 'even-if: [hostile]'))).report({ type: 'attacked', character: 'character.eve', by: 'hero' })
    expect(p.quest('quest.key')?.status).toBe('active')
  })
  it('take the other way when there is one, also if somebody was gone before', () => {
    const other = QUEST.replace('because: Eve is dead.', 'otherwise: open')
    const p = go(started(other)).report({ type: 'fate', character: 'character.eve', is: 'dead' })
    expect(p.quest('quest.key')).toMatchObject({ status: 'active', stage: 'open', objectives: { find: 'passed' } })
    expect(go(started(other).report({ type: 'fate', character: 'character.eve', is: 'dead' })).quest('quest.key')).toMatchObject({ status: 'active', stage: 'open' })
  })
  it('that nobody took up are missed when they are locked out, and stay so', () => {
    const p = started().tell((w) => w)
    const next = p.story.report(p.game, { world: p.game.world, events: [], effects: [{ set: 'state.alarm', to: true }] })
    p.game = next.game
    expect(p.quest('quest.key')).toMatchObject({ status: 'missed', because: 'The alarm went off.' })
    expect(go(p).quest('quest.key')?.status).toBe('missed')
  })
  it('see success before failure', () => {
    const p = go(started()).get('item.key')
    p.game = p.story.report(p.game, { world: p.game.world, events: [{ type: 'entered', place: 'place.crypt' }], effects: [{ set: 'state.alarm', to: true }] }).game
    expect(p.quest('quest.key')?.status).toBe('completed')
  })
  it('branch', () => {
    const branching = `
id: quest.key
summary: Two ways.
name: Two ways
stages:
  - id: a
    objectives: [{ id: oa, text: A, done: { held: item.key } }]
    then: [{ stage: c, when: { state: state.count, at-least: 1 } }, { stage: b }]
  - id: b
    objectives: [{ id: ob, text: B, done: { held: item.gem } }]
    then: { outcome: by-b }
  - id: c
    objectives: [{ id: oc, text: C, done: { happened: entered, with: { place: place.crypt } } }]
    then: { outcome: by-c }
outcomes: [{ id: by-b }, { id: by-c, status: failed }]
`
    expect(go(started(branching)).get('item.key').quest('quest.key')?.stage).toBe('b')
    const p = go(started(branching))
    p.game = p.story.report(p.game, { world: p.game.world, events: [], effects: [{ change: 'state.count', by: 1 }] }).game
    expect(p.get('item.key').quest('quest.key')?.stage).toBe('c')
    expect(p.report({ type: 'entered', place: 'place.crypt' }).quest('quest.key')).toMatchObject({ status: 'failed', outcome: 'by-c' })
  })
  it('show in the journal what the player may know', () => {
    const hidden = QUEST.replace('text: Ask around', 'hidden: true, text: Ask around')
    const p = go(started(hidden))
    expect(p.story.journal(p.game)).toEqual([{ quest: 'quest.key', name: 'The Key', main: false, status: 'active', text: 'Search.', because: null, objectives: [{ id: 'find', text: 'Find the key', status: 'open', optional: false }] }])
    const placed = go(started(QUEST.replace('text: Ask around', 'where: character.ann, text: Ask around')))
    expect(placed.story.journal(placed.game)[0]!.objectives.map((o) => o.where)).toEqual([undefined, ['character.ann']])
    const later = go(started(QUEST.replace('text: Ask around', 'where: [character.ann, { at: well, when: { held: item.gem } }], text: Ask around').replace('text: Find the key', 'where: { at: cage, when: { held: item.gem } }, text: Find the key')))
    const ways = () => later.story.journal(later.game)[0]!.objectives.map((o) => o.where)
    expect(ways()).toEqual([undefined, ['character.ann']])
    later.get('item.gem')
    expect(ways()).toEqual([['cage'], ['character.ann', 'well']])
    const surprise = go(started(hidden.replace('name:', 'visibility: surprise\nname:')))
    expect(surprise.story.journal(surprise.game)).toEqual([])
    surprise.report({ type: 'entered', place: 'place.crypt' })
    expect(surprise.story.journal(surprise.game)).toMatchObject([{ status: 'completed', text: 'Well done.' }])
  })
  it('that were missed stay silent, unless the player knew them or the author wants it', () => {
    const missed = (yaml: string, known: boolean) => {
      const p = started(yaml)
      p.game = p.story.report(p.game, { world: p.game.world, events: [], effects: known ? [{ quest: 'quest.key', do: 'reveal' }] : [] }).game
      p.report({ type: 'fate', character: 'character.eve', is: 'dead' })
      return p.story.journal(p.game).map((q) => q.status)
    }
    expect(missed(QUEST, false)).toEqual([])
    expect(missed(QUEST, true)).toEqual(['missed'])
    expect(missed(QUEST.replace('name:', 'missed: all\nname:'), false)).toEqual(['missed'])
    expect(missed(QUEST.replace('name:', 'missed: none\nname:'), true)).toEqual([])
  })
})

describe('violence', () => {
  const hit = (character: string, by = 'hero'): OutsideEvent => ({ type: 'attacked', character, by })
  it('turns the victim and its witnessing friends hostile, and stages one fight', () => {
    const p = new Play(NOTHING).report(hit('character.ann'))
    expect(p.game.story.hostile).toEqual(['character.ann', 'character.bob'])
    expect(p.game.world.hostile).toEqual(['character.ann', 'character.bob'])
    expect(p.game.story.staged).toMatchObject([{ start: 'fight', with: { against: ['character.ann', 'character.bob'] } }])
    expect(p.report(hit('character.eve')).game.story.staged).toHaveLength(1)
  })
  it('that nobody saw has no consequences by itself, except for the victim', () => {
    const p = new Play(NOTHING).report({ ...hit('character.ann'), witnesses: [] })
    expect(p.game.story.hostile).toEqual(['character.ann'])
  })
  it('between others is none of our business', () => {
    expect(new Play(NOTHING).report(hit('character.ann', 'character.eve'), hit('hero', 'character.eve')).game.story.hostile).toEqual([])
  })
  it('aggro can be switched off, for all and for a group', () => {
    const off = contentOf(PEOPLE.replace('name: Guards', 'name: Guards, aggro: false'))
    expect(new Play('', {}, off).report(hit('character.ann')).game.story.hostile).toEqual(['character.ann'])
  })
  it('cannot kill whom the author protects: the world is told so, and they wake up again', () => {
    const p = new Play(NOTHING)
    expect(p.story.mayDie(p.game, 'character.saint')).toBe(false)
    p.tell((w) => ({ ...w, fates: { 'character.saint': 'dead' } }), { type: 'fate', character: 'character.saint', is: 'dead', by: 'hero' })
    expect(p.game.story.fates['character.saint']?.is).toBe('unconscious')
    expect(p.game.world.fates).toEqual({ 'character.saint': 'unconscious' })
    p.tell((w) => ({ ...w, clock: w.clock + 8 * 3600 - 1 }))
    expect(p.game.world.fates).toEqual({ 'character.saint': 'unconscious' })
    p.tell((w) => ({ ...w, clock: w.clock + 1 }))
    expect(p.game.world.fates).toEqual({})
    expect(p.game.story.fates).toEqual({})
  })
  it('story items stay: the game can ask, and a host that loses one is told', () => {
    const p = new Play(NOTHING).get('item.gem')
    expect([p.story.mayLose(p.game, 'item.gem'), p.story.mayLose(p.game, 'item.key')]).toEqual([false, true])
    expect(p.lose('item.gem').last.problems).toMatchObject([{ code: 'story-item-lost', id: 'item.gem' }])
    expect([p.story.isQuestItem('item.gem'), p.story.isQuestItem('item.key')]).toEqual([true, false])
    // Unless it was used for what it is there for, such as a key in its lock.
    const q = new Play(NOTHING).get('item.gem')
    const done = q.story.report(q.game, { world: q.story.host.take(q.game.world, 'item.gem', 1), events: [], spent: ['item.gem'] })
    expect(done.problems).toEqual([])
    expect(done.events).toMatchObject([{ type: 'lost', item: 'item.gem' }])
  })
})

describe('staged actions', () => {
  const fight = { type: 'attacked', character: 'character.ann', by: 'hero' }
  it('come one by one, and are over when the game reports the outcome', () => {
    const p = new Play(NOTHING).report(fight)
    const next = p.story.next(p.game)
    expect(next.action).toMatchObject({ start: 'fight' })
    p.game = next.game
    expect(p.story.next(p.game).action).toBeNull()
    p.report({ type: 'action', action: 'fight', outcome: 'won' })
    expect(p.game.story).toMatchObject({ running: null, staged: [] })
    expect(p.last.events).toMatchObject([{ type: 'action', action: 'fight', outcome: 'won' }])
  })
  it('that no longer make sense are dropped', () => {
    const p = new Play(NOTHING).report(fight, ...['character.ann', 'character.bob'].map((character) => ({ type: 'fate', character, is: 'dead' })))
    const next = p.story.next(p.game)
    expect(next.action).toBeNull()
    expect(next.game.story.staged).toEqual([])
  })
  it('refuse an outcome that does not exist', () => {
    expect(new Play(NOTHING).report({ type: 'action', action: 'fight', outcome: 'danced' }).last.problems).toMatchObject([{ code: 'unknown-outcome' }])
  })
})

describe('loading after an update of the content', () => {
  it('catches up quietly: nothing fires, nothing is staged, what is too late is marked', () => {
    const p = new Play(NOTHING).get('item.key')
    p.game = p.story.report(p.game, { world: p.game.world, events: [], effects: [{ set: 'state.alarm', to: true }] }).game
    const updated = createStory({ content: contentOf(`${PEOPLE}---\n${QUEST}---\n{ id: reaction.new, summary: New., when: { held: item.key }, effects: [{ change: state.count, by: 1 }, { start: fight, with: { against: character.ann } }] }`), host })
    const { game } = updated.load(p.story.save(p.game))
    expect(game.story.values).toEqual({ world: { 'state.alarm': true } })
    expect(game.story.staged).toEqual([])
    expect(game.story.quests['quest.key']?.status).toBe('missed')
    const after = updated.report(game, { world: game.world, events: [] })
    expect(after.events).toEqual([])
  })
})

describe('whatever happens', () => {
  const step = fc.constantFrom<(p: Play) => void>(
    (p) => p.get('item.key'), (p) => p.lose('item.key'), (p) => go(p), (p) => p.report({ type: 'entered', place: 'place.crypt' }),
    (p) => p.report({ type: 'attacked', character: 'character.ann', by: 'hero' }), (p) => p.report({ type: 'fate', character: 'character.eve', is: 'dead', by: 'hero' }),
    (p) => void (p.game = p.story.next(p.game).game), (p) => p.tell((w) => ({ ...w, clock: w.clock + 3600 })),
  )
  it('saving and loading at any point changes nothing, and the same steps give the same game', () => {
    fc.assert(fc.property(fc.array(step, { maxLength: 12 }), fc.nat(12), (steps, at) => {
      const [a, b] = [started(), started()]
      steps.forEach((s, i) => {
        s(a)
        if (i === at) b.game = b.story.load(b.story.save(b.game)).game
        s(b)
      })
      expect(b.game).toEqual(a.game)
    }), { numRuns: 60 })
  })
})
