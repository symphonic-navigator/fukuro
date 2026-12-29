// Healing and blessing on the road. The ranges and dice come from the rulebook.
import { addItem, change, scriptedDice } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { act, deedAim, doDeed, groundOf, kit, prepare, SceneSchema, sceneWorld, strideOf, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const spec = hero('fighter', 4)
const setup = () => {
  const scene = SceneSchema.parse({ name: 'T', size: [40, 12], creatures: [
    { key: 'a', hero: { ...spec, equipment: [...spec.equipment!, { item: 'item.potion-of-cure-light-wounds' }] }, at: [4, 4] }, { key: 'b', hero: hero('cleric', 4), at: [6, 4] },
    { key: 'c', hero: hero('rogue', 4), at: [20, 4] }, { key: 'd', monster: 'creature.orc', at: [7, 5] },
  ] })
  const deps = { scene, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })), content }
  const world = structuredClone(sceneWorld(deps, prepare(scene, content, { seed: 3 }))) as StoryWorld
  world.game.creatures['brana']!.damage = 20
  const deed = (id: string, name: string) => kit(world.game, content, id).find((a) => a.name === name)!.shortcut
  return { deps, world, deed }
}
const damage = (world: StoryWorld, id: string) => world.game.creatures[id]!.damage

describe('deeds on the road', () => {
  it('a touch reaches whoever is close by, and nobody who is far away or no friend', () => {
    const { deps, world, deed } = setup()
    const cure = deed('dagna', 'Cure Light Wounds')
    const aim = deedAim(world, deps, 'dagna', cure)
    if (typeof aim === 'string') throw new Error(aim)
    expect(aim.count).toBe(1)
    expect(Object.fromEntries(aim.whom!.map((o) => [o.id, o.problem]))).toEqual({ brana: null, dagna: null, pell: 'too far away' })
    world.game.dice = scriptedDice([6], 1)
    const done = doDeed(world, deps, 'dagna', cure, ['brana'])
    if (!done.ok) throw new Error(done.because)
    // 1d8 + 4 for a cleric of the fourth level.
    expect(damage(done.world, 'brana')).toBe(20 - 10)
    expect(done.events.map((e) => (e.type === 'rules' ? e.event.type : e.type))).toContain('heal')
    expect(doDeed(world, deps, 'dagna', cure, ['pell'])).toEqual({ ok: false, because: 'too far away' })
    expect(doDeed(world, deps, 'dagna', cure)).toEqual({ ok: false, because: 'needs a target' })
  })
  it('what spreads around the caster reaches the party within its radius', () => {
    const { deps, world, deed } = setup()
    const bless = deed('dagna', 'Bless')
    expect(deedAim(world, deps, 'dagna', bless)).toEqual({ whom: null, count: 0 })
    const done = doDeed(world, deps, 'dagna', bless)
    if (!done.ok) throw new Error(done.because)
    // Fifty feet. Pell stands seventy away.
    const blessed = Object.values(done.world.game.instances).filter((i) => i.feature === 'feature.bless').map((i) => i.bearer.id)
    expect(blessed.sort()).toEqual(['brana', 'dagna'])
  })
  it('all little blessings go to the same one, and nobody runs out of them', () => {
    const { deps, world, deed } = setup()
    const all = deed('dagna', 'All little blessings')
    const aim = deedAim(world, deps, 'dagna', all)
    if (typeof aim === 'string') throw new Error(aim)
    expect(Object.fromEntries(aim.whom!.map((o) => [o.id, o.problem]))).toEqual({ brana: null, dagna: null, pell: 'too far away' })
    const done = doDeed(world, deps, 'dagna', all, ['brana'])
    if (!done.ok) throw new Error(done.because)
    const on = Object.values(done.world.game.instances).filter((i) => i.bearer.id === 'brana').map((i) => i.feature)
    expect(on).toEqual(expect.arrayContaining(['feature.guidance', 'feature.resistance']))
    expect(kit(done.world.game, content, 'dagna').some((it) => it.name === 'All little blessings')).toBe(true)
    expect(doDeed(world, deps, 'dagna', all, ['pell'])).toEqual({ ok: false, because: 'too far away' })
  })
  it('a potion needs no aim, and what is made for fights says so', () => {
    const { deps, world, deed } = setup()
    const done = doDeed(world, deps, 'brana', { kind: 'potion', base: 'item.potion-of-cure-light-wounds' })
    if (!done.ok) throw new Error(done.because)
    expect(damage(done.world, 'brana')).toBeLessThan(20)
    // The bag belongs to all of them, and Pell has brought one too.
    const potions = (world: StoryWorld) => kit(world.game, content, 'brana').find((a) => a.group === 'potion')?.left
    expect([potions(world), potions(done.world)]).toEqual([2, 1])
    expect(doDeed(world, deps, 'brana', deed('brana', 'Cleave'), ['pell'])).toEqual({ ok: false, because: 'only in a fight' })
  })
  it('round by round a spell takes as long as one move, and there are two of them in a round', () => {
    const { deps, world, deed } = setup()
    const slow = act(world, { do: 'rounds', on: true }, deps)
    if (!slow.ok) throw new Error(slow.because)
    const bless = deed('dagna', 'Bless')
    const once = doDeed(slow.world, deps, 'dagna', bless)
    if (!once.ok) throw new Error(once.because)
    expect(once.world.rounds!.gone['dagna']).toBeCloseTo(strideOf(world, content, 'dagna') / 2)
    const late: StoryWorld = { ...once.world, rounds: { gone: { dagna: strideOf(world, content, 'dagna') * 0.8 } } }
    expect(doDeed(late, deps, 'dagna', deed('dagna', 'Shield of Faith'), ['dagna'])).toEqual({ ok: false, because: 'no time left in this round' })
  })
  it('a wand heals on the road, and has one charge less', () => {
    const { deps, world } = setup()
    const armed = { ...world, game: change(world.game, content, (w) => { addItem(w, { item: 'item.wand-of-cure-light-wounds' }, { at: 'carried', creature: 'dagna' }) }).state }
    const wand = { kind: 'device', base: 'item.wand-of-cure-light-wounds' } as const
    expect(deedAim(armed, deps, 'dagna', wand)).toMatchObject({ count: 1 })
    armed.game.dice = scriptedDice([6], 1)
    const done = doDeed(armed, deps, 'dagna', wand, ['brana'])
    if (!done.ok) throw new Error(done.because)
    // 1d8 + 1: a wand is made at the lowest level that will do.
    expect(damage(done.world, 'brana')).toBe(20 - 7)
    expect(Object.values(done.world.game.items).find((i) => i.base === wand.base)!.charges).toBe(49)
  })
})
