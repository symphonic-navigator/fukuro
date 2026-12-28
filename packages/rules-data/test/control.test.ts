// Fear, charm, domination and confusion. The numbers are those of the rulebook.
import { describe, expect, it } from 'vitest'
import { addItem, BAG, container, previewSave, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero } from '../src/index.ts'
import { loadRules } from '../src/node.ts'

const content = loadRules()
const ready = (kind: 'cleric' | 'wizard', level: number, spell: string, spellLevel: number): HeroSpec =>
  ({ ...hero(kind, level), spells: { [`class.${kind}`]: { prepared: [{ spell: `action.${spell}`, level: spellLevel }] } } })
/** A caster at (2,2) with a friend, and an orc that can take a lot. */
function duel(who: HeroSpec, enemy = 'creature.orc', at: [number, number] = [6, 2]) {
  const t = new Table(content)
  const a = t.hero(who)
  const friend = t.hero(hero('fighter', 1))
  const b = t.monster(enemy)
  t.edit((w) => { container(w, BAG); w.creature(b).damage = -200; w.state.party.push({ creature: a, as: 'active' }, { creature: friend, as: 'active' }) })
  t.fight({ [a]: [2, 2], [friend]: [2, 4], [b]: at }).turnOf(a)
  const put = (id: string, feature: string, source: string, rounds = 3) => t.edit((w) => w.applyFeature(id, `feature.${feature}`, { source, duration: { rounds } }))
  const cast = (spell: string, level: number, aim: { targets?: string[]; at?: [number, number] }, ...answers: string[]) =>
    t.do({ type: 'cast', actor: a, book: Object.keys(t.state.creatures[a]!.spellbooks)[0]!, spell: `action.${spell}`, level, ...(aim.targets ? { targets: aim.targets } : {}), ...(aim.at ? { at: { x: aim.at[0], y: aim.at[1], layer: 0 } } : {}) }, ...answers)
  /** Reads a scroll of a spell that no class of ours gets by itself. The first die is for reading it. */
  const read = (spell: string, aim: { targets?: string[]; at?: { x: number; y: number; layer: number } }, ...dice: number[]) => {
    const item = t.edit((w) => addItem(w, { item: `item.scroll-of-${spell}` }, { at: 'in', container: BAG }))
    t.dice(20, ...dice).do({ type: 'use-item', actor: a, item, ...aim })
  }
  const left = (id: string, feature: string) => Object.values(t.state.instances).find((i) => i.feature === `feature.${feature}` && i.bearer.id === id)?.ends.map((e) => (e.on === 'rounds' ? e.left : e.on))
  const control = (id: string) => t.look((w) => w.controlOf(id))?.kind ?? null
  /** Ends turns until this one acts. */
  const until = (id: string, ...dice: number[]) => {
    const e = t.state.encounter!
    const before = e.order[(e.order.findIndex((o) => o.creature === id) + e.order.length - 1) % e.order.length]!.creature
    t.turnOf(before).dice(...dice).do({ type: 'end-turn', actor: before })
  }
  const actor = () => t.state.encounter!.order[t.state.encounter!.current]!.creature
  return { t, a, b, friend, put, cast, read, left, control, until, actor }
}

describe('fear', () => {
  it('shaken: -2 on attacks, saves, skills and ability checks', () => {
    const { t, b, a, put } = duel(hero('fighter', 1))
    const all = () => ['attack', 'save.will', 'skill.climb', 'ability-check.str'].map((s) => t.stat(b, s))
    const before = all()
    put(b, 'shaken', a)
    expect(all()).toEqual(before.map((n) => n - 2))
  })
  it('grows: shaken twice is frightened, and then panicked', () => {
    const { t, a, b, put, control } = duel(hero('fighter', 1))
    const has = () => ['shaken', 'frightened', 'panicked'].filter((f) => t.has(b, `feature.${f}`))
    put(b, 'shaken', a)
    expect([has(), control(b)]).toEqual([['shaken'], null])
    put(b, 'shaken', a)
    expect([has(), control(b)]).toEqual([['frightened'], 'flees'])
    put(b, 'shaken', a)
    expect(has()).toEqual(['panicked'])
    put(b, 'frightened', a)
    expect(has()).toEqual(['panicked'])
  })
  it('shaken and frightened together are panicked, and panic takes the place of both', () => {
    for (const [first, second] of [['shaken', 'frightened'], ['shaken', 'panicked'], ['frightened', 'panicked']] as const) {
      const { t, a, b, put } = duel(hero('fighter', 1))
      put(b, first, a)
      put(b, second, a)
      expect([t.has(b, `feature.${first}`), t.has(b, 'feature.panicked')]).toEqual([false, true])
    }
  })
  it('whoever panics drops their weapon', () => {
    const { t, a, b, put } = duel(hero('fighter', 1))
    put(b, 'panicked', a)
    expect(Object.values(t.state.items).filter((i) => i.where.at === 'ground').length).toBeGreaterThan(0)
  })
  it('does nothing to the undead', () => {
    const { t, a, b, put } = duel(hero('fighter', 1), 'creature.skeleton')
    put(b, 'frightened', a)
    expect(t.has(b, 'feature.frightened')).toBe(false)
  })
  it('Cause Fear: 1d4 rounds of flight, and shaken for one after a save', () => {
    const failed = duel(ready('cleric', 1, 'cause-fear', 1))
    failed.t.dice(1, 3)
    failed.cast('cause-fear', 1, { targets: [failed.b] })
    expect([failed.control(failed.b), failed.left(failed.b, 'frightened')]).toEqual(['flees', [3]])
    const saved = duel(ready('cleric', 1, 'cause-fear', 1))
    saved.t.dice(20)
    saved.cast('cause-fear', 1, { targets: [saved.b] })
    expect([saved.control(saved.b), saved.left(saved.b, 'shaken')]).toEqual([null, [1]])
  })
  it('Cause Fear does nothing to more than 5 hit dice', () => {
    const { t, a, b } = duel(ready('cleric', 1, 'cause-fear', 1), 'creature.troll')
    expect(t.refused({ type: 'cast', actor: a, book: 'class.cleric', spell: 'action.cause-fear', level: 1, targets: [b] })).toMatch(/hit dice|strong/)
  })
  it('Fear: everybody in the cone runs for a round per level', () => {
    const { b, read, left } = duel(hero('wizard', 5))
    read('fear', { at: { x: 6, y: 2, layer: 0 } }, 1)
    // A scroll of a spell of the 4th level has the caster level 7.
    expect(left(b, 'panicked')).toEqual([7])
  })
  it('Remove Fear ends it, and helps with +4 against more', () => {
    const { t, a, friend, put, cast } = duel(ready('cleric', 1, 'remove-fear', 1))
    const before = t.stat(friend, 'save.will', { tags: ['fear'] })
    put(friend, 'frightened', a)
    cast('remove-fear', 1, { targets: [friend] })
    expect(t.has(friend, 'feature.frightened')).toBe(false)
    expect(t.stat(friend, 'save.will', { tags: ['fear'] }) - before).toBe(4)
  })
})

describe('charm', () => {
  it('Charm Person: a friend for an hour per level, with +5 on the save in a fight', () => {
    const { t, a, b, cast, left, control } = duel(ready('wizard', 2, 'charm-person', 1))
    const p = { actor: a, action: content.action('action.charm-person'), casterLevel: 2, dc: 15 }
    expect(t.look((w) => previewSave(w, p, b, [])!.roll.goal)).toBe(10)
    t.dice(1)
    cast('charm-person', 1, { targets: [b] })
    expect([control(b), left(b, 'charmed')]).toEqual(['befriended', [1200]])
  })
  it('ends when the friend or their side strikes', () => {
    for (const who of ['a', 'friend'] as const) {
      const it = duel(hero('fighter', 1), 'creature.orc', [3, 3])
      it.put(it.b, 'charmed', it.a)
      it.t.turnOf(it[who]).do({ type: 'attack', actor: it[who], target: it.b })
      expect(it.control(it.b)).toBe(null)
    }
  })
  it('does not end when somebody else strikes', () => {
    const it = duel(hero('fighter', 1), 'creature.orc', [3, 3])
    const other = it.t.monster('creature.orc')
    it.put(it.b, 'charmed', it.a)
    it.t.edit((w) => w.damage({ target: it.b, source: other, parts: [{ amount: 1, type: 'slashing', label: 'x' }] }))
    expect(it.control(it.b)).toBe('befriended')
  })
})

describe('domination', () => {
  it('Dominate Person takes a round, and then the orc fights for the wizard', () => {
    const { t, a, b, read, control, until } = duel(hero('wizard', 5))
    read('dominate-person', { targets: [b] })
    expect(control(b)).toBe(null)
    until(a, 1)
    expect(control(b)).toBe('serves')
    expect(t.look((w) => [w.sideOf(b), w.handOf(b)])).toEqual(['heroes', 'player'])
  })
  it('gives a new save with +2 at the start of a turn', () => {
    const { t, a, b, control, until } = duel(hero('wizard', 5))
    // Somebody else has to be there, or the fight is won.
    const other = t.monster('creature.orc')
    t.do({ type: 'join-combat', creatures: { [other]: { x: 15, y: 15, layer: 0 } } })
    const will = t.stat(b, 'save.will', { tags: ['will', 'mind-affecting'] })
    t.edit((w) => w.applyFeature(b, 'feature.dominated', { source: a, state: { dc: 20 } }))
    until(b, 20 - 2 - will - 1)
    expect(t.happened('save')[0]).toMatchObject({ dc: 18, success: false })
    expect(control(b)).toBe('serves')
    until(b, 20 - 2 - will)
    expect(t.happened('save')[0]).toMatchObject({ dc: 18, success: true })
    expect(control(b)).toBe(null)
  })
})

describe('confusion', () => {
  const start = (...dice: number[]) => {
    const it = duel(hero('wizard', 5))
    it.put(it.friend, 'confused', it.b, 5)
    it.until(it.friend, ...dice)
    return it
  }
  it('1 to 25: acts normally', () => {
    const it = start(25)
    expect([it.actor(), it.control(it.friend)]).toEqual([it.friend, null])
  })
  it('26 to 50: babbles, and the turn is over', () => {
    for (const roll of [26, 50]) { const it = start(roll); expect(it.actor()).toBe(it.b); expect(it.t.happened('damage')).toEqual([]) }
  })
  it('51 to 75: hurts itself with 1d8 and its Strength', () => {
    const it = start(51, 6)
    expect(it.t.happened('damage')[0]).toMatchObject({ target: it.friend, source: it.friend, amount: 6 + it.t.look((w) => w.mod(it.friend, 'str')) })
    expect(it.actor()).toBe(it.b)
  })
  it('76 to 100: lashes out, for this turn only', () => {
    const it = start(76)
    expect([it.actor(), it.control(it.friend)]).toEqual([it.friend, 'berserk'])
    it.t.do({ type: 'end-turn', actor: it.friend })
    expect(it.control(it.friend)).toBe(null)
    expect(it.t.has(it.friend, 'feature.confused')).toBe(true)
  })
  it('strikes back at whoever has attacked, without a roll', () => {
    const it = duel(hero('wizard', 5), 'creature.orc', [2, 5])
    it.put(it.friend, 'confused', it.b, 5)
    it.t.turnOf(it.b).do({ type: 'attack', actor: it.b, target: it.friend })
    it.until(it.friend, 25)
    expect(it.t.look((w) => w.controlOf(it.friend))).toMatchObject({ kind: 'berserk', by: it.b })
  })
})

describe('Command', () => {
  it('knows the words approach and flee', () => {
    for (const [word, kind] of [['approach', 'comes'], ['flee', 'flees']] as const) {
      const { t, b, cast, control } = duel(ready('cleric', 1, 'command', 1))
      t.dice(1)
      cast('command', 1, { targets: [b] }, word)
      expect(control(b)).toBe(kind)
    }
  })
})
