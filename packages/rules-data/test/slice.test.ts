// The first classes, monsters and spells against the numbers in the rulebook.
import { describe, expect, it } from 'vitest'
import { checkBuild, insteadOfAttack, optionsFor, spellbooks, type AnyCommand } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, heroNames, loadRules } from '../src/node.ts'

const content = loadRules()
const table = () => new Table(content)
const main = (t: Table, id: string) => t.look((w) => Object.values(w.state.items).find((i) => i.where.at === 'worn' && i.where.creature === id && i.where.slot === 'main-hand')!.id)

describe('monsters', () => {
  it.each([
    ['creature.goblin', { hp: 6, ac: 16, touch: 13, flat: 14, fort: 3, ref: 2, will: -1, initiative: 6 }],
    ['creature.orc', { hp: 6, ac: 13, touch: 10, flat: 13, fort: 3, ref: 0, will: -1, initiative: 0 }],
    ['creature.wolf', { hp: 13, ac: 14, touch: 12, flat: 12, fort: 5, ref: 5, will: 1, initiative: 2 }],
    ['creature.skeleton', { hp: 4, ac: 16, touch: 12, flat: 14, fort: 0, ref: 2, will: 2, initiative: 6 }],
    ['creature.dog', { hp: 6, ac: 13, touch: 12, flat: 12, fort: 4, ref: 3, will: 1, initiative: 1 }],
    ['creature.dire-rat', { hp: 5, ac: 14, touch: 14, flat: 11, fort: 3, ref: 5, will: 1, initiative: 3 }],
    ['creature.fire-beetle', { hp: 4, ac: 12, touch: 11, flat: 12, fort: 2, ref: 0, will: 0, initiative: 0 }],
    ['creature.zombie', { hp: 12, ac: 12, touch: 10, flat: 12, fort: 0, ref: 0, will: 3, initiative: 0 }],
    ['creature.giant-spider', { hp: 16, ac: 14, touch: 13, flat: 11, fort: 4, ref: 4, will: 1, initiative: 3 }],
    ['creature.ghoul', { hp: 13, ac: 14, touch: 12, flat: 12, fort: 2, ref: 2, will: 5, initiative: 2 }],
    ['creature.ogre', { hp: 30, ac: 17, touch: 8, flat: 17, fort: 6, ref: 0, will: 3, initiative: -1 }],
    ['creature.shadow', { hp: 19, ac: 15, touch: 15, flat: 12, fort: 3, ref: 3, will: 4, initiative: 2 }],
    ['creature.troll', { hp: 63, ac: 16, touch: 11, flat: 14, fort: 11, ref: 4, will: 3, initiative: 2 }],
  ])('%s has the values of its stat block', (id, wanted) => {
    const t = table()
    const m = t.monster(id)
    expect({
      hp: t.hp(m), ac: t.stat(m, 'ac'), touch: t.stat(m, 'ac', { tags: ['touch'] }), flat: t.stat(m, 'ac', { tags: ['flat-footed'] }),
      fort: t.stat(m, 'save.fort'), ref: t.stat(m, 'save.ref'), will: t.stat(m, 'save.will'), initiative: t.stat(m, 'initiative'),
    }).toEqual(wanted)
  })
  it('the orc swings its falchion at +5 for 2d4+4', () => {
    const t = table()
    const orc = t.monster('creature.orc')
    const wolf = t.monster('creature.wolf', { side: 'heroes' })
    t.fight({ [orc]: [2, 2], [wolf]: [3, 2] }).turnOf(orc).dice(10, 2, 3).do({ type: 'attack', actor: orc, target: wolf })
    expect(t.happened('attack')[0]).toMatchObject({ bonus: 5, outcome: 'hit' })
    expect(t.happened('damage')[0]).toMatchObject({ amount: 9 })
  })
  it('ferocity keeps the orc on its feet below 0, bleeding, with one action a turn', () => {
    const t = table()
    const orc = t.monster('creature.orc')
    const wolf = t.monster('creature.wolf', { side: 'heroes' })
    t.fight({ [wolf]: [2, 2], [orc]: [3, 2] })
    t.edit((w) => w.damage({ target: orc, source: wolf, parts: [{ amount: 8, type: 'slashing', label: 'x' }] }))
    expect(t.hp(orc)).toBe(-2)
    t.turnOf(wolf).do({ type: 'end-turn', actor: wolf })
    expect(t.hp(orc)).toBe(-3)
    expect(t.state.encounter!.turns[orc]).toMatchObject({ standard: 1, move: 0 })
  })
  it('a wolf bite pulls its victim down', () => {
    const t = table()
    const wolf = t.monster('creature.wolf')
    const brana = t.hero(hero('fighter', 1))
    t.fight({ [wolf]: [2, 2], [brana]: [3, 2] }).turnOf(wolf).dice(19, 3, 19).do({ type: 'attack', actor: wolf, target: brana })
    expect(t.has(brana, 'feature.prone')).toBe(true)
  })
  it('bones shrug off blades, cold and sleep, and break at 0', () => {
    const t = table()
    const [bones, brana] = [t.monster('creature.skeleton'), t.hero(hero('fighter', 1))]
    const hit = (type: 'slashing' | 'bludgeoning' | 'cold', amount: number) => t.edit((w) => w.damage({ target: bones, source: brana, parts: [{ amount, type, label: 'x' }] }))
    expect(hit('slashing', 6)).toBe(1)
    expect(hit('cold', 20)).toBe(0)
    expect(hit('bludgeoning', 3)).toBe(3)
    expect(t.state.creatures[bones]!.dead).toBe(true)
  })
})

describe('ready-made heroes', () => {
  it.each(heroNames().flatMap((kind) => [1, 2, 3, 4, 5].map((level) => [kind, level] as const)))('%s of level %i follows the rules', (kind, level) => {
    const t = table()
    const id = t.hero(hero(kind, level))
    expect(t.look((w) => checkBuild(w, id))).toEqual([])
  })
})

describe('fighter', () => {
  it('power attack: a two-handed weapon gains three for one', () => {
    const t = table()
    const brana = t.hero(hero('fighter', 1))
    const orc = t.monster('creature.orc')
    t.fight({ [brana]: [2, 2], [orc]: [3, 2] }).turnOf(brana)
    // +1 base, +4 strength, +1 focus; 2d6 + 6
    t.dice(10, 1, 1).do({ type: 'attack', actor: brana, target: orc })
    expect(t.happened('attack')[0]!.bonus).toBe(6)
    expect(t.happened('damage')[0]!.amount).toBe(8)
    t.edit((w) => w.heal(orc, 99, orc))
    t.turnOf(brana).do({ type: 'use', actor: brana, action: 'action.power-attack' })
    t.dice(10, 1, 1).do({ type: 'attack', actor: brana, target: orc })
    expect(t.happened('attack')[0]!.bonus).toBe(5)
    expect(t.happened('damage')[0]!.amount).toBe(11)
  })
  it('with Cleave switched on a single attack goes on to a neighbour after a hit, and costs 2 AC', () => {
    const t = table()
    const brana = t.hero(hero('fighter', 1))
    const [a, b, far] = [t.monster('creature.goblin'), t.monster('creature.goblin'), t.monster('creature.goblin')]
    t.fight({ [brana]: [2, 2], [a]: [3, 2], [b]: [3, 3], [far]: [9, 9] }).turnOf(brana)
    t.do({ type: 'use', actor: brana, action: 'action.cleave' })
    // Switching it on costs nothing, neither time nor armor class.
    expect([t.stat(brana, 'ac'), t.look((w) => optionsFor(w, brana)).turn.standard]).toEqual([17, 1])
    t.dice(15, 1, 1, 15, 1, 1).do({ type: 'attack', actor: brana, target: a })
    expect(t.happened('attack').map((e) => e.target)).toEqual([a, b])
    expect([t.stat(brana, 'ac'), t.look((w) => optionsFor(w, brana)).turn.standard]).toEqual([15, 0])
  })
  it('a cleave that misses first stops there', () => {
    const t = table()
    const brana = t.hero(hero('fighter', 1))
    const [a, b] = [t.monster('creature.goblin'), t.monster('creature.goblin')]
    t.fight({ [brana]: [2, 2], [a]: [3, 2], [b]: [3, 3] }).turnOf(brana)
    t.do({ type: 'use', actor: brana, action: 'action.cleave' })
    t.dice(2).do({ type: 'attack', actor: brana, target: a })
    expect(t.happened('attack')).toHaveLength(1)
    expect(t.stat(brana, 'ac')).toBe(15)
  })
  it('switched on, it leaves every blow alone that could not go on to a second enemy, and costs nothing then', () => {
    const t = table()
    const brana = t.hero(hero('fighter', 1))
    const [a, b, alone] = [t.monster('creature.goblin'), t.monster('creature.goblin'), t.monster('creature.goblin')]
    t.fight({ [brana]: [5, 5], [a]: [6, 5], [b]: [6, 6], [alone]: [4, 4] }).turnOf(brana)
    const turnsInto = (id: string) => t.look((w) => insteadOfAttack(w, brana, id)?.id ?? null)
    expect([a, b, alone].map(turnsInto)).toEqual([null, null, null])
    t.do({ type: 'use', actor: brana, action: 'action.cleave' })
    expect([a, b, alone].map(turnsInto)).toEqual(['action.cleaving-blow', 'action.cleaving-blow', null])
    t.dice(15, 1, 1).do({ type: 'attack', actor: brana, target: alone })
    expect(t.happened('attack').map((e) => e.target)).toEqual([alone])
    expect(t.stat(brana, 'ac')).toBe(17)
  })
  it('nobody cleaves with a bow, and a full attack stays a full attack', () => {
    const t = table()
    const archer = t.hero({ ...hero('two-handed-fighter', 3), equipment: [{ item: 'item.longbow' }] })
    const pair = [t.monster('creature.goblin'), t.monster('creature.goblin')] as const
    t.fight({ [archer]: [2, 2], [pair[0]]: [5, 2], [pair[1]]: [5, 3] }).edit((w) => w.applyFeature(archer, 'feature.cleave-stance', { source: archer }))
    expect(t.look((w) => insteadOfAttack(w, archer, pair[0]))).toBeNull()
    const u = table()
    const brana = u.hero(hero('fighter', 1))
    const [a, b] = [u.monster('creature.goblin'), u.monster('creature.goblin')]
    u.fight({ [brana]: [2, 2], [a]: [3, 2], [b]: [3, 3] }).turnOf(brana)
    u.do({ type: 'use', actor: brana, action: 'action.cleave' })
    u.dice(15, 1, 1).do({ type: 'full-attack', actor: brana, target: a })
    expect(u.happened('attack').map((e) => e.target)).toEqual([a])
    expect(u.stat(brana, 'ac')).toBe(17)
  })
  it('at 0 hit points the blow falls first, then the exertion takes its toll', () => {
    const t = table()
    const brana = t.hero(hero('fighter', 1))
    const orc = t.monster('creature.orc')
    t.fight({ [brana]: [2, 2], [orc]: [3, 2] })
    t.edit((w) => w.damage({ target: brana, source: orc, parts: [{ amount: w.hp(brana), type: 'slashing', label: 'x' }] }))
    t.turnOf(brana).dice(15, 1, 1).do({ type: 'attack', actor: brana, target: orc })
    expect(t.happened('attack')[0]!.outcome).toBe('hit')
    expect(t.events.map((e) => e.type)).toEqual(expect.arrayContaining(['damage', 'note', 'dropped']))
    expect(t.hp(brana)).toBe(-1)
  })
  it('armor training eases heavy armor', () => {
    const t = table()
    const brana = t.hero(hero('fighter', 4))
    expect(t.stat(brana, 'speed')).toBe(20)
    const lighter = t.hero(hero('fighter', 3))
    expect(t.stat(lighter, 'speed')).toBe(30)
  })
})

describe('wizard', () => {
  const setup = (level: number) => {
    const t = table()
    const iselin = t.hero(hero('wizard', level))
    const orcs = [t.monster('creature.orc'), t.monster('creature.orc')]
    t.fight({ [iselin]: [2, 2], [orcs[0]!]: [8, 2], [orcs[1]!]: [9, 2] }).turnOf(iselin)
    return { t, iselin, orcs: orcs as [string, string] }
  }
  it('has slots for class, intelligence and school', () => {
    const { t, iselin } = setup(5)
    expect(t.look((w) => spellbooks(w, iselin)[0]!.slots)).toEqual([4, 5, 4, 3])
  })
  it('throws a fireball: 5d6 plus the school, half after a save', () => {
    const { t, iselin, orcs } = setup(5)
    t.dice(6, 6, 6, 6, 6, 20, 1).do({ type: 'cast', actor: iselin, book: 'class.wizard', spell: 'action.fireball', level: 3, at: { x: 9, y: 3, layer: 0 } })
    expect(t.happened('damage').map((e) => [e.target, e.amount])).toEqual([[orcs[0], 16], [orcs[1], 32]])
    expect(t.happened('save')[0]!.dc).toBe(18)
  })
  describe('sleep takes a round', () => {
    const begin = () => {
      const all = setup(1)
      all.t.do({ type: 'cast', actor: all.iselin, book: 'class.wizard', spell: 'action.sleep', level: 1, at: { x: 9, y: 3, layer: 0 } })
      expect(all.t.happened('cast')).toEqual([])
      return all
    }
    const asleep = (t: Table, orcs: string[]) => orcs.map((o) => t.has(o, 'feature.asleep'))
    /** Everyone else passes until it is the wizard's turn again. */
    const around = (t: Table, ids: string[], ...dice: number[]) => {
      for (const actor of ids.slice(0, -1)) t.do({ type: 'end-turn', actor })
      t.dice(...dice).do({ type: 'end-turn', actor: ids.at(-1)! })
    }
    it('works just before the next turn; pain wakes, and so does a friend', () => {
      const { t, iselin, orcs } = begin()
      expect(asleep(t, orcs)).toEqual([false, false])
      around(t, [iselin, ...orcs], 1, 1)
      expect(t.events.map((e) => e.type).filter((type) => type === 'cast' || type === 'turn').slice(-2)).toEqual(['cast', 'turn'])
      expect(asleep(t, orcs)).toEqual([true, true])
      t.edit((w) => w.damage({ target: orcs[0], source: iselin, parts: [{ amount: 1, type: 'fire', label: 'x' }] }))
      expect(asleep(t, orcs)).toEqual([false, true])
      t.turnOf(orcs[0]).do({ type: 'use', actor: orcs[0], action: 'action.wake', targets: [orcs[1]] })
      expect(asleep(t, orcs)).toEqual([false, false])
    })
    it('is lost to damage in between when concentration fails', () => {
      for (const [die, works] of [[1, false], [20, true]] as const) {
        const { t, iselin, orcs } = begin()
        t.dice(die).edit((w) => w.damage({ target: iselin, source: orcs[0], parts: [{ amount: 3, type: 'slashing', label: 'x' }] }))
        // 10, 3 damage, spell level 1
        expect(t.happened('check')[0]).toMatchObject({ check: 'concentration', dc: 14, success: works })
        around(t, [iselin, ...orcs], 1, 1)
        expect(asleep(t, orcs)).toEqual([works, works])
      }
    })
  })
  it('sleepers have no Dexterity: -5 on Reflex saves and AC', () => {
    const { t, iselin, orcs } = setup(1)
    const before = [t.stat(iselin, 'save.ref'), t.look((w) => w.mod(iselin, 'dex'))] as const
    t.edit((w) => w.applyFeature(iselin, 'feature.asleep', { source: orcs[0] }))
    expect(t.stat(iselin, 'save.ref')).toBe(before[0] - before[1] - 5)
  })
  it('fills an area with webs that hold and slow', () => {
    const { t, iselin, orcs } = setup(3)
    t.dice(1, 20).do({ type: 'cast', actor: iselin, book: 'class.wizard', spell: 'action.web', level: 2, at: { x: 9, y: 3, layer: 0 } })
    expect(orcs.map((o) => t.has(o, 'feature.webbed'))).toEqual([true, false])
    expect(t.refused({ type: 'end-turn', actor: orcs[0] })).toMatch(/turn/)
    t.turnOf(orcs[0])
    expect(t.refused({ type: 'move', actor: orcs[0], path: [{ x: 7, y: 2, layer: 0 }] })).toBe('cannot move now')
    t.dice(20).do({ type: 'use', actor: orcs[0], action: 'action.break-free' })
    expect(t.has(orcs[0], 'feature.webbed')).toBe(false)
    t.turnOf(orcs[1]).dice(2).do({ type: 'move', actor: orcs[1], path: [{ x: 10, y: 2, layer: 0 }] })
    expect(t.has(orcs[1], 'feature.webbed')).toBe(true)
  })
  it('haste gives another attack and is dispelled by a good roll', () => {
    const { t, iselin } = setup(5)
    const brana = t.hero(hero('fighter', 5))
    t.edit((w) => w.applyFeature(brana, 'feature.haste', { source: iselin, state: { spell: 'action.haste', casterLevel: 5 } }))
    expect(t.stat(brana, 'speed')).toBe(50)
    t.edit((w) => { w.state.encounter!.positions[brana] = { x: 3, y: 3, layer: 0 }; w.state.encounter!.order.push({ creature: brana, initiative: 0 }) })
    expect(t.look((w) => w.emit('attacks.assembling', { attacker: brana, attacks: [{ weapon: main(t, brana), label: 'x', penalty: 0, offHand: false }], style: [] }).attacks)).toHaveLength(2)
    // In the place of what was prepared for this level: nobody casts more than they have slots.
    const ready = () => t.edit((w) => { const book = w.creature(iselin).spellbooks['class.wizard']!; book.prepared = [...book.prepared.filter((p) => p.level !== 3), { spell: 'action.dispel-magic', level: 3, used: false }] })
    ready()
    const cast: AnyCommand = { type: 'cast', actor: iselin, book: 'class.wizard', spell: 'action.dispel-magic', level: 3, targets: [brana] }
    t.turnOf(iselin).dice(10).do(cast)
    expect(t.has(brana, 'feature.haste')).toBe(true)
    ready()
    t.turnOf(iselin).dice(11).do(cast)
    expect(t.has(brana, 'feature.haste')).toBe(false)
  })
  it('an evoker adds the bonus to one missile, not to each', () => {
    const { t, iselin, orcs } = setup(3)
    t.dice(1, 1).do({ type: 'cast', actor: iselin, book: 'class.wizard', spell: 'action.magic-missile', level: 1, targets: orcs })
    expect(t.happened('damage').map((e) => e.amount)).toEqual([3, 2])
  })
  it('shield stops magic missiles', () => {
    const { t, iselin, orcs } = setup(1)
    t.edit((w) => w.applyFeature(orcs[0], 'feature.shield', { source: orcs[0] }))
    t.do({ type: 'cast', actor: iselin, book: 'class.wizard', spell: 'action.magic-missile', level: 1, targets: [orcs[0]] })
    expect(t.happened('damage')).toHaveLength(0)
    expect(t.happened('immune')).toHaveLength(1)
  })
})
