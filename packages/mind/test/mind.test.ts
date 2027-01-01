// What a mind has to be able to do. The numbers behind a decision may change; that it is the right one may not.
import { describe, expect, it } from 'vitest'
import { seededDice } from '@fukuro/rules'
import { DIFFICULTIES } from '../src/index.ts'
import { openField } from '@fukuro/rules/testing'
import { arena, type Fighter } from './help.ts'

const bandit = (at: [number, number], more: Partial<Fighter> = {}): Fighter => ({ is: 'creature.orc', at, like: { kind: 'kind.humanoid', values: { courage: 0.3 } }, ...more })

describe('courage', () => {
  it('bandits run after two of them have fallen, wolves fight on', () => {
    const run = (is: string, like: object) => {
      const g = arena({ hero: { is: 'fighter:5', at: [5, 5] }, b1: { is, at: [7, 5], like }, b2: { is, at: [7, 6], like }, b3: { is, at: [9, 5], like }, b4: { is, at: [9, 7], like } })
      expect(g.turnOf('b3').ask('b3').said).toEqual([])
      g.hurt('b1', 99)
      g.hurt('b2', 99)
      return g.turnOf('b3').ask('b3')
    }
    const bandits = run('creature.orc', { kind: 'kind.humanoid', values: { courage: 0.3 } })
    expect(bandits.said).toMatchObject([{ what: 'flees' }])
    expect(['move', 'withdraw', 'escape']).toContain(bandits.command.type)
    expect(run('creature.wolf', {}).said).toEqual([])
  })
  it('whoever cannot get away begs, once; the player decides', () => {
    const corner = () => {
      const g = arena({ hero: { is: 'fighter:5', at: [1, 1] }, b1: bandit([0, 0]), b2: bandit([0, 1]) }, { map: { width: 3, height: 3, walls: ['2,0', '2,1', '2,2', '0,2', '1,2'], obstacles: [], difficult: [] } })
      g.board.edit((w) => { w.creature(g.ids['hero']!).controller = 'player' })
      g.hurt('b2', 99)
      g.turnOf('b1')
      return g
    }
    const g = corner()
    const { thought } = g.next('spare')
    expect(thought.command).toMatchObject({ type: 'beg', actor: g.ids['b1'], to: g.ids['hero'] })
    expect(g.board.state.encounter).toMatchObject({ winner: 'heroes', gone: [g.ids['b1']] })
    const hard = corner()
    hard.next('refuse')
    expect(hard.board.state.encounter!.winner).toBe(null)
    // It has no second try, and fights on.
    expect(hard.ask('b1').command.type).not.toBe('beg')
  })
  it('a leader speaks for everybody who wants to live', () => {
    const wall = { width: 4, height: 2, walls: [], obstacles: [], difficult: [] }
    const g = arena({ hero: { is: 'fighter:5', at: [1, 0] }, chief: bandit([0, 0], { group: 'gang', leads: true }), b2: bandit([0, 1], { group: 'gang' }), dog: { is: 'creature.wolf', at: [2, 1], group: 'gang' } }, { map: wall })
    g.hurt('chief', 9)
    g.hurt('b2', 99)
    g.board.edit((w) => { w.heal(g.ids['b2']!, 999, g.ids['b2']!) })
    g.turnOf('chief')
    g.minds.by[g.ids['chief']!]!.mood = 'cornered'
    const { command } = g.ask('chief')
    if (command.type === 'beg') expect(command.for).not.toContain(g.ids['dog'])
  })
})

describe('character', () => {
  const room = (like: Fighter['like']) => arena({ wizard: { is: 'wizard:5', at: [3, 10] }, fighter: { is: 'fighter:5', at: [8, 10] }, foe: { is: 'wizard:5', at: [16, 10], side: 'monsters', like: like! }, dead: { is: 'creature.zombie', at: [17, 12] } }).turnOf('foe')
  it('makes the same creature recognisably different', () => {
    const lich = room({ kind: 'kind.undead', traits: ['trait.caster', 'trait.cunning'] }).ask('foe')
    expect(lich.intention!.what.kind).toBe('cast')
    const zombie = room({ kind: 'kind.undead', traits: ['trait.mindless', 'trait.brute'], values: { cast: 0, hinder: 0, boost: 0, distance: 0 } }).ask('foe')
    expect(['go', 'charge', 'attack']).toContain(zombie.intention!.what.kind)
    // The nearest one, whoever that is.
    expect(zombie.intention!.what.target).toBe(room({}).ids['fighter'])
    // The lich always does what seems best to it, the trickster does something else each time.
    const choices = (temperature: number) => new Set(Array.from({ length: 12 }, (_, seed) => { const g = arena({ hero: { is: 'fighter:5', at: [8, 10] }, foe: { is: 'wizard:5', at: [16, 10], side: 'monsters', like: { traits: ['trait.caster'], values: { temperature } } } }).turnOf('foe'); g.minds.by = {}; g.minds.seed = seed * 97; return g.ask('foe').intention!.what.key }))
    expect(choices(0).size).toBe(1)
    expect(choices(1).size).toBeGreaterThan(2)
  })
  it('switches a stance on that makes the whole turn worth more, such as one more shot', () => {
    const g = arena({ hero: { is: 'wizard:5', at: [8, 10] }, foe: { is: 'ranger:5', at: [13, 10], side: 'monsters' } }).turnOf('foe')
    const done = Array.from({ length: 5 }, () => g.next().thought.command)
    expect(done).toContainEqual(expect.objectContaining({ type: 'use', action: 'action.rapid-shot' }))
    expect(done.filter((it) => it.type === 'full-attack')).toHaveLength(2)
  })
  it('a zombie walks on easy exactly as on normal', () => {
    const walk = (difficulty: (typeof DIFFICULTIES)[keyof typeof DIFFICULTIES]) => {
      const g = arena({ hero: { is: 'fighter:3', at: [3, 10] }, other: { is: 'rogue:3', at: [6, 4] }, zombie: { is: 'creature.zombie', at: [16, 10] } }, { difficulty })
      return Array.from({ length: 5 }, () => { g.turnOf('zombie'); return g.next().thought.command })
    }
    expect(walk(DIFFICULTIES.easy)).toEqual(walk(DIFFICULTIES.normal))
    expect(walk(DIFFICULTIES.hard)).toEqual(walk(DIFFICULTIES.normal))
  })
})

describe('learning', () => {
  const useless = (g: ReturnType<typeof arena>, target: string, by: string) => [{ type: 'damage', target: g.ids[target], source: g.ids[by], amount: 0, taken: 0, hp: 40, parts: [{ type: 'fire', rolled: 18, taken: 0, label: 'fire' }] }]
  it('after one fire that did nothing the lich takes something else', () => {
    const like = { kind: 'kind.undead', traits: ['trait.caster', 'trait.cunning'], values: { favourites: ['action.fireball'] } }
    const g = arena({ hero: { is: 'fighter:5', at: [3, 10] }, lich: { is: 'wizard:5', at: [16, 10], side: 'monsters', like } }).turnOf('lich')
    const before = g.ask('lich').intention!
    expect(before.what.key).toMatch(/fireball/)
    g.happens(useless(g, 'hero', 'lich'))
    const after = g.ask('lich')
    expect(after.intention!.what.key).not.toMatch(/fireball|burning/)
    expect(after.dropped?.what.key).toBe(before.what.key)
  })
  it('whoever talks passes it on aloud, wolves keep it to themselves', () => {
    const told = (is: string, like: object = {}) => {
      const g = arena({ hero: { is: 'fighter:5', at: [3, 10] }, a: { is, at: [9, 10], like }, b: { is, at: [9, 12], like } })
      // The second one is somewhere else and has not seen it.
      const mind = g.minds.by[g.ids['b']!]!
      g.board.edit((w) => { Object.assign(w.state.encounter!, { map: { ...w.state.encounter!.map, walls: Array.from({ length: 20 }, (_, y) => `10,${y}`) } }); w.state.encounter!.positions[g.ids['b']!] = { x: 12, y: 12, layer: 0 } })
      expect(mind.learned).toEqual({})
      const said = g.happens(useless(g, 'hero', 'a'))
      return { said, b: g.minds.by[g.ids['b']!]!.learned[g.ids['hero']!] ?? [] }
    }
    const bandits = told('creature.orc')
    expect(bandits.said).toMatchObject([{ what: 'lesson', about: 'fire' }])
    expect(bandits.b).toMatchObject([{ about: 'fire' }])
    expect(told('creature.wolf')).toEqual({ said: [], b: [] })
  })
  it('what never learned anything goes on with it', () => {
    const g = arena({ hero: { is: 'fighter:5', at: [3, 10] }, lich: { is: 'wizard:5', at: [16, 10], side: 'monsters', like: { traits: ['trait.caster'], values: { learning: 0, temperature: 0, favourites: ['action.fireball'] } } } }).turnOf('lich')
    g.happens(useless(g, 'hero', 'lich'))
    expect(g.ask('lich').intention!.what.key).toMatch(/fireball/)
  })
})

describe('a group', () => {
  it('strikes whom its leader names, and falls apart when the leader falls', () => {
    const like = { kind: 'kind.humanoid', values: { teamwork: 0.9, flees: false } }
    const g = arena({
      tank: { is: 'fighter:5', at: [4, 9] }, mage: { is: 'wizard:3', at: [4, 13] },
      chief: { is: 'creature.orc', at: [12, 11], group: 'gang', leads: true, like: { ...like, traits: ['trait.cunning'] } },
      a: { is: 'creature.orc', at: [11, 9], group: 'gang', like }, b: { is: 'creature.orc', at: [11, 13], group: 'gang', like },
    })
    const target = g.minds.groups['gang']!.target
    expect(g.minds.groups['gang']!.leader).toBe(g.ids['chief'])
    expect(target).not.toBe(null)
    expect(g.said).toContainEqual(expect.objectContaining({ who: g.ids['chief'], what: 'target', target }))
    const agreed = (name: string) => g.turnOf(name).ask(name).considered.some((c) => c.because.some((r) => r.why === 'as-agreed' && r.about === target))
    expect(agreed('a')).toBe(true)
    g.hurt('chief', 99)
    expect(g.minds.groups['gang']).toMatchObject({ leader: null, target: null })
    expect(g.said.at(-1)).toMatchObject({ what: 'leader-fell' })
    expect(agreed('a')).toBe(false)
  })
})

describe('no cheating', () => {
  const scene = () => arena({ hero: { is: 'fighter:5', at: [5, 10] }, mage: { is: 'wizard:5', at: [3, 8] }, orc: { is: 'creature.orc', at: [10, 10] }, foe: { is: 'wizard:5', at: [14, 10], side: 'monsters' } })
  it('what nobody can know changes nothing: hit points, dice, spells, what lies in a backpack', () => {
    for (const who of ['orc', 'foe']) {
      const g = scene().turnOf(who)
      const { hero, mage } = g.ids as Record<string, string>
      g.hurt('hero', 5)
      const { command, considered } = g.ask(who)
      const other = structuredClone(g.state)
      // Still "hurt", but only just, and tougher than anybody would think.
      Object.assign(other.creatures[hero!]!, { damage: 12, temporary: 3 })
      other.creatures[hero!]!.scores.con = 24
      other.dice = seededDice(4711)
      for (const book of Object.values(other.creatures[mage!]!.spellbooks)) { book.prepared = []; book.known = [] }
      for (const item of Object.values(other.items)) if (item.where.at === 'carried' && item.where.creature === hero) delete other.items[item.id]
      other.secrets = {}
      const again = g.ask(who, other)
      expect(again.command).toEqual(command)
      expect(again.considered).toEqual(considered)
    }
  })
  it('somebody unseen is where they were last', () => {
    const g = scene().turnOf('orc')
    const wall = Array.from({ length: 20 }, (_, y) => `8,${y}`)
    g.board.edit((w) => { Object.assign(w.state.encounter!, { map: { ...w.state.encounter!.map, walls: wall } }); w.touch() })
    const before = g.ask('orc').command
    const hidden = structuredClone(g.state)
    hidden.encounter!.positions[g.ids['mage']!] = { x: 0, y: 0, layer: 0 }
    expect(g.ask('orc', hidden).command).toEqual(before)
  })
})

describe('an intention', () => {
  const scene = () => arena({ hero: { is: 'fighter:5', at: [3, 10] }, rogue: { is: 'rogue:5', at: [3, 14] }, foe: { is: 'wizard:5', at: [16, 10], side: 'monsters', like: { traits: ['trait.caster', 'trait.cunning'] } }, ghost: { is: 'creature.shadow', at: [18, 10] } })
  it('can be read before anybody has acted, also of the fastest', () => {
    const g = scene()
    for (const name of ['foe', 'ghost']) expect(g.minds.by[g.ids[name]!]!.intention).toMatchObject({ what: { key: expect.any(String) }, because: expect.any(Array) })
  })
  it('holds as long as nothing happens', () => {
    const g = scene()
    const read = g.minds.by[g.ids['foe']!]!.intention!
    g.turnOf('hero').does({ type: 'end-turn', actor: g.ids['hero']! })
    const { thought } = g.turnOf('foe').next()
    expect(thought.dropped).toBe(null)
    expect(thought.intention!.what.key).toBe(read.what.key)
  })
  it('is crossed out, and says so, when its target falls', () => {
    const g = scene()
    const read = g.minds.by[g.ids['ghost']!]!.intention!
    const victim = Object.entries(g.ids).find(([, id]) => id === read.what.target)![0]
    g.hurt(victim, 200)
    const thought = g.turnOf('ghost').ask('ghost')
    expect(thought.dropped?.what.key).toBe(read.what.key)
    expect(thought.said).toContainEqual(expect.objectContaining({ what: 'changes-mind' }))
    expect(thought.intention!.what.target).not.toBe(read.what.target)
  })
  it('minds are plain data: a saved fight goes on the same way', () => {
    const [a, b] = [scene(), scene()]
    b.minds = JSON.parse(JSON.stringify(b.minds)) as typeof b.minds
    for (let i = 0; i < 6; i++) { expect(b.next().thought.command).toEqual(a.next().thought.command); b.minds = JSON.parse(JSON.stringify(b.minds)) as typeof b.minds }
  })
})
describe('the right weapon for it', () => {
  const inHand = (g: ReturnType<typeof arena>, name: string) => Object.values(g.state.items).find((it) => it.where.at === 'worn' && it.where.creature === g.ids[name] && it.where.slot === 'main-hand')?.base
  it('an archer takes the bow out of the bag, and shoots with it in the same turn', () => {
    const g = arena({ hero: { is: 'fighter:5', at: [3, 10] }, archer: { is: 'rogue:3', at: [16, 10], side: 'monsters', like: { traits: ['trait.archer'] } } })
    expect(inHand(g, 'archer')).toBe('item.short-sword')
    g.turnOf('archer')
    expect(g.next().thought.command).toMatchObject({ type: 'equip' })
    expect(inHand(g, 'archer')).toBe('item.shortbow')
    // The move action is gone, the standard action is not.
    const rest = [g.next(), g.next()].map((step) => step.thought.command)
    expect(rest).toContainEqual(expect.objectContaining({ type: 'attack', target: g.ids['hero'] }))
  })
  it('who likes it close walks up, and draws the sword again when somebody stands before them', () => {
    const g = arena({ hero: { is: 'fighter:5', at: [3, 10] }, thief: { is: 'rogue:3', at: [16, 10], side: 'monsters' } })
    expect(g.turnOf('thief').ask('thief').command.type).not.toBe('equip')
    const near = arena({ hero: { is: 'fighter:5', at: [15, 10] }, thief: { is: 'rogue:3', at: [16, 10], side: 'monsters' } })
    const item = (base: string) => Object.values(near.state.items).find((it) => it.base === base && 'creature' in it.where && it.where.creature === near.ids['thief'])!.id
    near.turnOf('thief').does({ type: 'equip', actor: near.ids['thief']!, item: item('item.shortbow'), slot: 'main-hand' })
    near.does({ type: 'end-turn', actor: near.ids['thief']! })
    near.turnOf('thief')
    expect(near.next().thought.command).toMatchObject({ type: 'equip', item: item('item.short-sword') })
  })
})

describe('one alarm for all', () => {
  // A wall right across, with a way through at the bottom. The far wolf neither sees nor hears anybody.
  const map = { ...openField(40, 12), walls: Array.from({ length: 11 }, (_, y) => `20,${y}`) }
  const start = (together: boolean) => arena({
    mira: { is: 'fighter:3', at: [3, 2] }, near: { is: 'creature.wolf', at: [6, 2], group: 'pack' }, far: { is: 'creature.wolf', at: [36, 2], group: 'pack' },
  }, { map, more: { groupOf: () => ({ key: 'pack', together }) } })
  it('whoever fights together knows where the enemy is, however far away they are', () => {
    const [told, alone] = [start(true), start(false)]
    for (const game of [told, alone]) game.plan()
    expect(told.minds.by[told.ids['far']!]!.known[told.ids['mira']!]).toMatchObject({ by: 'word', at: { x: 3, y: 2 } })
    expect(alone.minds.by[alone.ids['far']!]!.known[alone.ids['mira']!]?.at ?? null).toBeNull()
  })
})

describe('somebody harmless', () => {
  it('is left alone as long as anybody else is there', () => {
    const g = arena({ hero: { is: 'fighter:5', at: [12, 5] }, dog: { is: 'creature.wolf', at: [6, 5], side: 'heroes' }, orc: { is: 'creature.orc', at: [5, 5] } })
    expect(g.turnOf('orc').ask('orc').intention!.what.target).toBe(g.ids['dog'])
    g.board.edit((w) => { w.applyFeature(g.ids['dog']!, 'feature.lovable', { source: g.ids['dog']! }) })
    expect(g.ask('orc').intention!.what.target).toBe(g.ids['hero'])
    g.hurt('hero', 999)
    expect(g.ask('orc').intention!.what.target).toBe(g.ids['dog'])
  })
})
