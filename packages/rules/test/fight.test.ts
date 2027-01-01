import { describe, expect, it } from 'vitest'
import { checkBuild, needsOf, currentActor, defineActionHandler, defineHandler, equip, foreseenStrikes, fullAttack, giveItem, loadGame, moveBefore, optionsFor, saveGame, outcomeFor, space, spellbooks, takeImmediate, together, whoMayStrike, whyNot } from '../src/index.ts'
import { contentOf, openField, pack, Table } from '../src/testing.ts'
import { content, definitions, handlers, soldier, table } from './fixtures.ts'

describe('characters', () => {
  it('add up classes, abilities and equipment', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { classes: [{ id: 'class.soldier', level: 3, choices: { trick: ['feature.trick-a'] } }], equipment: [{ item: 'item.sword', enhancement: 1 }, { item: 'item.mail' }, { item: 'item.shield' }] }))
    expect(t.stat(mira, 'hp')).toBe(10 + 6 + 6 + 3 * 2 + 3)
    expect(t.stat(mira, 'ac')).toBe(10 + 5 + 2 + 1)
    expect(t.stat(mira, 'ac', { tags: ['touch'] })).toBe(11)
    expect(t.stat(mira, 'ac', { tags: ['flat-footed'] })).toBe(17)
    expect(t.stat(mira, 'save.fort')).toBe(3 + 2)
    expect(t.stat(mira, 'speed')).toBe(20)
    expect(t.stat(mira, 'initiative')).toBe(3)
  })
  it('change with archetypes, which may widen a choice', () => {
    const t = table()
    const spec = (archetypes: string[], picks: string[]) => soldier('Mira', { classes: [{ id: 'class.soldier', level: 2, archetypes, choices: { trick: picks } }] })
    const guard = t.hero(spec(['archetype.guard'], ['feature.trick-a', 'feature.trick-b']))
    expect(t.has(guard, 'feature.tough')).toBe(false)
    expect(t.has(guard, 'feature.wall')).toBe(true)
    expect(t.look((w) => checkBuild(w, guard))).toEqual([])
    const both = t.hero(spec(['archetype.guard', 'archetype.sentry'], ['feature.trick-a']))
    expect(t.look((w) => checkBuild(w, both))).toEqual(['Sentry and Guard both replace Tough.', 'Soldier: 1 of 2 picks made for "trick".'])
  })
  it('report prerequisites that are not met', () => {
    const t = table()
    const weak = t.hero(soldier('Weak', { scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, classes: [{ id: 'class.soldier', level: 1, choices: { trick: ['feature.trick-b'] } }] }))
    expect(t.look((w) => checkBuild(w, weak))).toEqual(['Trick B needs STR 15.'])
    expect(t.look((w) => needsOf(w, weak, 'feature.trick-b'))).toEqual([{ text: 'STR 15', met: false }])
  })
  it('put things in the way into the backpack', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { equipment: [{ item: 'item.sword' }, { item: 'item.shield' }] }))
    const spear = t.edit((w) => giveItem(w, mira, { item: 'item.spear' }))
    t.edit((w) => equip(w, mira, spear, 'main-hand'))
    expect(t.look((w) => w.worn(mira).map((i) => i.base))).toEqual(['item.spear'])
  })
  it('gain bonus spells from a high score', () => {
    const t = table()
    const vex = t.hero({ name: 'Vex', classes: [{ id: 'class.mage', level: 3 }], scores: { str: 10, dex: 10, con: 10, int: 18, wis: 10, cha: 10 } })
    expect(t.look((w) => spellbooks(w, vex)[0]!.slots)).toEqual([4, 3, 2])
  })
})

describe('attacks', () => {
  const duel = (distance = 1) => {
    const t = table()
    const mira = t.hero(soldier('Mira'))
    const brute = t.monster('creature.brute')
    t.fight({ [mira]: [5, 5], [brute]: [5 + distance, 5] }).turnOf(mira)
    return { t, mira, brute }
  }
  it('hit when the total reaches the AC, and explain themselves', () => {
    const { t, mira, brute } = duel()
    t.dice(7, 5).do({ type: 'attack', actor: mira, target: brute })
    const [attack] = t.happened('attack')
    expect(attack).toMatchObject({ natural: 7, bonus: 4, total: 11, ac: 11, outcome: 'hit' })
    expect(attack!.parts.filter((p) => p.value !== 0).map((p) => [p.label, p.value])).toEqual([['base attack', 1], ['strength', 3]])
    expect(t.hp(brute)).toBe(11 - 8)
  })
  it('miss below the AC and on a natural 1', () => {
    const { t, mira, brute } = duel()
    t.dice(6).do({ type: 'attack', actor: mira, target: brute })
    expect(t.happened('attack')[0]!.outcome).toBe('miss')
  })
  it('multiply dice and bonuses on a confirmed critical hit', () => {
    const { t, mira, brute } = duel()
    t.dice(19, 15, 4, 2).do({ type: 'attack', actor: mira, target: brute })
    expect(t.happened('attack')[0]).toMatchObject({ outcome: 'critical', confirm: { natural: 15, total: 19 } })
    expect(t.happened('damage')[0]!.amount).toBe(4 + 2 + 3 * 2)
    expect(t.has(brute, 'feature.dying')).toBe(true)
    expect(t.state.encounter!.winner).toBe('heroes')
  })
  it('need to be in reach, and cost the standard action', () => {
    const { t, mira, brute } = duel(3)
    expect(t.refused({ type: 'attack', actor: mira, target: brute })).toBe('out of reach')
    expect(t.refused({ type: 'attack', actor: brute, target: mira })).toBe("it is Mira's turn")
    const near = duel()
    near.t.dice(2).do({ type: 'attack', actor: near.mira, target: near.brute })
    expect(near.t.refused({ type: 'attack', actor: near.mira, target: near.brute })).toBe('the standard action is used')
  })
  it('gain +2 from flanking', () => {
    const t = table()
    const [a, b] = [t.hero(soldier('A')), t.hero(soldier('B'))]
    const brute = t.monster('creature.brute')
    t.fight({ [a]: [4, 5], [b]: [6, 5], [brute]: [5, 5] }).turnOf(a)
    t.dice(5, 1).do({ type: 'attack', actor: a, target: brute })
    expect(t.happened('attack')[0]!.parts.find((p) => p.label === 'flanking')?.value).toBe(2)
  })
  it('with a bow provoke, suffer in melee and lose range', () => {
    const t = table()
    const [archer, friend] = [t.hero(soldier('Archer', { equipment: [{ item: 'item.bow' }] })), t.hero(soldier('Friend'))]
    const brute = t.monster('creature.brute')
    t.fight({ [archer]: [0, 5], [friend]: [15, 5], [brute]: [14, 5] }).turnOf(archer)
    t.dice(10).do({ type: 'attack', actor: archer, target: brute })
    const labels = t.happened('attack')[0]!.parts.filter((p) => p.label === 'into melee' || p.label === 'range').map((p) => [p.label, p.value])
    expect(labels).toEqual([['range', -2], ['into melee', -4]])
  })
  describe('into melee', () => {
    const SPEAR = 'item.spear'
    /** An archer far away, a friend beside the brute or 10 feet from it, and what the shot has to suffer. */
    const shot = (at: [number, number], item: string | null, feature?: string, on: 'friend' | 'brute' = 'friend') => {
      const calm = contentOf(pack('calm', [...definitions, { id: 'feature.calm', name: 'Calm', kind: 'condition', rules: [{ rule: 'threatens', set: false }] },
        { id: 'feature.held', name: 'Held', kind: 'condition', rules: [{ rule: 'can-act', set: false }, { rule: 'helpless', set: true }] }], handlers))
      const t = new Table(calm)
      const [archer, friend] = [t.hero(soldier('Archer', { equipment: [{ item: 'item.bow' }] })), t.hero(soldier('Friend', { equipment: item ? [{ item }] : [] }))]
      const brute = t.monster('creature.brute')
      t.fight({ [archer]: [5, 5], [friend]: at, [brute]: [14, 5] })
      if (feature) t.edit((w) => { w.applyFeature(on === 'friend' ? friend : brute, feature, { source: brute }) })
      const suffers = () => {
        t.turnOf(archer).dice(10).do({ type: 'attack', actor: archer, target: brute })
        return t.happened('attack').find((e) => e.attacker === archer)!.parts.find((p) => p.label === 'into melee')?.value ?? 0
      }
      const strikes = (who: string, whom: string) => {
        t.edit((w) => { w.creature(whom).damage = 0 })
        t.turnOf(who).dice(2, 1).do({ type: 'attack', actor: who, target: whom })
        t.edit((w) => { w.creature(whom).damage = 0 })
      }
      return { t, friend, brute, suffers, strikes }
    }
    it('counts if either of the two threatens the other', () => {
      expect(shot([15, 5], 'item.sword').suffers()).toBe(-4)
      expect(shot([15, 5], null).suffers(), 'bare fists').toBe(-4)
      expect(shot([15, 5], 'item.sword', 'feature.calm').suffers(), 'only the enemy threatens').toBe(-4)
      expect(shot([15, 5], 'item.sword', 'feature.calm', 'brute').suffers(), 'only the friend threatens').toBe(-4)
      expect(shot([15, 5], null, 'feature.calm', 'brute').suffers(), 'neither').toBe(0)
    })
    it('does not count if the friend is 10 feet away', () => expect(shot([16, 5], SPEAR).suffers()).toBe(0))
    it('does not count with somebody helpless, unless they are being attacked', () => {
      const held = shot([15, 5], 'item.sword', 'feature.held', 'brute')
      expect(held.suffers()).toBe(0)
      held.strikes(held.friend, held.brute)
      expect(held.suffers()).toBe(-4)
      const down = shot([15, 5], 'item.sword', 'feature.held')
      expect(down.suffers()).toBe(0)
      down.strikes(down.brute, down.friend)
      expect(down.suffers()).toBe(-4)
      // In their next turn they do something else.
      down.t.turnOf(down.brute)
      expect(down.suffers()).toBe(0)
    })
  })
  it('in melee with a weapon provoke nothing, those with a bow or bare fists do', () => {
    for (const [item, struck] of [['item.sword', 0], ['item.bow', 1], [null, 1]] as const) {
      const t = table()
      const mira = t.hero(soldier('Mira', { equipment: item ? [{ item }] : [] }))
      const brute = t.monster('creature.brute')
      t.fight({ [mira]: [5, 5], [brute]: [6, 5] }).turnOf(mira)
      t.dice(2, 2, 2).do({ type: 'attack', actor: mira, target: brute }, 'yes')
      expect(t.happened('attack').filter((e) => e.opportunity), String(item)).toHaveLength(struck)
    }
  })
  it('can be asked beforehand who would strike because of them, and nothing happens', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { equipment: [{ item: 'item.bow' }] }))
    const [near, far] = [t.monster('creature.brute'), t.monster('creature.brute')]
    t.fight({ [mira]: [5, 5], [near]: [6, 5], [far]: [14, 5] }).turnOf(mira)
    const before = structuredClone(t.state)
    const walk = { type: 'move' as const, actor: mira, path: [{ x: 4, y: 5, layer: 0 }, { x: 3, y: 5, layer: 0 }] }
    expect(whoMayStrike(t.state, [{ type: 'attack', actor: mira, target: far }], content)).toEqual([near])
    expect(whoMayStrike(t.state, [walk], content)).toEqual([near])
    // One square is a step, and from there nobody can reach the archer.
    expect(whoMayStrike(t.state, [{ type: 'step', actor: mira, to: { x: 4, y: 5, layer: 0 } }, { type: 'attack', actor: mira, target: far }], content)).toEqual([])
    expect(whoMayStrike(t.state, [walk, { type: 'attack', actor: mira, target: far }], content)).toEqual([near])
    expect(t.state).toEqual(before)
  })
  it('can be asked beforehand where on the way they come, and how likely they hit', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { equipment: [{ item: 'item.bow' }] }))
    const [near, far] = [t.monster('creature.brute'), t.monster('creature.brute')]
    t.fight({ [mira]: [3, 5], [near]: [6, 6], [far]: [14, 5] }).turnOf(mira)
    const way = [4, 5, 6, 7, 8].map((x) => ({ x, y: 5, layer: 0 }))
    const strikes = foreseenStrikes(t.state, [{ type: 'move', actor: mira, path: way }], content)
    // The first square beside the brute that Mira leaves is the one at 5.
    expect(strikes).toEqual([{ who: near, at: { x: 5, y: 5, layer: 0 }, chance: expect.any(Number), reason: 'moving' }])
    // It is the chance of the blow that really comes.
    t.dice(10, 1).do({ type: 'move', actor: mira, path: way }, 'yes')
    const blow = t.happened('attack').find((e) => e.opportunity)!
    const least = Math.min(20, Math.max(2, blow.ac - blow.bonus))
    expect(strikes[0]!.chance).toBe((21 - least) * 5)
  })
  it('come once from each enemy, if they have no more of them, though there is more than one chance', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { equipment: [{ item: 'item.bow' }] }))
    const near = t.monster('creature.brute')
    t.fight({ [mira]: [5, 5], [near]: [6, 5] }).turnOf(mira)
    // Away from it and back beside it, where the shot would be the second chance.
    const walk = { type: 'move' as const, actor: mira, path: [{ x: 5, y: 4, layer: 0 }, { x: 6, y: 4, layer: 0 }] }
    expect(foreseenStrikes(t.state, [walk, { type: 'attack', actor: mira, target: near }], content)).toMatchObject([{ who: near, at: { x: 5, y: 5 }, reason: 'moving' }])
  })
  it('of a full attack come one by one, and the second one uses up the move action', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { classes: [{ id: 'class.soldier', level: 6, choices: {} }], equipment: [{ item: 'item.sword' }, { item: 'item.dagger', slot: 'off-hand' }] }))
    const giant = t.monster('creature.giant')
    t.fight({ [mira]: [5, 5], [giant]: [6, 5] }).turnOf(mira)
    t.dice(10, 1).do({ type: 'full-attack', actor: mira, target: giant, style: ['two-weapon'] })
    expect(t.happened('attack')[0]!.parts.find((p) => p.label === 'two weapons')?.value).toBe(-4)
    expect(t.state.encounter!.turns[mira]!.attacks.map((a) => [a.label, a.penalty])).toEqual([['attack 2', -9], ['off hand', -8]])
    expect(whyNot(t.state, { type: 'move', actor: mira, path: [{ x: 4, y: 5, layer: 0 }, { x: 3, y: 5, layer: 0 }] }, t.content)).toBeNull()
    t.dice(1).do({ type: 'full-attack', actor: mira, target: giant })
    expect(whyNot(t.state, { type: 'move', actor: mira, path: [{ x: 4, y: 5, layer: 0 }, { x: 3, y: 5, layer: 0 }] }, t.content)).toBe('too far')
  })
})

describe('movement', () => {
  it('counts every second diagonal double and goes around walls', () => {
    const t = table()
    const mira = t.hero(soldier('Mira'))
    const brute = t.monster('creature.brute')
    const map = { ...openField(), walls: ['6,4', '6,5', '6,6'] }
    t.fight({ [mira]: [5, 5], [brute]: [15, 15] }, map).turnOf(mira)
    const reached = t.look((w) => space.reachable(w, mira, 60))
    expect(reached.get('3,3')!.cost).toBe(15)
    expect(reached.get('7,5')!.cost).toBe(30)
    expect(reached.has('6,5')).toBe(false)
  })
  it('out of a threatened square offers one attack of opportunity', () => {
    const t = table()
    const mira = t.hero(soldier('Mira'))
    const brute = t.monster('creature.brute')
    t.fight({ [mira]: [5, 5], [brute]: [6, 5] }).turnOf(mira)
    const path = [{ x: 5, y: 6, layer: 0 }, { x: 5, y: 7, layer: 0 }]
    t.dice(15, 3).do({ type: 'move', actor: mira, path }, 'yes')
    expect(t.happened('attack')).toHaveLength(1)
    expect(t.happened('attack')[0]).toMatchObject({ attacker: brute, opportunity: true })
    expect(t.state.encounter!.positions[mira]).toMatchObject({ x: 5, y: 7 })
  })
  it('by a 5-foot step does not provoke, but excludes other movement', () => {
    const t = table()
    const mira = t.hero(soldier('Mira'))
    const brute = t.monster('creature.brute')
    t.fight({ [mira]: [5, 5], [brute]: [6, 5] }).turnOf(mira)
    t.do({ type: 'step', actor: mira, to: { x: 4, y: 5, layer: 0 } })
    expect(t.happened('attack')).toHaveLength(0)
    expect(t.refused({ type: 'move', actor: mira, path: [{ x: 3, y: 5, layer: 0 }] })).toBe('has already taken a 5-foot step')
  })
  describe('of one square and nothing else', () => {
    const at = (x: number, y: number) => ({ x, y, layer: 0 })
    const beside = (map = openField()) => {
      const t = table()
      const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
      t.fight({ [mira]: [5, 5], [brute]: [6, 5] }, map).turnOf(mira)
      const go = (...path: [number, number][]) => ({ type: 'move' as const, actor: mira, path: path.map(([x, y]) => at(x, y)) })
      return { t, mira, brute, go, turn: () => t.state.encounter!.turns[mira]!, moves: () => t.look((w) => optionsFor(w, mira)).moves }
    }
    it('is a 5-foot step: no action, nobody strikes, and a full attack is still possible', () => {
      const { t, mira, brute, go, turn } = beside()
      t.do(go([5, 6]))
      expect(t.happened('attack')).toHaveLength(0)
      expect(t.happened('moved')).toMatchObject([{ kind: 'step' }])
      expect(turn()).toMatchObject({ standard: 1, move: 1, stepped: true, moved: false })
      expect(whyNot(t.state, { type: 'full-attack', actor: mira, target: brute }, t.content)).toBeNull()
    })
    it('is none for whoever lies on the ground: they crawl 5 feet with a move action, and that provokes', () => {
      const { t, mira, go, turn, moves } = beside()
      t.edit((w) => { w.applyFeature(mira, 'feature.prone', { source: mira }) })
      expect(moves().filter((m) => m.actions < 1)).toEqual([])
      expect(whyNot(t.state, go([4, 5], [3, 5], [2, 5]), t.content)).not.toBeNull()
      t.dice(1).do(go([4, 5]), 'yes')
      expect(t.happened('attack')).toMatchObject([{ opportunity: true }])
      expect(turn()).toMatchObject({ standard: 1, move: 0, stepped: false })
    })
    it('goes to all eight squares, and says so before', () => {
      const { t, moves, go } = beside()
      const free = moves().filter((m) => m.actions === 0)
      expect(free.map((m) => `${m.at.x},${m.at.y}`).sort()).toEqual(['4,4', '4,5', '4,6', '5,4', '5,6', '6,4', '6,6'])
      expect(free.every((m) => !m.provokes)).toBe(true)
      t.do(go([4, 4]))
      expect(t.happened('attack')).toHaveLength(0)
    })
    it('is possible after a full attack too', () => {
      const { t, go, turn, moves } = beside()
      Object.assign(turn(), { standard: 0, move: 0 })
      expect(moves().every((m) => m.actions === 0 && m.path.length === 1)).toBe(true)
      expect(moves()).toHaveLength(7)
      t.do(go([5, 6]))
      expect(t.happened('moved')).toMatchObject([{ kind: 'step' }])
    })
    it('is an ordinary walk in difficult terrain', () => {
      const { t, go, turn, moves } = beside({ ...openField(), difficult: ['5,6'] })
      expect(moves().find((m) => m.at.x === 5 && m.at.y === 6)).toMatchObject({ actions: 1, provokes: true })
      t.dice(2).do(go([5, 6]), 'yes')
      expect(t.happened('attack')).toMatchObject([{ opportunity: true }])
      expect(turn()).toMatchObject({ move: 0, moved: true, stepped: false })
    })
    it('is an ordinary walk for whoever has walked already', () => {
      const { t, go, turn } = beside()
      t.dice(2).do(go([4, 5], [3, 5]), 'yes')
      t.do(go([2, 5]))
      expect(turn()).toMatchObject({ standard: 0, move: 0, moved: true, stepped: false })
    })
    it('ends the movement of whoever has got away from a blow by it', () => {
      const { t, go, moves } = beside()
      t.do(go([4, 5]))
      expect(moves()).toEqual([])
      expect(t.refused(go([3, 5]))).toBe('has already taken a 5-foot step')
    })
  })
  describe('of one square where nobody could have struck', () => {
    const start = () => {
      const t = table()
      const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
      t.fight({ [mira]: [5, 5], [brute]: [15, 15] }).turnOf(mira)
      const go = (...path: [number, number][]) => ({ type: 'move' as const, actor: mira, path: path.map(([x, y]) => ({ x, y, layer: 0 })) })
      return { t, mira, go, turn: () => t.state.encounter!.turns[mira]!, to: (x: number, y: number) => t.look((w) => optionsFor(w, mira)).moves.find((m) => m.at.x === x && m.at.y === y) }
    }
    it('can go on, and was then the first 5 feet of the walk', () => {
      const { t, go, turn, to } = start()
      t.do(go([6, 5]))
      expect(turn()).toMatchObject({ standard: 1, move: 1 })
      expect([to(11, 5)?.actions, to(12, 5)?.actions]).toEqual([1, 2])
      t.do(go([7, 5], [8, 5], [9, 5], [10, 5], [11, 5]))
      expect(turn()).toMatchObject({ standard: 1, move: 0, moved: true, stepped: false })
      expect(t.refused({ type: 'step', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature, to: { x: 12, y: 5, layer: 0 } })).toBe('has already moved')
    })
    it('counts a diagonal of the step for the next one', () => {
      const { t, go, to } = start()
      t.do(go([6, 6]))
      expect(to(7, 7)?.cost).toBe(10)
    })
    it('cannot go on once something else was done', () => {
      const { t, mira, go } = start()
      t.do(go([6, 5]))
      t.do({ type: 'total-defense', actor: mira })
      expect(t.refused(go([7, 5]))).toBe('has already taken a 5-foot step')
    })
  })
  it('charges in a straight line for +2 to hit and -2 to AC', () => {
    const t = table()
    const mira = t.hero(soldier('Mira'))
    const brute = t.monster('creature.brute')
    t.fight({ [mira]: [2, 5], [brute]: [10, 5] }).turnOf(mira)
    t.dice(10, 4).do({ type: 'charge', actor: mira, target: brute })
    expect(t.happened('attack')[0]!.bonus).toBe(6)
    expect(t.stat(mira, 'ac')).toBe(9)
  })
  it('charges with a single action too, but only as far as the speed', () => {
    const surprise = (x: number) => {
      const t = table()
      const mira = t.hero(soldier('Mira'))
      const brute = t.monster('creature.brute')
      t.fight({ [mira]: [2, 5], [brute]: [x, 5] }, undefined, [brute]).turnOf(mira)
      return { t, mira, brute, charge: { type: 'charge', actor: mira, target: brute } as const }
    }
    const speed = (({ t, mira }) => t.stat(mira, 'speed'))(surprise(5))
    const near = surprise(2 + speed / 5 + 1)
    expect(near.t.state.encounter!.surprise).toBe(true)
    near.t.dice(10, 4).do(near.charge)
    expect(near.t.happened('attack')).toHaveLength(1)
    const far = surprise(2 + speed / 5 + 2)
    expect(far.t.refused(far.charge)).toMatch(/straight line/)
  })
  it('does not charge with what is left of a whole turn', () => {
    const t = table()
    const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
    t.fight({ [mira]: [2, 5], [brute]: [8, 5] }).turnOf(mira)
    t.do({ type: 'move', actor: mira, path: [{ x: 3, y: 5, layer: 0 }, { x: 4, y: 5, layer: 0 }] })
    expect(t.refused({ type: 'charge', actor: mira, target: brute })).toBe('needs a whole turn')
  })
  it('charges as far as the speed in every round with a single action, and not after a move', () => {
    const start = (x: number) => {
      const t = table()
      const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
      t.fight({ [mira]: [2, 5], [brute]: [x, 5] }).turnOf(mira)
      const slow = () => t.edit((w) => { w.applyFeature(mira, 'feature.disabled', { source: mira }) })
      return { t, mira, slow, charge: { type: 'charge', actor: mira, target: brute } as const }
    }
    const far = start(12)
    expect(whyNot(far.t.state, far.charge, far.t.content)).toBeNull()
    far.slow()
    expect(far.t.refused(far.charge)).toMatch(/straight line/)
    const near = start(6)
    near.slow()
    expect(whyNot(near.t.state, near.charge, near.t.content)).toBeNull()
    const moved = start(8)
    moved.t.do({ type: 'move', actor: moved.mira, path: [{ x: 3, y: 5, layer: 0 }, { x: 4, y: 5, layer: 0 }] })
    moved.slow()
    expect(moved.t.refused(moved.charge)).toBe('has already moved')
  })
  it('lets large creatures reach further, and spears not next to the wielder', () => {
    const t = table()
    const mira = t.hero(soldier('Mira', { equipment: [{ item: 'item.spear' }] }))
    const giant = t.monster('creature.giant')
    t.fight({ [mira]: [5, 5], [giant]: [6, 5] }).turnOf(mira)
    expect(t.refused({ type: 'attack', actor: mira, target: giant })).toBe('too close for this weapon')
    const far = table()
    const [m, g] = [far.hero(soldier('Mira', { equipment: [{ item: 'item.spear' }] })), far.monster('creature.giant')]
    far.fight({ [g]: [6, 5], [m]: [4, 5] }).turnOf(g)
    expect(whyNot(far.state, { type: 'attack', actor: g, target: m }, far.content)).toBeNull()
  })
})

describe('areas and lines', () => {
  it('counts 44 squares for a radius of 20 feet', () => expect(space.burst(openField(), { x: 10, y: 10, layer: 0 }, 20)).toHaveLength(44))
  it('counts 12 squares for a radius of 10 feet and 4 for 5 feet', () => {
    expect(space.burst(openField(), { x: 10, y: 10, layer: 0 }, 10)).toHaveLength(12)
    expect(space.burst(openField(), { x: 10, y: 10, layer: 0 }, 5)).toHaveLength(4)
  })
  it('does not reach through walls', () => {
    const map = { ...openField(), walls: Array.from({ length: 20 }, (_, y) => `12,${y}`) }
    expect(space.burst(map, { x: 10, y: 10, layer: 0 }, 20).every((p) => p.x < 12)).toBe(true)
  })
  it('gives cover behind a corner and nothing behind a wall', () => {
    const p = (x: number, y: number) => [{ x, y, layer: 0 }]
    const walls = (...list: string[]) => ({ ...openField(), walls: list })
    expect(space.coverBetween(walls(), p(0, 0), p(4, 0))).toBe(0)
    expect(space.coverBetween(walls('2,0'), p(0, 0), p(4, 0))).toBe(1)
    expect(space.coverBetween(walls('2,-2', '2,-1', '2,0', '2,1', '2,2'), p(0, 0), p(4, 0))).toBe(2)
  })
})

describe('damage and dying', () => {
  it('reduces, resists and ignores', () => {
    const t = table()
    const bones = t.monster('creature.bones')
    const hit = (type: 'slashing' | 'bludgeoning', amount: number) => t.edit((w) => w.damage({ target: bones, source: bones, parts: [{ amount, type, label: 'test' }] }))
    expect(hit('slashing', 6)).toBe(1)
    expect(hit('bludgeoning', 3)).toBe(3)
    expect(t.state.creatures[bones]!.dead).toBe(true)
  })
  it('what one creature suffers from heals another, and everybody can know it before', () => {
    const t = table()
    const [mira, brute, bones] = [t.hero(soldier('Mira')), t.monster('creature.brute'), t.monster('creature.bones')]
    t.edit((w) => { w.applyFeature(brute, 'feature.stoked', { source: brute }); w.applyFeature(bones, 'feature.unliving', { source: bones }) })
    const outcome = (action: string, target: string) => t.look((w) => outcomeFor(w, mira, w.content.action(action), target))
    expect(outcome('action.blast', mira)).toEqual({ does: 'harms', why: null })
    expect(outcome('action.blast', brute)).toEqual({ does: 'helps', why: 'fire' })
    expect(outcome('action.mend', mira)).toEqual({ does: 'helps', why: null })
    expect(outcome('action.mend', bones)).toEqual({ does: 'harms', why: 'positive' })
    expect(outcome('action.scare', brute)).toEqual({ does: 'harms', why: null })
    t.edit((w) => w.applyFeature(brute, 'feature.brave', { source: brute }))
    expect(outcome('action.scare', brute)).toEqual({ does: 'nothing', why: 'fear' })
    // One hit point for every three points of fire.
    const hurt = (type: 'fire' | 'slashing', amount: number) => t.edit((w) => w.damage({ target: brute, source: mira, parts: [{ amount, type, label: 'test' }] }))
    const full = t.hp(brute)
    hurt('slashing', 5)
    expect(hurt('fire', 7)).toBe(0)
    expect(t.hp(brute)).toBe(full - 5 + 2)
  })
  it('makes heroes bleed until they are stable, and healing wakes them', () => {
    const t = table()
    const [mira, friend] = [t.hero(soldier('Mira')), t.hero(soldier('Friend'))]
    const brute = t.monster('creature.brute')
    t.fight({ [friend]: [1, 1], [mira]: [5, 5], [brute]: [15, 5] }).turnOf(friend)
    t.edit((w) => w.damage({ target: mira, source: brute, parts: [{ amount: 15, type: 'fire', label: 'test' }] }))
    expect(t.has(mira, 'feature.dying')).toBe(true)
    t.dice(2).do({ type: 'end-turn', actor: friend })
    expect(t.hp(mira)).toBe(-4)
    expect(t.state.encounter!.order[t.state.encounter!.current]!.creature).toBe(brute)
    t.edit((w) => w.heal(mira, 10, friend))
    expect(t.has(mira, 'feature.dying')).toBe(false)
  })
})

describe('spells', () => {
  const mage = (t: ReturnType<typeof table>, prepared: [string, number][]) =>
    t.hero({ name: 'Vex', classes: [{ id: 'class.mage', level: 5 }], scores: { str: 10, dex: 14, con: 12, int: 18, wis: 10, cha: 10 }, spells: { 'class.mage': { prepared: prepared.map(([spell, level]) => ({ spell, level })) } } })
  it('hit everyone in the area, with half damage after a save', () => {
    const t = table()
    const vex = mage(t, [['action.blast', 3]])
    const [a, b] = [t.monster('creature.giant'), t.monster('creature.giant')]
    t.fight({ [vex]: [1, 1], [a]: [10, 10], [b]: [12, 10] }).turnOf(vex)
    t.dice(6, 6, 6, 1, 1, 20, 2).do({ type: 'cast', actor: vex, book: 'class.mage', spell: 'action.blast', level: 3, at: { x: 12, y: 11, layer: 0 } })
    expect(t.happened('damage').map((d) => d.amount)).toEqual([10, 20])
    expect(t.refused({ type: 'cast', actor: vex, book: 'class.mage', spell: 'action.blast', level: 3, at: { x: 12, y: 11, layer: 0 } })).toBe('no such spell left today')
  })
  it('apply effects for a while, unless the target is immune', () => {
    const t = table()
    const vex = mage(t, [['action.scare', 1], ['action.scare', 1]])
    const brute = t.monster('creature.brute')
    t.fight({ [vex]: [1, 1], [brute]: [5, 1] }).turnOf(vex)
    t.dice(2).do({ type: 'cast', actor: vex, book: 'class.mage', spell: 'action.scare', level: 1, targets: [brute] })
    expect(t.happened('save')[0]).toMatchObject({ dc: 15, success: false })
    expect(t.stat(brute, 'attack')).toBe(1)
    for (let i = 0; i < 5; i++) {
      expect(t.has(brute, 'feature.shaky')).toBe(true)
      t.do({ type: 'end-turn', actor: vex })
      t.do({ type: 'end-turn', actor: brute })
    }
    expect(t.has(brute, 'feature.shaky')).toBe(false)
    t.edit((w) => w.applyFeature(brute, 'feature.brave', { source: brute }))
    t.dice(2).do({ type: 'cast', actor: vex, book: 'class.mage', spell: 'action.scare', level: 1, targets: [brute] })
    expect(t.happened('immune')).toHaveLength(1)
  })
  it('are lost when the caster is hit and fails to concentrate', () => {
    const t = table()
    const vex = mage(t, [['action.bolt', 1], ['action.bolt', 1]])
    const brute = t.monster('creature.brute')
    t.fight({ [vex]: [5, 5], [brute]: [6, 5] }).turnOf(vex)
    t.dice(15, 4, 5).do({ type: 'cast', actor: vex, book: 'class.mage', spell: 'action.bolt', level: 1, targets: [brute] }, 'yes')
    expect(t.happened('check')[0]).toMatchObject({ check: 'concentration', dc: 10 + 6 + 1, total: 14, success: false })
    expect(t.happened('cast')).toHaveLength(0)
    t.turnOf(vex).dice(10, 1, 2, 3).do({ type: 'cast', actor: vex, book: 'class.mage', spell: 'action.bolt', level: 1, targets: [brute], defensive: true })
    expect(t.happened('damage').map((d) => d.amount)).toEqual([2, 3, 4])
  })
})

describe('features', () => {
  it('remember things: a hungry blade grows with kills, survives changing hands, and calms down overnight', () => {
    const t = table()
    const [mira, friend] = [t.hero(soldier('Mira', { equipment: [{ item: 'item.sword', properties: ['feature.hungry'] }] })), t.hero(soldier('Friend', { equipment: [] }))]
    const [a, b] = [t.monster('creature.brute'), t.monster('creature.brute')]
    t.fight({ [mira]: [5, 5], [friend]: [0, 0], [a]: [6, 5], [b]: [5, 6] }).turnOf(mira)
    t.edit((w) => w.damage({ target: a, source: b, parts: [{ amount: 5, type: 'fire', label: 'x' }] }))
    t.dice(18, 8).do({ type: 'attack', actor: mira, target: a })
    const sword = Object.values(t.state.items).find((i) => i.where.at === 'worn' && i.where.creature === mira)!.id
    const kills = () => Object.values(t.state.instances).find((i) => i.bearer.id === sword)!.state['kills']
    expect(kills()).toBe(1)
    expect(t.stat(mira, 'damage.weapon', { weapon: sword, strength: 1 })).toBe(5)
    t.edit((w) => { w.itemState(sword).where = { at: 'worn', creature: friend, slot: 'main-hand' }; w.touch() })
    expect(t.stat(friend, 'damage.weapon', { weapon: sword, strength: 1 })).toBe(5)
    t.edit((w) => { w.itemState(sword).where = { at: 'carried', creature: friend }; w.state.encounter = null; w.touch() })
    t.do({ type: 'rest', creatures: [friend] })
    expect(kills()).toBe(0)
  })
  it('reach others through auras, calculated for the source', () => {
    const t = table()
    const [mira, friend] = [t.hero(soldier('Mira', { feats: ['feature.banner'] })), t.hero(soldier('Friend'))]
    const brute = t.monster('creature.brute')
    t.fight({ [mira]: [5, 5], [friend]: [7, 5], [brute]: [15, 5] })
    expect(t.stat(friend, 'attack')).toBe(4 + 2)
    expect(t.stat(mira, 'attack')).toBe(4)
    t.edit((w) => { w.state.encounter!.positions[friend] = { x: 9, y: 5, layer: 0 }; w.touch() })
    expect(t.stat(friend, 'attack')).toBe(4)
  })
  it('that trigger each other without end stop with a readable error', () => {
    const t = table()
    const giant = t.monster('creature.giant')
    t.edit((w) => w.applyFeature(giant, 'feature.echo', { source: giant }))
    t.edit((w) => { w.creature(giant).damage = -500 })
    expect(() => t.edit((w) => w.damage({ target: giant, source: giant, parts: [{ amount: 1, type: 'fire', label: 'x' }] }))).toThrow(/keep triggering each other: Echo/)
  })
  it('take effect in surprise rounds only for those who are aware', () => {
    const t = table()
    const mira = t.hero(soldier('Mira'))
    const brute = t.monster('creature.brute')
    t.fight({ [mira]: [5, 5], [brute]: [6, 5] }, openField(), [brute])
    expect(t.state.encounter).toMatchObject({ surprise: true, round: 1 })
    expect(t.state.encounter!.turns[mira]).toMatchObject({ standard: 1, move: 0 })
    t.do({ type: 'end-turn', actor: mira })
    expect(t.state.encounter).toMatchObject({ surprise: false, round: 2 })
  })
})

describe('options', () => {
  it('ask the script behind a skill whom it refuses, and so do the rules when it is done', () => {
    const grip = defineActionHandler({ name: 'grip', doc: 'x', refuses: (ctx, target) => (ctx.stat(target, 'level').total > 2 ? 'too strong for this' : null), run: (ctx) => ctx.note('grips') })
    const t = new Table(contentOf(pack('test', [...definitions, { id: 'action.grip', name: 'Grip', target: { kind: 'creature', who: 'enemies', range: 10 }, handler: 'grip' }, { id: 'feature.gripping', name: 'Gripping', kind: 'class-feature', actions: ['action.grip'] }], [...handlers, grip])))
    const mira = t.hero(soldier('Mira'))
    const [brute, giant] = [t.monster('creature.brute'), t.monster('creature.giant')]
    t.edit((w) => w.applyFeature(mira, 'feature.gripping', { source: mira }))
    t.fight({ [mira]: [5, 5], [brute]: [6, 5], [giant]: [3, 5] }).turnOf(mira)
    const { targets } = t.look((w) => optionsFor(w, mira)).actions.find((a) => a.id === 'action.grip')!
    expect(targets.filter((it) => it.target !== mira)).toMatchObject([{ target: brute, problem: null }, { target: giant, problem: 'too strong for this' }])
    expect(t.refused({ type: 'use', actor: mira, action: 'action.grip', targets: [giant] })).toMatch(/too strong for this/)
  })
  it('say what is possible without changing anything', () => {
    const t = table()
    const mira = t.hero(soldier('Mira'))
    const brute = t.monster('creature.brute')
    t.fight({ [mira]: [5, 5], [brute]: [6, 5] }).turnOf(mira)
    const before = JSON.stringify(t.state)
    const options = t.look((w) => optionsFor(w, mira))
    expect(JSON.stringify(t.state)).toBe(before)
    expect(options.attacks[0]!.targets[0]).toEqual({ target: brute, problem: null, chance: 70 })
    expect(options.charge[0]!.problem).toMatch(/too close to charge/)
    expect(options.moves.length).toBeGreaterThan(50)
    expect(options.steps).toHaveLength(7)
  })
})

describe('what features can bring along', () => {
  const rich = contentOf(pack('test', [...definitions,
    { id: 'feature.beast-form', name: 'Beast Form', kind: 'spell-effect', attacks: [{ name: 'Claw', damage: '1d6', types: ['slashing'], count: 2 }, { name: 'Bite', damage: '1d8', types: ['piercing'] }],
      modifiers: [{ stat: 'damage.weapon', value: 3, when: { using: 'this-item' } }] },
    { id: 'feature.last-words', name: 'Last Words', kind: 'condition', state: { said: 0 }, on: { 'feature.ending': { handler: 'say', when: { 'at-least': ['state.said', 0] } } } },
  ], [...handlers, defineHandler({ name: 'say', on: 'feature.ending', doc: 'Heals when it ends.', run(ctx, event) { if (event.feature === ctx.feature.id) ctx.heal(ctx.self, 2, ctx.self) } })]))

  it('natural attacks: they join the full attack, and the feature can tell them from others', () => {
    const t = new Table(rich)
    const [mira, brute] = [t.hero(soldier('Mira', { equipment: [] })), t.monster('creature.brute')]
    t.edit((w) => w.applyFeature(mira, 'feature.beast-form', { source: mira }))
    t.fight({ [mira]: [2, 2], [brute]: [3, 2] }).turnOf(mira)
    expect(t.look((w) => fullAttack(w, mira).map((a) => a.weapon))).toEqual(['natural:beast-form/0', 'natural:beast-form/0', 'natural:beast-form/1'])
    t.dice(15, 1).do({ type: 'attack', actor: mira, target: brute })
    expect(t.happened('damage')[0]!.amount).toBe(1 + 3 + 3)
  })
  it('a feature that ends can still do something, once', () => {
    const t = new Table(rich)
    const mira = t.hero(soldier('Mira'))
    t.edit((w) => { w.creature(mira).damage = 5; w.applyFeature(mira, 'feature.last-words', { source: mira }) })
    t.edit((w) => w.removeFeature(mira, 'feature.last-words', 'test'))
    expect(t.state.creatures[mira]!.damage).toBe(3)
    expect(t.has(mira, 'feature.last-words')).toBe(false)
  })
  it('an immediate action in the turn of another costs the next swift action', () => {
    const t = new Table(rich)
    const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
    t.fight({ [mira]: [2, 2], [brute]: [9, 2] })
    t.do({ type: 'end-turn', actor: mira })
    expect(t.edit((w) => [takeImmediate(w, mira), takeImmediate(w, mira)])).toEqual([true, false])
    t.do({ type: 'end-turn', actor: brute })
    expect(t.state.encounter!.turns[mira]!.swift).toBe(0)
  })
})

describe('heroes who act one after another', () => {
  const three = (map: Record<string, [number, number]> = {}) => {
    const t = table()
    const [mira, tarn, vex] = ['Mira', 'Tarn', 'Vex'].map((name) => t.hero(soldier(name))) as [string, string, string]
    const brute = t.monster('creature.brute')
    t.fight({ [mira]: [2, 2], [tarn]: [2, 5], [vex]: [2, 8], [brute]: [15, 5], ...map })
    return { t, mira, tarn, vex, brute, now: () => currentActor(t.state.encounter!) }
  }
  it('can hand the turn to each other in the middle of it, and nothing is lost or gained', () => {
    const { t, mira, tarn, vex, brute, now } = three()
    expect(t.look(together)).toEqual([mira, tarn, vex])
    t.do({ type: 'move', actor: mira, path: [{ x: 3, y: 2 }, { x: 4, y: 2 }] })
    t.do({ type: 'switch', actor: mira, to: vex })
    expect(now()).toBe(vex)
    expect(t.look(together)).toEqual([vex, mira, tarn])
    t.do({ type: 'total-defense', actor: vex })
    t.do({ type: 'switch', actor: vex, to: mira })
    // The move action is spent, the standard action is still there.
    expect(t.state.encounter!.turns[mira]).toMatchObject({ move: 0, standard: 1, moved: true })
    t.do({ type: 'end-turn', actor: mira })
    expect(now()).toBe(vex)
    expect(t.state.encounter!.turns[vex]).toMatchObject({ move: 1, standard: 0 })
    t.do({ type: 'end-turn', actor: vex })
    expect(now()).toBe(tarn)
    t.do({ type: 'end-turn', actor: tarn })
    expect(now()).toBe(brute)
    expect(t.state.encounter!.round).toBe(1)
    t.do({ type: 'end-turn', actor: brute })
    expect(t.state.encounter!.round).toBe(2)
    expect(t.state.encounter!.waiting).toEqual([])
  })
  it('begin each turn once, so that durations run down once per round', () => {
    const { t, mira, tarn, now } = three()
    t.edit((w) => { w.applyFeature(tarn, 'feature.total-defense', { source: tarn, duration: { rounds: 2 } }) })
    t.do({ type: 'switch', actor: mira, to: tarn })
    t.do({ type: 'switch', actor: tarn, to: mira })
    t.do({ type: 'end-turn', actor: mira })
    expect(now()).toBe(tarn)
    expect(t.has(tarn, 'feature.total-defense')).toBe(true)
  })
  it('are parted by an enemy, by the computer, and by the end of their turn', () => {
    const { t, mira, tarn, vex, brute } = three()
    t.edit((w) => { w.creature(tarn).controller = 'ai' })
    expect(t.look(together)).toEqual([mira])
    expect(t.refused({ type: 'switch', actor: mira, to: vex })).toBe('does not act together with Mira')
    t.edit((w) => { w.creature(tarn).controller = 'player' })
    expect(t.refused({ type: 'switch', actor: mira, to: brute })).toBe('does not act together with Mira')
    t.do({ type: 'end-turn', actor: mira })
    expect(t.look(together)).toEqual([tarn, vex])
    expect(t.refused({ type: 'switch', actor: tarn, to: mira })).toBe('does not act together with Tarn')
  })
  it('lose a turn that waits if they are brought down meanwhile', () => {
    const { t, mira, tarn, vex, now } = three()
    t.do({ type: 'switch', actor: mira, to: tarn })
    t.edit((w) => { w.creature(mira).damage = 14; w.checkDown(mira, tarn, null) })
    expect(t.look(together)).toEqual([tarn, vex])
    expect(t.refused({ type: 'switch', actor: tarn, to: mira })).toBe('cannot act now')
    t.do({ type: 'end-turn', actor: tarn })
    expect(now()).toBe(vex)
    expect(t.state.encounter!.waiting).toEqual([])
  })
  it('goes on with the turn of one who has delayed, instead of beginning it again', () => {
    const { t, mira, tarn, now } = three()
    t.edit((w) => { w.applyFeature(mira, 'feature.total-defense', { source: mira, duration: { rounds: 1 } }) })
    t.do({ type: 'delay', actor: mira, after: tarn })
    t.do({ type: 'end-turn', actor: tarn })
    expect(now()).toBe(mira)
    expect(t.has(mira, 'feature.total-defense')).toBe(true)
  })
})

describe('a turn that has been ended', () => {
  const rich = contentOf(pack('test', [...definitions, { id: 'feature.breather', name: 'Breather', kind: 'condition', on: { 'turn.ended': { handler: 'breathe' } } }],
    [...handlers, defineHandler({ name: 'breathe', on: 'turn.ended', doc: 'Heals at the end of each turn.', run(ctx) { ctx.heal(ctx.self, 1, ctx.self) } })]))
  const four = (map: Record<string, [number, number]> = {}) => {
    const t = new Table(rich)
    const [mira, tarn, vex] = ['Mira', 'Tarn', 'Vex'].map((name) => t.hero(soldier(name))) as [string, string, string]
    const brute = t.monster('creature.brute')
    t.fight({ [mira]: [2, 2], [tarn]: [2, 5], [brute]: [15, 5], [vex]: [2, 8], ...map })
    t.edit((w) => { w.state.encounter!.goOn = true })
    return { t, mira, tarn, vex, brute, now: () => currentActor(t.state.encounter!), end: (id: string) => t.do({ type: 'end-turn', actor: id }) }
  }
  /** Mira, Tarn, then the brute, then Vex. */
  it('can go on while friends act right after it, with what was left of it', () => {
    const { t, mira, tarn, brute, now, end } = four()
    t.do({ type: 'move', actor: mira, path: [{ x: 3, y: 2 }, { x: 4, y: 2 }] })
    end(mira)
    expect(now()).toBe(tarn)
    expect(t.look(together)).toEqual([tarn, mira])
    t.do({ type: 'move', actor: tarn, path: [{ x: 3, y: 5 }, { x: 4, y: 5 }] })
    t.do({ type: 'switch', actor: tarn, to: mira })
    expect(now()).toBe(mira)
    expect(t.state.encounter!.turns[mira]).toMatchObject({ move: 0, standard: 1, moved: true })
    t.do({ type: 'total-defense', actor: mira })
    end(mira)
    expect(now()).toBe(tarn)
    expect(t.state.encounter!.turns[tarn]).toMatchObject({ move: 0, standard: 1 })
    end(tarn)
    expect(now()).toBe(brute)
    expect(t.state.encounter).toMatchObject({ ended: [], waiting: [], round: 1 })
  })
  it('keeps the places in the order', () => {
    const { t, mira, tarn, brute, vex, end } = four()
    end(mira)
    t.do({ type: 'switch', actor: tarn, to: mira })
    expect(t.state.encounter!.order.map((e) => e.creature)).toEqual([mira, tarn, brute, vex])
  })
  it('is over for good as soon as somebody else acts, and in a new round', () => {
    const { t, mira, tarn, vex, brute, now, end } = four()
    end(mira)
    end(tarn)
    end(brute)
    expect(now()).toBe(vex)
    expect(t.look(together)).toEqual([vex])
    expect(t.refused({ type: 'switch', actor: vex, to: tarn })).toBe('does not act together with Vex')
    end(vex)
    expect(now()).toBe(mira)
    expect(t.look(together)).toEqual([mira, tarn])
  })
  it('begins once and ends once, when the last of them is done', () => {
    const { t, mira, tarn, end } = four()
    t.edit((w) => { w.applyFeature(mira, 'feature.total-defense', { source: mira, duration: { rounds: 1 } }) })
    const ends = () => t.state.creatures[mira]!.damage
    t.edit((w) => { w.creature(mira).damage = 8; w.applyFeature(mira, 'feature.breather', { source: mira }) })
    end(mira)
    expect(ends()).toBe(8)
    t.do({ type: 'switch', actor: tarn, to: mira })
    end(mira)
    expect(ends()).toBe(8)
    expect(t.has(mira, 'feature.total-defense')).toBe(true)
    end(tarn)
    expect(ends()).toBe(7)
  })
  it('is over at once if nobody follows who can act', () => {
    const { t, mira, tarn, brute, now, end } = four()
    t.edit((w) => { w.creature(tarn).damage = 14; w.checkDown(tarn, tarn, null) })
    end(mira)
    expect(now()).toBe(brute)
    expect(t.state.encounter!.ended).toEqual([])
  })
  it('stays ended for whoever is brought down, and for the others it stays open', () => {
    const { t, mira, tarn, end } = four()
    end(mira)
    t.edit((w) => { w.creature(mira).damage = 14; w.checkDown(mira, tarn, null) })
    expect(t.look(together)).toEqual([tarn])
    expect(t.refused({ type: 'switch', actor: tarn, to: mira })).toBe('cannot act now')
  })
  it('is final for everybody if the one after it waits for an enemy', () => {
    const { t, mira, tarn, brute, now, end } = four()
    end(mira)
    t.do({ type: 'delay', actor: tarn, after: brute })
    expect(now()).toBe(brute)
    expect(t.state.encounter!.ended).toEqual([])
  })
  it('does not come a second time in a round after a readied blow against somebody who acts later', () => {
    const { t, mira, tarn, brute, now, end } = four()
    end(mira)
    t.edit((w) => moveBefore(w, mira, brute))
    end(tarn)
    expect(now()).toBe(brute)
    expect(t.state.encounter!.ended).toEqual([])
    expect(t.state.encounter!.order.slice(0, 3).map((e) => e.creature)).toEqual([mira, tarn, brute])
  })
  it('is open for the player alone', () => {
    const { t, mira, tarn, end } = four()
    t.edit((w) => { for (const id of [mira, tarn]) w.creature(id).controller = 'ai' })
    end(mira)
    expect(t.look(together)).toEqual([tarn])
  })
  it('is final unless the fight says otherwise', () => {
    const { t, mira, tarn, end } = four()
    t.edit((w) => { w.state.encounter!.goOn = false })
    end(mira)
    expect(t.look(together)).toEqual([tarn])
  })
  it('is saved, and older saves have none', () => {
    const { t, mira, end } = four()
    end(mira)
    const loaded = loadGame(saveGame(t.state), rich)
    expect(loaded.ok && loaded.state.encounter).toMatchObject({ goOn: true, ended: [mira] })
    const old = JSON.parse(saveGame(t.state)) as { state: { encounter: Record<string, unknown> } }
    for (const key of ['goOn', 'ended']) delete old.state.encounter[key]
    const again = loadGame(JSON.stringify(old), rich)
    expect(again.ok && again.state.encounter).toMatchObject({ goOn: false, ended: [] })
  })
})
