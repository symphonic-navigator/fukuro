// Pits by the rulebook. 10 feet deep for every two caster levels, Reflex or fall, 1d6 for every 10 feet, Climb against 25 (spikes 20, acid 30, hungry 35),
// a quarter of the speed with each move action, and a check with +2 for whoever ends a turn beside the edge.
import { describe, expect, it } from 'vitest'
import { caughtBy, groundPreview, optionsFor, perilsOn, push, space } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const at = (x: number, y: number) => ({ x, y, layer: 0 })
/** The four squares of a pit around (9,5) are 8,4 9,4 8,5 9,5. */
function setup(monster = 'creature.orc', place: [number, number] = [9, 5], level = 6) {
  const t = new Table(content)
  const iselin = t.hero(hero('wizard', level))
  const [victim, far] = [t.monster(monster), t.monster('creature.orc')] as [string, string]
  t.fight({ [iselin]: [2, 5], [victim]: place, [far]: [18, 18] }).turnOf(iselin)
  t.edit((w) => { w.creature(victim).damage = -200 })
  const dig = (kind = 'pit', casterLevel = 6, dc = 15) => t.edit((w) => w.ground.pour(`ground.${kind}`, ['8,4', '9,4', '8,5', '9,5'], { source: iselin, state: { casterLevel, dc, spellLevel: 2 } }))
  const down = (id = victim) => t.state.encounter!.positions[id]!.down?.feet ?? null
  const square = (id = victim) => { const p = t.state.encounter!.positions[id]!; return `${p.x},${p.y}` }
  const hurt = (id = victim) => t.happened('damage').filter((e) => e.target === id).map((e) => e.taken)
  const climb = () => t.do({ type: 'use', actor: victim, action: 'action.climb-out' })
  /** Back on their feet, with a whole turn before them. */
  const ready = (id = victim) => { t.turnOf(id); t.edit((w) => w.removeFeature(id, 'feature.prone', 'test')) }
  return { t, iselin, victim, far, dig, down, square, hurt, climb, ready }
}

describe('a pit opens', () => {
  it('and whoever fails the save lies at the bottom: 30 feet at caster level 6, 3d6', () => {
    const { t, dig, down, hurt, victim } = setup()
    t.dice(2, 3, 4, 5)
    dig()
    expect([down(), hurt(), t.has(victim, 'feature.prone'), t.has(victim, 'feature.in-a-pit')]).toEqual([30, [12], true, true])
  })
  it.each([[3, 10], [4, 20], [5, 20], [6, 30], [11, 30]])('at caster level %i it is %i feet deep', (level, feet) => {
    const { t, dig, down } = setup()
    t.dice(2)
    dig('pit', level)
    expect(down()).toBe(feet)
  })
  it('and whoever makes it jumps to the closest square beside it', () => {
    const { t, dig, down, square, victim } = setup()
    t.dice(19)
    dig()
    expect([down(), t.has(victim, 'feature.in-a-pit')]).toEqual([null, false])
    expect(['8,4', '9,4', '8,5', '9,5']).not.toContain(square())
    expect(t.happened('moved').at(-1)).toMatchObject({ who: victim, kind: 'jumps' })
  })
  it('and somebody too big for it stays above', () => {
    const { dig, down } = setup('creature.ogre', [7, 5])
    dig()
    expect(down()).toBeNull()
  })
  it('through the spell: range, slot and the DC of the caster', () => {
    const { t, iselin, down } = setup()
    t.dice(2)
    t.edit((w) => { const book = w.creature(iselin).spellbooks['class.wizard']!; book.known.push('action.create-pit'); Object.assign(book.prepared.find((p) => p.level === 2)!, { spell: 'action.create-pit', used: false }) })
    t.do({ type: 'cast', actor: iselin, book: 'class.wizard', spell: 'action.create-pit', level: 2, at: at(9, 5) } as never)
    expect(down()).toBe(30)
    // 10, the level of the spell and Intelligence.
    expect(t.happened('save')).toMatchObject([{ save: 'ref', dc: 12 + t.look((w) => w.mod(iselin, 'int')) }])
    const [zone] = Object.values(t.state.zones)
    expect(t.state.instances[`${zone!.id}/effect`]!.ends).toMatchObject([{ on: 'rounds', left: 7 }])
  })
})

describe('getting in', () => {
  it('on foot there is no save, and the walk is over', () => {
    const { t, dig, down, victim } = setup('creature.orc', [12, 5])
    dig()
    t.turnOf(victim).do({ type: 'move', actor: victim, path: [at(11, 5), at(10, 5), at(9, 5), at(8, 5)] })
    expect(down()).toBe(30)
    expect(t.happened('save')).toEqual([])
  })
  it('pushed there is none either', () => {
    const { t, dig, down, iselin, victim } = setup('creature.orc', [7, 5])
    dig()
    t.edit((w) => push(w, victim, iselin, 1))
    expect(down()).toBe(30)
  })
  it.each([[12, 30], [13, null]])('whoever ends a turn beside it saves with +2: a %i on the die', (die, feet) => {
    // An orc has Reflex +0, so DC 15 is met with 13.
    const { t, dig, down, victim } = setup('creature.orc', [10, 5])
    dig()
    t.turnOf(victim).dice(die).do({ type: 'end-turn', actor: victim })
    expect(down()).toBe(feet)
  })
  it('nobody saves two squares away', () => {
    const { t, dig, victim } = setup('creature.orc', [11, 5])
    dig()
    t.turnOf(victim).do({ type: 'end-turn', actor: victim })
    expect(t.happened('save').filter((e) => e.saver === victim)).toEqual([])
  })
  it('whoever flies stays up', () => {
    const { t, dig, down, victim } = setup()
    t.edit((w) => w.applyFeature(victim, 'feature.flight', { source: victim }))
    dig()
    t.turnOf(victim)
    expect(down()).toBeNull()
  })
})

describe('down there', () => {
  const trapped = (kind = 'pit', level = 6) => {
    const all = setup()
    all.t.dice(2)
    all.dig(kind, level)
    return all
  }
  it('nobody walks, and nobody reaches down with a sword', () => {
    const { t, victim, iselin } = trapped()
    t.turnOf(victim)
    expect(t.refused({ type: 'move', actor: victim, path: [at(10, 5)] })).toBe('cannot move now')
    t.edit((w) => { w.state.encounter!.positions[iselin] = at(10, 5); w.touch() })
    expect(t.look((w) => w.distance(iselin, victim))).toBeGreaterThanOrEqual(30)
  })
  it('one sees to the bottom only from the edge', () => {
    const { t, victim, iselin } = trapped()
    const line = () => t.look((w) => space.hasLine(space.map(w), space.squaresOf(w, iselin), space.squaresOf(w, victim)))
    expect(line()).toBe(false)
    t.edit((w) => { w.state.encounter!.positions[iselin] = at(11, 5); w.touch() })
    expect(line()).toBe(true)
  })
  it('a fireball at the rim reaches 20 feet down, and not 30', () => {
    for (const [level, burnt] of [[4, true], [6, false]] as const) {
      const { t, victim, iselin } = trapped('pit', level)
      const caught = t.look((w) => {
        const p = { actor: iselin, action: w.content.action('action.fireball'), casterLevel: 6 }
        return caughtBy(w, p, { at: at(9, 5) }).includes(victim)
      })
      expect(caught).toBe(burnt)
    }
  })
  it('climbing takes a stand first, then DC 25, a quarter of the speed each time', () => {
    const { t, victim, climb, ready, down } = trapped()
    t.turnOf(victim)
    expect(t.refused({ type: 'use', actor: victim, action: 'action.climb-out' })).toBe('has to stand up first')
    ready()
    t.edit((w) => { w.creature(victim).skills['climb'] = 8 })
    const bonus = t.stat(victim, 'skill.climb')
    t.dice(25 - bonus)
    climb()
    expect(down()).toBe(22.5)
    expect(t.look((w) => w.rule(victim, 'loses-dex'))).toBe(true)
    t.dice(24 - bonus)
    climb()
    expect(down()).toBe(22.5)
    ready()
    t.dice(20 - bonus)
    climb()
    expect(down()).toBe(30)
  })
  it('a spider just walks out', () => {
    const { t, dig, ready, climb, down } = setup('creature.giant-spider')
    t.dice(2)
    dig()
    ready()
    climb()
    expect([down(), t.happened('check')[0]!.natural]).toEqual([null, 10])
  })
  it('a blow on the wall takes another check, or down they go', () => {
    const { t, victim, far, down } = trapped()
    t.edit((w) => { const p = w.state.encounter!.positions[victim]!; w.state.encounter!.positions[victim] = { ...p, down: { ...p.down!, feet: 10 } }; w.touch() })
    t.dice(1, 3, 3)
    t.edit((w) => w.damage({ target: victim, source: far, parts: [{ amount: 1, type: 'piercing', label: 'arrow' }] }))
    expect(down()).toBe(30)
    expect(t.happened('moved').at(-1)).toMatchObject({ kind: 'slips' })
  })
  it('when it closes, everybody comes up where they are', () => {
    const { t, victim, down, square } = trapped()
    const before = square()
    t.edit((w) => w.ground.clear(['8,4', '9,4', '8,5', '9,5']))
    expect([down(), square(), t.has(victim, 'feature.in-a-pit'), t.happened('moved').at(-1)!.kind]).toEqual([null, before, false, 'lifted'])
  })
  it('a victory gets everybody out', () => {
    const { t, victim, far, down, iselin } = setup()
    t.edit((w) => { w.state.encounter!.positions[iselin] = at(8, 5); w.state.encounter!.positions[victim] = at(14, 5); w.touch() })
    t.dice(2)
    t.edit((w) => w.ground.pour('ground.pit', ['8,4', '9,4', '8,5', '9,5'], { source: victim, state: { casterLevel: 3, dc: 30 } }))
    expect(down(iselin)).toBe(10)
    t.edit((w) => { for (const id of [victim, far]) w.damage({ target: id, source: iselin, parts: [{ amount: 900, type: 'force', label: 'x' }] }) })
    t.turnOf(iselin)
    if (t.state.encounter!.winner === null) t.do({ type: 'end-turn', actor: iselin })
    expect([t.state.encounter!.winner !== null, down(iselin)]).toEqual([true, null])
  })
})

describe('the worse ones', () => {
  const round = (t: Table) => { const n = t.state.encounter!.round; while (t.state.encounter!.round === n) t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature }) }
  it('spikes: 2d6 on landing, 1d6 for each round on the wall, DC 20, and 50 feet at the most', () => {
    const { t, dig, hurt, climb, ready, victim, down } = setup()
    t.dice(2, 1, 1, 1, 4, 5)
    dig('spiked-pit')
    expect(hurt()).toEqual([3, 9])
    ready()
    t.edit((w) => { w.creature(victim).skills['climb'] = 8 })
    t.dice(4, 20 - t.stat(victim, 'skill.climb'), 19)
    climb()
    expect([hurt(), down()]).toEqual([[4], 22.5])
    climb()
    expect(hurt()).toEqual([])
    const deep = setup()
    deep.t.dice(2)
    deep.dig('spiked-pit', 15)
    expect(deep.down()).toBe(50)
  })
  it('acid: the pool takes 10 feet off the fall and burns for 2d6 each round, but not on the wall', () => {
    const { t, dig, hurt, victim } = setup()
    t.dice(2, 1, 1, 3, 4)
    dig('acid-pit')
    expect(hurt()).toEqual([2, 7])
    const before = t.hp(victim)
    round(t)
    round(t)
    expect(t.hp(victim)).toBeLessThan(before)
    t.edit((w) => { const p = w.state.encounter!.positions[victim]!; w.state.encounter!.positions[victim] = { ...p, down: { ...p.down!, feet: 20 } }; w.touch() })
    const dry = t.hp(victim)
    round(t)
    expect(t.hp(victim)).toBe(dry)
  })
  it('hungry: 4d6 for everybody inside, half with a save', () => {
    const { t, dig, hurt } = setup()
    t.dice(2, 1, 1, 1, 6, 6, 6, 6, 20)
    dig('hungry-pit')
    expect(hurt()).toEqual([3, 12])
  })
})

describe('what is known beforehand', () => {
  it('a walk into it and a stop beside it are both risky, two squares away is not', () => {
    const { t, dig, victim } = setup('creature.orc', [12, 5])
    dig()
    t.turnOf(victim)
    const moves = t.look((w) => optionsFor(w, victim).moves)
    const harmful = (x: number, y: number) => moves.find((m) => m.at.x === x && m.at.y === y)?.harmful
    expect([harmful(9, 5), harmful(10, 5), harmful(11, 5)]).toEqual([true, true, false])
    const [edge] = t.look((w) => perilsOn(w, victim, [at(11, 5), at(10, 5)]))
    // DC 15 with +2, Reflex +0: 12 of 20 faces fail. The fall itself is 3d6.
    expect(edge!.harms[victim]).toMatchObject({ chance: 0.6, stuck: true })
    expect(Math.abs(edge!.harms[victim]!.damage - 10.5 * 0.6)).toBeLessThan(1)
  })
  it('the spell says before the cast whom it takes, friends too', () => {
    const { t, iselin, victim } = setup()
    const { who } = groundPreview({ ...t.state, encounter: { ...t.state.encounter!, positions: { ...t.state.encounter!.positions, [iselin]: at(8, 4) } } }, content, { actor: iselin, action: content.action('action.create-pit'), aim: { at: at(9, 5) }, casterLevel: 6, dc: 15, tags: [], level: 2 })!
    expect(who[victim]!.harm).toMatchObject({ chance: 0.7, stuck: true, also: ['Prone', 'In a Pit'] })
    expect(who[iselin]!.harm!.chance).toBeGreaterThan(0)
  })
})
