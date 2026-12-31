// Scrolls and wands of the real content. Prices, difficulties and dice come from the rulebook.
import { chargesOf, checkContent, CORE, deviceOf, finishCast, hurdleOf, makeable, makingCost, whyNot, worthOf, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { describe, expect, it } from 'vitest'
import { rulesPack } from '../src/index.ts'
import { hero, loadDefinitions, loadRules } from '../src/node.ts'

const content = loadRules()
const gold = (item: string, charges?: number) => worthOf(content, { item, ...(charges === undefined ? {} : { charges }) })! / 100
const with_ = (spec: HeroSpec, ...items: object[]): HeroSpec => ({ ...spec, equipment: [...(spec.equipment ?? []), ...items] as never })
const find = (t: Table, base: string) => Object.values(t.state.items).find((i) => i.base === base)!.id
/** Somebody with a thing, and an ogre 15 feet away. */
function setup(spec: HeroSpec, item: { item: string; charges?: number }, at: [number, number] = [8, 5]) {
  const t = new Table(content)
  const me = t.hero(with_(spec, item))
  const ogre = t.monster('creature.ogre')
  t.fight({ [me]: [5, 5], [ogre]: at }).turnOf(me)
  return { t, me, ogre, thing: find(t, item.item) }
}

describe('one for each spell', () => {
  it('there is a scroll of every spell and a wand up to the fourth level', () => {
    const spells = content.ofKind('action').filter((a) => a.spell)
    expect(spells.length).toBeGreaterThan(30)
    for (const spell of spells) expect(content.has(`item.scroll-of-${spell.id.slice(7)}`), spell.id).toBe(true)
    expect(content.item('item.scroll-of-fireball').name).toBe('Scroll of Fireball')
    expect(content.has('item.scroll')).toBe(false)
  })
  it('costs what the rulebook says', () => {
    expect(['ray-of-frost', 'sleep', 'web', 'fireball'].map((s) => gold(`item.scroll-of-${s}`))).toEqual([12.5, 25, 150, 375])
    expect(['ray-of-frost', 'sleep', 'web', 'fireball'].map((s) => gold(`item.wand-of-${s}`))).toEqual([375, 750, 4500, 11250])
    // Ten charges are a fifth of fifty.
    expect(gold('item.wand-of-sleep', 10)).toBe(150)
  })
  it('is written by whoever has Scribe Scroll, which every wizard has, for half of that', () => {
    const t = new Table(content)
    const [mage, priest] = [t.hero(hero('wizard', 3)), t.hero(hero('cleric', 3))]
    t.look((w) => {
      expect(['sleep', 'web'].map((s) => makingCost(w, `item.scroll-of-${s}`) / 100)).toEqual([12.5, 75])
      expect(makeable(w, mage, 'action.web').map((it) => it.id)).toEqual(['item.scroll-of-web'])
      expect(makeable(w, priest, 'action.bless')).toEqual([])
    })
  })
  it('gives way to one written by hand, and can be left out', () => {
    const own = { name: 'game', definitions: [{ data: { id: 'item.scroll-of-sleep', name: 'Lullaby', slot: 'none', use: 'action.sleep' } }], without: ['item.wand'] }
    const { content: game, issues } = checkContent([CORE, rulesPack(loadDefinitions()), own])
    expect(issues).toEqual([])
    expect(game!.item('item.scroll-of-sleep').name).toBe('Lullaby')
    expect(game!.has('item.wand-of-sleep')).toBe(false)
  })
})

describe('scrolls', () => {
  it('are read by whoever has the spell on their list, even if it is not in their book', () => {
    const { t, me, ogre, thing } = setup(hero('wizard', 5), { item: 'item.scroll-of-lightning-bolt' })
    t.look((w) => expect(deviceOf(w, thing)).toMatchObject({ casterLevel: 5, level: 3, dc: 14 }))
    // 5d6 and the 2 of an evoker of level 5, and the save fails.
    t.dice(...Array(5).fill(4), 1)
    const before = t.hp(ogre);
    t.do({ type: 'use-item', actor: me, item: thing, at: { x: 12, y: 5, layer: 0 } })
    expect(before - t.hp(ogre)).toBe(22)
    expect(t.state.items[thing]).toBeUndefined()
    expect(t.happened('item')[0]).toMatchObject({ change: 'used-up', name: 'Scroll of Lightning Bolt' })
  })
  it('that are too difficult take a check against their level and 1, and stay if it fails', () => {
    const { t, me, thing } = setup(hero('wizard', 1), { item: 'item.scroll-of-fireball' })
    // d20 + 1 against 6: a 5 or more.
    t.look((w) => expect(hurdleOf(w, me, deviceOf(w, thing)!)).toEqual({ kind: 'level', skill: null, dc: 6, chance: 80 }))
    t.dice(4).do({ type: 'use-item', actor: me, item: thing, at: { x: 12, y: 5, layer: 0 } })
    expect(t.happened('check')[0]).toMatchObject({ check: 'caster-level', total: 5, dc: 6, success: false })
    expect(t.happened('item')[0]).toMatchObject({ change: 'silent', name: 'Scroll of Fireball' })
    expect(t.state.items[thing]).toBeDefined()
    expect(t.state.encounter!.turns[me]!.standard).toBe(0)
  })
  it('are closed to others, unless they know how to use magic devices', () => {
    const use = (spec: HeroSpec) => { const { t, me, ogre, thing } = setup(spec, { item: 'item.scroll-of-magic-missile' }); return { t, me, thing, command: { type: 'use-item' as const, actor: me, item: thing, targets: [ogre] } } }
    const brana = use(hero('fighter', 5))
    expect(whyNot(brana.t.state, brana.command, content)).toMatch(/does not have this spell on a list, and needs training in Use Magic Device/)
    const pell = use({ ...hero('rogue', 5), skills: { 'use-magic-device': 5 } })
    // 5 ranks, 3 for a class skill and 1 for Charisma, against 20 + 1.
    pell.t.look((w) => expect(hurdleOf(w, pell.me, deviceOf(w, pell.thing)!)).toMatchObject({ kind: 'skill', dc: 21, chance: 45 }))
    pell.t.dice(11).do(pell.command)
    expect(pell.t.state.items[pell.thing]).toBeDefined()
    pell.t.turnOf(pell.me).dice(12).do(pell.command)
    expect(pell.t.state.items[pell.thing]).toBeUndefined()
    expect(pell.t.happened('damage')).toHaveLength(1)
  })
  it('allow an attack of opportunity', () => {
    const { t, me, ogre, thing } = setup(hero('wizard', 5), { item: 'item.scroll-of-shield' }, [6, 5])
    t.edit((w) => { w.creature(ogre).reactions['reaction.opportunity'] = { mode: 'always' } })
    t.do({ type: 'use-item', actor: me, item: thing }, 'yes')
    expect(t.happened('attack').some((e) => e.opportunity)).toBe(true)
  })
  it('of a spell that takes a round work before the next turn', () => {
    const { t, me, thing } = setup(hero('wizard', 5), { item: 'item.scroll-of-summon-monster-1' })
    t.do({ type: 'use-item', actor: me, item: thing, at: { x: 6, y: 7, layer: 0 } })
    expect(t.state.items[thing]).toBeUndefined()
    expect(t.state.encounter!.casting[me]).toMatchObject({ type: 'use', power: { casterLevel: 1 } })
    t.edit((w) => { w.creature(me).policies['summon'] = 'creature.dog'; finishCast(w, me) })
    expect(Object.values(t.state.creatures).filter((c) => c.link?.to === me).map((c) => c.definition)).toEqual(['creature.dog'])
  })
})

describe('wands', () => {
  it('lose a charge, do not provoke, and are gone with the last one', () => {
    const { t, me, ogre, thing } = setup(hero('wizard', 1), { item: 'item.wand-of-magic-missile', charges: 2 }, [6, 5])
    const zap = { type: 'use-item' as const, actor: me, item: thing, targets: [ogre] }
    t.do(zap)
    expect(t.happened('attack')).toEqual([])
    expect(t.look((w) => chargesOf(w, thing))).toBe(1)
    t.turnOf(me).do(zap)
    expect(t.state.items[thing]).toBeUndefined()
  })
  it('have fifty charges when they are new', () => {
    const { t, thing } = setup(hero('wizard', 1), { item: 'item.wand-of-sleep' })
    expect(t.look((w) => chargesOf(w, thing))).toBe(50)
  })
  it('heal friends', () => {
    const { t, me, thing } = setup(hero('cleric', 1), { item: 'item.wand-of-cure-light-wounds' })
    t.edit((w) => { w.creature(me).damage = 7 })
    t.dice(3).do({ type: 'use-item', actor: me, item: thing, targets: [me] })
    // 1d8 + 1.
    expect(t.state.creatures[me]!.damage).toBe(3)
  })
})
