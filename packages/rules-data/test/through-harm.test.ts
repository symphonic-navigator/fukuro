// Walking past and through bad ground in a fight, and what a spell would make of the ground. A fighter in light armor walks 30 feet with one action.
import { describe, expect, it } from 'vitest'
import { Table } from '@fukuro/rules/testing'
import { groundPreview, look, optionsFor, perilsOn, type Point } from '@fukuro/rules'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const at = (x: number, y: number): Point => ({ x, y, layer: 0 })
function setup(own: [number, number] = [2, 5]) {
  const t = new Table(content)
  const iselin = t.hero(hero('wizard', 5))
  const [orc, far] = [t.monster('creature.orc'), t.monster('creature.orc')] as [string, string]
  t.fight({ [iselin]: own, [orc]: [9, 5], [far]: [15, 9] })
  t.edit((w) => { w.state.encounter!.current = w.state.encounter!.order.findIndex((o) => o.creature === iselin) })
  const lay = (ground: string, squares: string[]) => t.edit((w) => { w.ground.lay(`ground.${ground}`, squares) })
  const options = () => look(t.state, content, (w) => optionsFor(w, iselin))
  const to = (x: number, y: number) => options().moves.find((m) => m.at.x === x && m.at.y === y)
  const cast = (spell: string, place: Point, casterLevel = 5) => groundPreview(t.state, content, { actor: iselin, action: content.action(spell), aim: { at: place }, casterLevel, dc: 15, level: 3, tags: [] })
  return { t, iselin, orc, far, lay, options, to, cast }
}
const column = (x: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `${x},${from + i}`)

describe('ways in a fight', () => {
  it('lead around a fire, and through it only where nothing else reaches', () => {
    const { lay, to, options } = setup()
    expect(to(4, 5)).toMatchObject({ cost: 10, harmful: false })
    lay('fire', column(3, 4, 6))
    // Around the end of it: two diagonals and two straight ones, 5 + 10 + 5 + 5 or a little more, never less than 10.
    const around = to(4, 5)!
    expect(around.harmful).toBe(false)
    expect(around.cost).toBeGreaterThan(10)
    expect(around.path.some((p) => p.x === 3 && p.y >= 4 && p.y <= 6)).toBe(false)
    expect(to(3, 5)).toMatchObject({ harmful: true })
    expect(options().shortcuts.every((m) => m.harmful)).toBe(true)
  })
  it('say so when the way around takes both actions and the way through only one', () => {
    const { lay, to, options } = setup()
    lay('fire', column(3, 0, 9))
    const around = to(5, 5)
    const quick = options().shortcuts.find((m) => m.at.x === 5 && m.at.y === 5)
    if (around && !around.harmful) expect([around.actions, quick?.actions]).toEqual([2, 1])
    else expect(around).toMatchObject({ harmful: true, actions: 1 })
  })
  it('nothing is different where nothing is bad', () => {
    const { lay, options } = setup()
    const before = JSON.stringify(options().moves)
    lay('steam', ['12,12'])
    expect([JSON.stringify(options().moves), options().shortcuts]).toEqual([before, []])
  })
  it('whoever stands in it walks out, and only staying in it costs again', () => {
    const { t, iselin, lay, to } = setup()
    lay('fire', ['2,5', '3,5', '4,5'])
    expect(to(5, 5)).toMatchObject({ cost: 15, harmful: false })
    expect(to(4, 5)).toMatchObject({ harmful: true })
    expect(look(t.state, content, (w) => [perilsOn(w, iselin, [at(3, 5), at(4, 5), at(5, 5)]).length, perilsOn(w, iselin, [at(3, 5)]).map((p) => p.name)])).toEqual([0, ['Fire']])
  })
})
describe('what a spell makes of the ground', () => {
  it('fire on oil burns, and tells whom', () => {
    const { t, orc, far, lay, cast } = setup()
    lay('oil', ['9,5', '10,5'])
    const before = JSON.stringify(t.state)
    const seen = cast('action.fireball', at(9, 5), 1)!
    expect(seen.changes).toEqual([{ from: 'ground.oil', to: 'ground.burning-oil', squares: ['9,5', '10,5'] }])
    // 1d3 is 2 on average.
    expect(seen.who[orc]).toMatchObject({ now: { damage: 2, types: ['fire'] } })
    expect(seen.who[far]).toBeUndefined()
    expect(JSON.stringify(t.state)).toBe(before)
  })
  it('lightning runs through the whole pool, to those the spell itself does not strike', () => {
    const { far, lay, cast } = setup()
    lay('water', ['9,5', '10,6', '11,7', '12,8', '13,9', '14,9', '15,9', '9,6', '10,7', '11,8', '12,9'])
    const seen = cast('action.lightning-bolt', at(9, 5))!
    // 5d6 is 20 on average here (4 a die), half of it runs on.
    expect(seen.who[far]!.now).toEqual({ damage: 10, types: ['electricity'] })
  })
  it('grease is poured out where there was nothing', () => {
    const { cast, orc } = setup()
    const seen = cast('action.grease', at(9, 5))!
    expect(seen.changes.map(({ from, to }) => [from, to])).toEqual([[null, 'ground.grease']])
    expect(seen.who[orc]!.harm!.also).toEqual(expect.arrayContaining(['Prone']))
  })
  it('says nothing where the ground stays as it is', () => {
    const { lay, cast } = setup()
    expect(cast('action.fireball', at(9, 5))).toBeNull()
    lay('fire', ['2,2'])
    expect(cast('action.fireball', at(12, 5))).toBeNull()
  })
  it('tells why where the deed is refused, instead of breaking', () => {
    const t = new Table(content)
    const [joren, orc] = [t.hero(hero('ranger', 1)), t.monster('creature.orc')]
    t.fight({ [joren]: [2, 5], [orc]: [6, 5] })
    // It takes a melee weapon, and he holds a longbow.
    const seen = groundPreview(t.state, content, { actor: joren, action: content.action('action.hand-of-the-apprentice'), aim: { targets: [orc] }, casterLevel: 1, dc: 10, level: 0, tags: [] })
    expect(seen).toEqual({ changes: [], who: {}, refused: 'needs a melee weapon in hand' })
  })
})
