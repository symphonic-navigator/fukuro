// The grounds of the rulebook. Web: 2d4 in flaming webs. Oil: burns two rounds for 1d3. Grease: DC 10 Acrobatics, or Reflex. Smoke: concealment, 20 %.
import { describe, expect, it } from 'vitest'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const at = (x: number, y: number) => ({ x, y, layer: 0 })
const row = (y: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `${from + i},${y}`)
function setup(level = 5) {
  const t = new Table(content)
  const iselin = t.hero(hero('wizard', level))
  const [near, far] = [t.monster('creature.orc'), t.monster('creature.orc')] as [string, string]
  t.fight({ [iselin]: [2, 5], [near]: [9, 5], [far]: [18, 18] }).turnOf(iselin)
  const lying = (square: string) => t.look((w) => w.ground.at(square).map((p) => p.ground.id.slice(7)))
  const lay = (ground: string, squares: string[]) => t.edit((w) => w.ground.lay(`ground.${ground}`, squares))
  const touch = (type: string, squares: string[], amount = 0) => t.edit((w) => w.ground.touch({ type, squares, amount }))
  const cast = (spell: string, level: number, target: object) => t.do({ type: 'cast', actor: iselin, book: 'class.wizard', spell: `action.${spell}`, level, ...target } as never)
  const round = () => { for (const { creature } of t.state.encounter!.order.slice(t.state.encounter!.current)) if (t.state.encounter!.order[t.state.encounter!.current]?.creature === creature) t.do({ type: 'end-turn', actor: creature }) }
  const hurt = () => t.happened('damage').map((e) => [e.target, e.amount])
  return { t, iselin, near, far, lying, lay, touch, cast, round, hurt }
}

describe('webs', () => {
  it('burn away one square a round, with 2d4 for whoever is in them, and set them free', () => {
    const { t, near, lying, cast, touch, hurt, round } = setup()
    t.dice(1)
    cast('web', 2, { at: at(9, 5) })
    expect([lying('9,5'), lying('9,8')]).toEqual([['web'], ['web']])
    expect(t.has(near, 'feature.webbed')).toBe(true)
    t.edit((w) => { w.creature(near).damage = 0 })
    t.dice(1, 2)
    touch('fire', ['9,5'])
    expect(hurt()).toEqual([[near, 3]])
    expect(t.has(near, 'feature.webbed')).toBe(false)
    expect([lying('9,5'), lying('9,6'), lying('9,7')]).toEqual([['burning-web'], ['web'], ['web']])
    round()
    expect([lying('9,5'), lying('9,6'), lying('9,7')]).toEqual([[], ['burning-web'], ['web']])
  })
  it('a fire spell burns all of them it reaches', () => {
    const { lying, cast, t, iselin } = setup()
    cast('web', 2, { at: at(9, 5) })
    t.turnOf(iselin)
    cast('fireball', 3, { at: at(9, 5) })
    expect([lying('9,5'), lying('9,8')]).toEqual([['burning-web'], ['burning-web']])
  })
})
describe('oil', () => {
  it('catches fire all at once, and burns two rounds for 1d3', () => {
    const { t, near, lay, lying, touch, hurt, round } = setup()
    lay('oil', row(5, 7, 12))
    t.dice(3)
    touch('fire', ['12,5'])
    expect(row(5, 7, 12).map(lying)).toEqual(Array(6).fill(['burning-oil']))
    expect(hurt()).toEqual([[near, 3]])
    round()
    expect(lying('7,5')).toEqual(['burning-oil'])
    round()
    expect(lying('7,5')).toEqual([])
  })
})
describe('slippery ground', () => {
  // `first`: what the d20 of the check has to come to, and then that of the save.
  const cross = ([check, ...more]: number[], who: 'oil' | 'ice' = 'oil') => {
    const all = setup()
    const { t, near, lay } = all
    const bonus = t.stat(near, 'skill.acrobatics')
    lay(who, row(5, 10, 12))
    t.turnOf(near).dice(check! - bonus, ...more).do({ type: 'move', actor: near, path: [at(10, 5), at(11, 5)] })
    return { ...all, x: t.state.encounter!.positions[near]!.x, prone: t.look((w) => w.rule(near, 'prone')), checks: t.happened('check').map((e) => e.dc) }
  }
  it('needs one check of DC 10 a round', () => {
    expect(cross([10])).toMatchObject({ x: 11, prone: false, checks: [10] })
  })
  it('whoever fails gets no further, and falls unless they save', () => {
    const { t, near, ...it } = cross([9, 10])
    expect(it).toMatchObject({ x: 10, prone: false })
    expect(t.refused({ type: 'move', actor: near, path: [at(11, 5)] })).toBe('cannot move now')
    expect(cross([9, 9])).toMatchObject({ x: 10, prone: true })
  })
  it('five or more below: they fall without a save', () => { expect(cross([5, 20])).toMatchObject({ x: 10, prone: true }) })
  it('ice makes Acrobatics harder by 5, for as long as somebody is on it', () => {
    const { t, near, lay } = setup()
    const before = t.stat(near, 'skill.acrobatics')
    lay('ice', ['9,5'])
    expect(t.stat(near, 'skill.acrobatics')).toBe(before - 5)
    expect(cross([10], 'ice')).toMatchObject({ x: 11, prone: false })
    expect(cross([9, 10], 'ice')).toMatchObject({ x: 10, prone: false })
  })
  it('the spell Grease covers four squares, and its DC is that of the spell', () => {
    const { t, iselin, near, lying } = setup()
    t.edit((w) => { w.creature(iselin).spellbooks['class.wizard']!.prepared.unshift({ spell: 'action.grease', level: 1, used: false }) })
    const dc = t.look((w) => 10 + 1 + w.mod(iselin, 'int'))
    t.dice(dc - 1).do({ type: 'cast', actor: iselin, book: 'class.wizard', spell: 'action.grease', level: 1, at: at(9, 5) })
    expect(['8,4', '9,4', '8,5', '9,5', '10,5'].map((s) => lying(s))).toEqual([['grease'], ['grease'], ['grease'], ['grease'], []])
    expect(t.look((w) => w.rule(near, 'prone'))).toBe(true)
    expect(content.ground('ground.grease').touched).toEqual({})
  })
})
describe('water, ice and steam', () => {
  it('water puts out flames, freezes, and boils away', () => {
    const { t, near, lay, lying, touch } = setup()
    t.edit((w) => w.applyFeature(near, 'feature.burning', { source: near }))
    lay('water', row(5, 8, 10))
    expect(t.has(near, 'feature.burning')).toBe(false)
    touch('cold', ['8,5'])
    touch('fire', ['10,5'])
    expect(row(5, 8, 10).map(lying)).toEqual([['ice'], ['water'], ['steam']])
    touch('fire', ['8,5'])
    expect(lying('8,5')).toEqual(['water'])
  })
  it('carries lightning to everybody in it, for half', () => {
    const { near, lay, touch, hurt } = setup()
    lay('water', row(5, 5, 9))
    touch('electricity', ['5,5'], 9)
    expect(hurt()).toEqual([[near, 4]])
  })
  it('steam hides whoever is in it from one blow in five', () => {
    const { t, near, lay } = setup()
    lay('steam', ['9,5'])
    expect(t.look((w) => w.modifiers(near, 'miss-chance').map((m) => m.value))).toEqual([20])
  })
  it('a fire goes out in water, and is gone when it gets cold', () => {
    const { t, lay, lying, touch } = setup()
    lay('fire', ['5,5', '6,5'])
    t.edit((w) => w.ground.pour('ground.water', ['5,5']))
    touch('cold', ['6,5'])
    expect([lying('5,5'), lying('6,5')]).toEqual([['steam'], []])
  })
})

describe('lava', () => {
  it('does 20d6 to whoever is in it, and water does not put it out', () => {
    const { t, near, lay, touch, lying } = setup()
    lay('lava', ['10,5', '11,5'])
    t.dice(...Array.from({ length: 20 }, () => 1))
    t.edit((w) => { w.creature(near).damage = -40; w.state.encounter!.positions[near] = at(10, 5) })
    while (t.hp(near) >= 46 && t.state.encounter!.round < 3) t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
    expect(t.state.creatures[near]!.damage).toBe(-20)
    touch('water', ['10,5'])
    expect(lying('10,5')).toEqual(['lava'])
  })
})
