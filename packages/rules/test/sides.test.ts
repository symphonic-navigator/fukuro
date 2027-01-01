// More than two sides, truces, coming late, leaving, and being pushed over an edge.
import { describe, expect, it } from 'vitest'
import { loadGame, saveGame, space, type AnyCommand, type BattleMap } from '../src/index.ts'
import { openField, type Table } from '../src/testing.ts'
import { content, soldier, table } from './fixtures.ts'

const field = openField(40, 40)
const at = (x: number, y: number, layer = 0) => ({ x, y, layer })
type Enmity = Extract<AnyCommand, { type: 'start-combat' }>['enmity']
/** Mira, a bandit and a ghoul, far from each other. They act in this order. */
function three(enmity: Enmity): { t: Table; mira: string; bandit: string; ghoul: string } {
  const t = table()
  const mira = t.hero(soldier('Mira'))
  const [bandit, ghoul] = [t.monster('creature.brute', { side: 'faction.bandits', name: 'Bandit' }), t.monster('creature.bones', { side: 'faction.ghouls', name: 'Ghoul' })]
  t.edit((w) => w.state.party.push({ creature: mira, as: 'active' }))
  t.dice(20, 15, 1)
  t.do({ type: 'start-combat', map: field, positions: { [mira]: at(2, 2), [bandit]: at(20, 2), [ghoul]: at(2, 20) }, ...(enmity ? { enmity } : {}) })
  return { t, mira, bandit, ghoul }
}
const allied = (t: Table, a: string, b: string): boolean => t.look((w) => w.isAlly(a, b))
const kill = (t: Table, who: string): void => { t.edit((w) => { w.creature(who).damage = 500; w.checkDown(who, who, null) }) }
const round = (t: Table): void => {
  const start = t.state.encounter!.round
  while (t.state.encounter!.winner === null && t.state.encounter!.round === start) t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
}

describe('sides', () => {
  it('are all foes of each other if nothing else is said', () => {
    const { t, mira, bandit, ghoul } = three(undefined)
    expect([allied(t, mira, bandit), allied(t, mira, ghoul), allied(t, bandit, ghoul)]).toEqual([false, false, false])
    expect(t.state.encounter!.truces).toEqual([])
  })
  it('can be friends without being one side', () => {
    const { t, mira, bandit, ghoul } = three([{ sides: ['heroes', 'faction.bandits'], level: 0 }])
    expect(allied(t, mira, bandit)).toBe(true)
    kill(t, ghoul)
    round(t)
    expect(t.state.encounter).toMatchObject({ winner: 'heroes', outcome: 'victory' })
  })
  it('make a truce against somebody whom both hate more', () => {
    const { t, mira, bandit, ghoul } = three([{ sides: ['heroes', 'faction.ghouls'], level: 2 }, { sides: ['faction.bandits', 'faction.ghouls'], level: 2 }])
    expect(allied(t, mira, bandit)).toBe(true)
    expect(allied(t, mira, ghoul)).toBe(false)
    expect(t.happened('truce')).toMatchObject([{ sides: ['faction.bandits', 'heroes'], change: 'made' }])
  })
  it('make none if only one of them hates the third more', () => {
    const { t, mira, bandit } = three([{ sides: ['heroes', 'faction.ghouls'], level: 2 }])
    expect(allied(t, mira, bandit)).toBe(false)
  })
  it('end the truce with the round in which the last common enemy falls, and fight on', () => {
    const { t, mira, bandit, ghoul } = three([{ sides: ['heroes', 'faction.ghouls'], level: 2 }, { sides: ['faction.bandits', 'faction.ghouls'], level: 2 }])
    kill(t, ghoul)
    t.do({ type: 'end-turn', actor: mira })
    expect(t.happened('truce')).toMatchObject([{ change: 'ending' }])
    expect(t.state.encounter!.winner).toBe(null)
    expect(allied(t, mira, bandit)).toBe(true)
    round(t)
    expect(t.happened('truce')).toMatchObject([{ change: 'over' }])
    expect(allied(t, mira, bandit)).toBe(false)
    kill(t, bandit)
    t.do({ type: 'end-turn', actor: mira })
    expect(t.state.encounter!.winner).toBe('heroes')
  })
  it('lose a truce, and a friendship, to an aimed blow', () => {
    const { t, mira, bandit } = three([{ sides: ['heroes', 'faction.ghouls'], level: 2 }, { sides: ['faction.bandits', 'faction.ghouls'], level: 2 }])
    t.edit((w) => { w.state.encounter!.positions[mira] = at(19, 2) })
    t.do({ type: 'attack', actor: mira, target: bandit })
    expect(allied(t, mira, bandit)).toBe(false)
    expect(t.happened('truce')).toMatchObject([{ change: 'broken', by: mira }])
    // It does not come back, although both still hate the ghouls more.
    round(t)
    expect(allied(t, mira, bandit)).toBe(false)

    const friends = three([{ sides: ['heroes', 'faction.bandits'], level: 0 }])
    friends.t.edit((w) => { w.state.encounter!.positions[friends.mira] = at(19, 2) })
    friends.t.do({ type: 'attack', actor: friends.mira, target: friends.bandit })
    expect(allied(friends.t, friends.mira, friends.bandit)).toBe(false)
  })
  it('are saved, and older saves get none', () => {
    const { t } = three([{ sides: ['heroes', 'faction.ghouls'], level: 2 }, { sides: ['faction.bandits', 'faction.ghouls'], level: 2 }])
    const loaded = loadGame(saveGame(t.state), content)
    expect(loaded.ok && loaded.state.encounter).toEqual(t.state.encounter)
    const old = JSON.parse(saveGame(t.state)) as { state: { encounter: Record<string, unknown> } }
    for (const key of ['enmity', 'truces', 'gone', 'outcome', 'first']) delete old.state.encounter[key]
    const again = loadGame(JSON.stringify(old), content)
    expect(again.ok && again.state.encounter).toMatchObject({ enmity: [], truces: [], gone: [], outcome: null, first: null })
  })
})

describe('coming late', () => {
  it('rolls initiative and waits for its place in the order', () => {
    const { t, mira, bandit, ghoul } = three([{ sides: ['faction.bandits', 'faction.ghouls'], level: 1 }])
    const late = t.monster('creature.brute', { side: 'faction.bandits', name: 'Late' })
    // Initiative of the brute is 1, the die shows 10.
    t.dice(10)
    t.do({ type: 'join-combat', creatures: { [late]: at(30, 30) } })
    expect(t.happened('joined')).toMatchObject([{ who: late, at: at(30, 30) }])
    const order = t.state.encounter!.order
    expect(order.find((e) => e.creature === late)!.initiative).toBe(11)
    expect(order.map((e) => e.creature)).toEqual([mira, bandit, late, ghoul])
    expect(t.look((w) => w.name(order[t.state.encounter!.current]!.creature))).toBe('Mira')
  })
  it('does not act twice, or before the next round if its place has gone by', () => {
    const { t, mira, bandit } = three(undefined)
    t.do({ type: 'end-turn', actor: mira })
    const late = t.monster('creature.brute', { side: 'faction.bandits' })
    t.dice(20)
    t.edit((w) => { w.state.encounter!.order[0]!.initiative = 15 })
    t.do({ type: 'join-combat', creatures: { [late]: at(30, 30) } })
    const { order, current } = t.state.encounter!
    expect(order[0]!.creature).toBe(late)
    expect(order[current]!.creature).toBe(bandit)
  })
  it('can bring a new side with a word about it, and a truce with it', () => {
    const { t, mira, bandit, ghoul } = three([{ sides: ['faction.bandits', 'heroes'], level: 1 }])
    kill(t, ghoul)
    const troll = t.monster('creature.giant', { side: 'faction.trolls' })
    t.do({ type: 'join-combat', creatures: { [troll]: at(30, 30) }, enmity: [{ sides: ['faction.trolls', 'heroes'], level: 2 }, { sides: ['faction.trolls', 'faction.bandits'], level: 2 }] })
    expect(allied(t, mira, bandit)).toBe(true)
  })
  it('is refused for whoever is in it already', () => {
    const { t, mira } = three(undefined)
    expect(t.refused({ type: 'join-combat', creatures: { [mira]: at(1, 1) } })).toBe('Mira is in the fight already')
  })
})

describe('leaving', () => {
  const pair = (distance: number) => {
    const t = table()
    const [mira, pell, brute] = [t.hero(soldier('Mira')), t.hero(soldier('Pell')), t.monster('creature.brute')]
    t.edit((w) => w.state.party.push({ creature: mira, as: 'active' }, { creature: pell, as: 'active' }))
    t.fight({ [mira]: [0, 0], [pell]: [0, 2], [brute]: [distance, 0] }, field).turnOf(mira)
    return { t, mira, pell, brute }
  }
  it('takes 60 feet between oneself and every enemy', () => {
    // 12 squares are 60 feet.
    expect(pair(11).t.refused({ type: 'escape', actor: pair(11).mira })).toBe('Brute is too close: it takes 60 feet')
    const { t, mira, pell } = pair(12)
    t.do({ type: 'escape', actor: mira })
    const e = t.state.encounter!
    expect(e.gone).toEqual([mira])
    expect(e.positions[mira]).toBeUndefined()
    expect(t.state.creatures[mira]!.dead).toBe(false)
    expect(e.winner).toBe(null)
    expect(e.order[e.current]!.creature).toBe(pell)
    expect(t.happened('left')).toMatchObject([{ who: mira, how: 'escaped' }])
  })
  it('of the last one standing means that the party has fled', () => {
    const { t, mira, pell } = pair(12)
    t.do({ type: 'escape', actor: mira })
    kill(t, pell)
    t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
    expect(t.state.encounter).toMatchObject({ winner: 'monsters', outcome: 'fled' })
  })
  it('works for everybody at once', () => {
    const { t, mira, pell } = pair(13)
    t.do({ type: 'escape', actor: mira, all: true })
    expect(t.state.encounter).toMatchObject({ winner: 'monsters', outcome: 'fled', gone: [mira, pell] })
    const near = pair(12)
    // The second one stands on the diagonal, still 60 feet away; one square nearer is too close.
    near.t.edit((w) => { w.state.encounter!.positions[near.pell] = at(3, 2) })
    expect(near.t.refused({ type: 'escape', actor: near.mira, all: true })).toBe('Brute is too close to Pell: it takes 60 feet')
  })
  it('also happens by mercy, and whoever is asked decides', () => {
    const plead = (answer: string) => {
      const { t, mira, pell, brute } = pair(1)
      t.turnOf(brute)
      expect(t.refused({ type: 'beg', actor: brute, to: brute })).toBe('there is nobody to ask')
      expect(t.refused({ type: 'beg', actor: brute, to: mira, for: [pell] })).toBe('nobody can speak for them')
      t.do({ type: 'beg', actor: brute, to: mira }, answer)
      return { t, brute }
    }
    const spared = plead('spare')
    expect(spared.t.happened('left')).toMatchObject([{ who: spared.brute, how: 'spared' }])
    expect(spared.t.state.encounter).toMatchObject({ winner: 'heroes', gone: [spared.brute] })
    const refused = plead('refuse')
    expect(refused.t.happened('begs')).toMatchObject([{ who: refused.brute, granted: false }])
    expect(refused.t.state.encounter!.winner).toBe(null)
  })
  it('lets a fight end without a winner', () => {
    const { t } = pair(20)
    t.do({ type: 'end-combat' })
    expect(t.state.encounter).toMatchObject({ winner: 'nobody', outcome: 'parted' })
    expect(t.happened('combat-ended')).toMatchObject([{ winner: 'nobody', outcome: 'parted' }])
    const other = pair(20)
    other.t.do({ type: 'end-combat', winner: 'heroes', outcome: 'victory' })
    expect(other.t.state.encounter).toMatchObject({ winner: 'heroes', outcome: 'victory' })
  })
})

describe('the first blow', () => {
  it('is struck first in the surprise round, whatever the dice say, and only there', () => {
    const t = table()
    const [mira, pell, brute] = [t.hero(soldier('Mira')), t.hero(soldier('Pell')), t.monster('creature.brute')]
    t.dice(20, 2, 10)
    t.do({ type: 'start-combat', map: field, positions: { [mira]: at(1, 1), [pell]: at(1, 3), [brute]: at(1, 5) }, unaware: [brute], first: pell })
    const e = () => t.state.encounter!
    expect(e()).toMatchObject({ surprise: true, round: 1 })
    expect(e().order.map((o) => o.creature)).toEqual([pell, mira, brute])
    // One standard action, no move.
    expect(e().turns[pell]).toMatchObject({ standard: 1, move: 0 })
    round(t)
    expect(e().order.map((o) => o.creature)).toEqual([mira, brute, pell])
    expect(e().order[e().current]!.creature).toBe(mira)
  })
  it('changes nothing if nobody is surprised', () => {
    const t = table()
    const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
    t.dice(2, 20)
    t.do({ type: 'start-combat', map: field, positions: { [mira]: at(1, 1), [brute]: at(1, 5) }, first: mira })
    expect(t.state.encounter!.order.map((o) => o.creature)).toEqual([brute, mira])
  })
})

describe('bull rush', () => {
  /** A platform 20 feet up on the squares 0..5, with nothing beside it. */
  const platform = (): BattleMap => ({ ...openField(12, 3), heights: Object.fromEntries([0, 1, 2, 3, 4, 5].flatMap((x) => [0, 1, 2].map((y) => [`${x},${y},1`, 20]))) })
  const pushed = (map: BattleMap, layer: number, die: number, distance = 0) => {
    const t = table()
    const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
    t.fight({ [mira]: [3, 1], [brute]: [4, 1] }, map).turnOf(mira)
    t.edit((w) => { Object.assign(w.state.encounter!.positions, { [mira]: at(3 - distance, 1, layer), [brute]: at(4 - distance, 1, layer) }) })
    // The brute could strike back because of it: no.
    t.dice(die, 3, 4, 5)
    t.do({ type: 'bull-rush', actor: mira, target: brute })
    return { t, mira, brute }
  }
  // Mira: base attack 1, Strength 16. CMB 4. The brute: 10 + base attack 1 + Strength 2 + Dexterity 1 = 14.
  it('pushes 5 feet, and 5 more for each 5 above the defense', () => {
    expect(pushed(openField(), 0, 9).t.state.encounter!.positions).toMatchObject({ [pushed(openField(), 0, 9).brute]: at(4, 1) })
    const just = pushed(openField(), 0, 10)
    expect(just.t.state.encounter!.positions[just.brute]).toEqual(at(5, 1))
    const well = pushed(openField(), 0, 15)
    expect(well.t.state.encounter!.positions[well.brute]).toEqual(at(6, 1))
  })
  it('stops at a wall and at somebody else', () => {
    const { t, brute } = pushed({ ...openField(), walls: ['6,1'] }, 0, 19)
    expect(t.state.encounter!.positions[brute]).toEqual(at(5, 1))
  })
  it('sends somebody over an edge: 20 feet are 2d6', () => {
    const { t, brute } = pushed(platform(), 1, 19)
    // 5,1 is the last square above; then down to 6,1.
    expect(t.state.encounter!.positions[brute]).toEqual(at(6, 1))
    expect(t.happened('damage')).toMatchObject([{ target: brute, amount: 7 }])
    expect(t.has(brute, 'feature.prone')).toBe(true)
  })
  it('is not for somebody two sizes larger, nor over a distance', () => {
    const t = table()
    const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
    t.fight({ [mira]: [3, 1], [brute]: [6, 1] }).turnOf(mira)
    expect(t.refused({ type: 'bull-rush', actor: mira, target: brute })).toBe('out of reach')
  })
  // The rulebook: +2 on the roll of a bull rush at the end of a charge. 4 + 2 + 8 = 14, and with 7 it is one too few.
  it('can end a charge in place of the blow, with +2', () => {
    const run = (die: number) => {
      const t = table()
      const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
      t.fight({ [mira]: [3, 1], [brute]: [8, 1] }).turnOf(mira)
      t.dice(die, 3, 4, 5).do({ type: 'charge', actor: mira, target: brute, push: true })
      expect(t.happened('attack').filter((e) => e.attacker === mira)).toEqual([])
      expect(t.stat(mira, 'ac')).toBe(9)
      return t.state.encounter!.positions[brute]
    }
    expect(run(7)).toMatchObject({ x: 8 })
    expect(run(8)).toMatchObject({ x: 9 })
  })
  // The rulebook: whoever is hit by the target takes the damage as a penalty on the roll.
  it('gets harder by the damage the target does in between', () => {
    const t = table()
    const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
    t.fight({ [mira]: [3, 1], [brute]: [4, 1] }).turnOf(mira)
    t.edit((w) => { w.state.encounter!.acted = [mira, brute]; w.creature(brute).reactions = { ...w.creature(brute).reactions, 'reaction.opportunity': { mode: 'always' } } })
    t.dice(18, 1, 10).do({ type: 'bull-rush', actor: mira, target: brute })
    const [hit] = t.happened('damage')
    expect(hit).toMatchObject({ source: brute, target: mira })
    const [check] = t.happened('check')
    expect(check!.bonus).toBe(4 - hit!.amount)
    expect(check!.parts.reduce((sum, p) => sum + p.value, 0)).toBe(check!.bonus)
    expect(check!.success).toBe(false)
  })
  it('can be planned: where somebody would land', () => {
    const t = table()
    const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
    t.fight({ [mira]: [3, 1], [brute]: [4, 1] }, platform())
    t.edit((w) => { Object.assign(w.state.encounter!.positions, { [mira]: at(4, 1, 1), [brute]: at(5, 1, 1) }) })
    expect(t.look((w) => space.pushPath(w, brute, mira, 1))).toEqual({ path: [], falls: { to: at(6, 1), feet: 20 } })
  })
})

describe('a map that changes', () => {
  it('can be handed in during the fight', () => {
    const t = table()
    const [mira, brute] = [t.hero(soldier('Mira')), t.monster('creature.brute')]
    t.fight({ [mira]: [1, 1], [brute]: [4, 1] }, { ...openField(8, 3), walls: ['3,0', '3,1', '3,2'] }).turnOf(mira)
    expect(t.look((w) => space.reachable(w, mira, 60).has('5,1'))).toBe(false)
    t.do({ type: 'change-map', map: openField(8, 3) })
    expect(t.look((w) => space.reachable(w, mira, 60).has('5,1'))).toBe(true)
  })
})
