// The classes, peoples, spells, monsters and items of round 1: one test for everything that has a mind of its own.
import { describe, expect, it } from 'vitest'
import { actionsOf, attacksFully, castable, fullAttack, insteadOfAttack, mainWeapon, previewAttack, previewTouch, sizeOf, space, spellbooks, type HeroSpec, type ItemSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
/** A hero at (2,2), an enemy beside it that can take a lot, and room for more. */
function duel(who: HeroSpec, enemy = 'creature.orc', at: [number, number] = [3, 2]) {
  const t = new Table(content)
  const a = t.hero(who)
  const b = t.monster(enemy)
  t.edit((w) => { w.creature(b).damage = -200 })
  t.fight({ [a]: [2, 2], [b]: at }).turnOf(a)
  const wound = (id: string, amount: number, type = 'slashing') => t.edit((w) => w.damage({ target: id, source: id === a ? b : a, parts: [{ amount, type: type as 'fire', label: 'x' }] }))
  const cast = (spell: string, level: number, targets?: string[], place?: [number, number], ...answers: string[]) =>
    t.do({ type: 'cast', actor: a, book: Object.keys(t.state.creatures[a]!.spellbooks)[0]!, spell: `action.${spell}`, level, ...(targets ? { targets } : {}), ...(place ? { at: { x: place[0], y: place[1], layer: 0 } } : {}) }, ...answers)
  return { t, a, b, wound, cast, feat: (id: string, f: string) => t.edit((w) => w.applyFeature(id, `feature.${f}`, { source: id })) }
}
const wielding = (kind: string, level: number, ...equipment: ItemSpec[]): HeroSpec => ({ ...hero(kind, level), equipment })
const ready = (kind: 'cleric' | 'wizard', level: number, spell: string, spellLevel: number): HeroSpec =>
  ({ ...hero(kind, level), spells: { [`class.${kind}`]: { prepared: [{ spell: `action.${spell}`, level: spellLevel }, { spell: `action.${spell}`, level: spellLevel }] } } })
const preview = (t: Table, attacker: string, target: string, tags: string[] = []) => t.look((w) => previewAttack(w, { attacker, target, slot: { weapon: mainWeapon(w, attacker), label: 'x', penalty: 0, offHand: false }, tags }))

describe('peoples', () => {
  const plain = { name: 'X', scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, classes: [{ id: 'class.fighter', level: 1, choices: { 'bonus-feat': [] } }] }
  it('dwarves keep their pace in heavy armor and resist spells', () => {
    const t = new Table(content)
    const d = t.hero({ ...plain, ancestry: 'ancestry.dwarf', equipment: [{ item: 'item.full-plate' }] })
    expect(t.stat(d, 'speed')).toBe(20)
    expect(t.stat(d, 'save.will', { tags: ['spell', 'poison'] }) - t.stat(d, 'save.will')).toBe(2)
  })
  it('elves cannot be put to sleep', () => {
    const t = new Table(content)
    const e = t.hero({ ...plain, ancestry: 'ancestry.elf' })
    expect(t.look((w) => w.rule(e, 'immune.sleep'))).toBe(true)
  })
  it('halflings are small, hard to hit and lucky', () => {
    const t = new Table(content)
    const h = t.hero({ ...plain, ancestry: 'ancestry.halfling' })
    expect([t.look((w) => sizeOf(w, h)), t.stat(h, 'ac'), t.stat(h, 'save.will')]).toEqual(['small', 12, 1])
  })
})

describe('rogue', () => {
  it('sneak attack needs a flank or an enemy who cannot dodge', () => {
    const { t, a, b } = duel(hero('rogue', 3))
    const friend = t.hero(hero('fighter', 1))
    const strike = () => { t.turnOf(a).dice(15, 1, 1, 1).do({ type: 'attack', actor: a, target: b }); return t.happened('damage')[0]!.parts.map((p) => p.label) }
    expect(strike()).toEqual(['Short Sword'])
    t.edit((w) => { w.state.encounter!.positions[friend] = { x: 4, y: 2, layer: 0 } })
    expect(strike()).toEqual(['Short Sword', 'Sneak Attack'])
    expect(t.has(b, 'feature.bleeding')).toBe(true)
  })
  it('bleeding hurts every turn until someone heals it', () => {
    const { t, a, b, feat } = duel(hero('rogue', 1))
    feat(b, 'bleeding')
    const before = t.hp(b)
    t.do({ type: 'end-turn', actor: a })
    expect(t.hp(b)).toBe(before - 1)
    t.edit((w) => w.heal(b, 1, b))
    expect(t.has(b, 'feature.bleeding')).toBe(false)
  })
  it('evasion: a good save against fire means no damage', () => {
    const { t, b, cast } = duel(ready('wizard', 5, 'fireball', 3), 'creature.orc', [9, 2])
    const rogue = t.hero({ ...hero('rogue', 2), side: 'monsters' })
    t.edit((w) => { w.state.encounter!.positions[rogue] = { x: 10, y: 2, layer: 0 } })
    t.dice(1, 1, 1, 1, 1, 20, 20)
    cast('fireball', 3, undefined, [10, 3])
    expect(t.happened('damage').map((e) => e.target)).toEqual([b])
  })
  it('two blades from level 3', () => {
    const { t, a } = duel(hero('rogue', 3))
    const blows = () => t.look((w) => fullAttack(w, a).map((s) => s.penalty))
    expect(blows()).toEqual([0])
    t.do({ type: 'use', actor: a, action: 'action.two-weapons' })
    expect([blows(), t.look((w) => attacksFully(w, a))]).toEqual([[-2, -2], true])
    // With one hand empty there is nothing to switch, and it is one blow again.
    t.edit((w) => { const off = Object.values(w.state.items).find((i) => i.where.at === 'worn' && i.where.creature === a && i.where.slot === 'off-hand')!; off.where = { at: 'carried', creature: a }; w.touch() })
    expect([blows(), t.look((w) => attacksFully(w, a)), t.look((w) => actionsOf(w, a)).includes('action.two-weapons')]).toEqual([[0], false, false])
  })
})

describe('cleric', () => {
  it('selective channeling heals friends only', () => {
    const { t, a, b, wound } = duel(hero('cleric', 3))
    const friend = t.hero(hero('fighter', 1))
    t.edit((w) => { w.state.encounter!.positions[friend] = { x: 4, y: 4, layer: 0 } })
    wound(a, 9)
    wound(friend, 9)
    wound(b, 9)
    t.dice(3, 4).do({ type: 'use', actor: a, action: 'action.channel-healing-selective' })
    expect(t.happened('heal').map((e) => [e.target, e.amount])).toEqual(expect.arrayContaining([[a, 7], [friend, 7]]))
    expect(t.happened('heal')).toHaveLength(2)
  })
  it('burns the undead with the same power, half after a save', () => {
    const { t, a, b } = duel(hero('cleric', 1), 'creature.zombie')
    t.dice(5, 1).do({ type: 'use', actor: a, action: 'action.channel-destruction' })
    expect(t.happened('damage')[0]).toMatchObject({ target: b, amount: 5 })
    expect(t.happened('save')[0]!.dc).toBe(11)
  })
  it('turns any prepared spell into a cure', () => {
    const { t, a, wound, cast } = duel(hero('cleric', 1), 'creature.orc', [9, 2])
    wound(a, 6)
    const before = t.look((w) => castable(w, a).filter((s) => s.level === 1).reduce((n, s) => Math.max(n, s.left), 0))
    t.dice(4)
    cast('cure-light-wounds', 1, [a])
    expect(before).toBeGreaterThan(0)
    expect(t.happened('heal')[0]!.amount).toBe(5)
    expect(t.state.creatures[a]!.spellbooks['class.cleric']!.prepared.filter((p) => p.level === 1 && p.used)).toHaveLength(1)
  })
  it('a cure hurts the undead', () => {
    const { t, b, cast } = duel(ready('cleric', 1, 'cure-light-wounds', 1), 'creature.skeleton')
    t.edit((w) => w.applyFeature(b, 'feature.stunned', { source: b }))
    t.dice(1, 5)
    cast('cure-light-wounds', 1, [b])
    expect(t.happened('damage')[0]).toMatchObject({ amount: 6 })
  })
  it('a spiritual weapon strikes at once, and again every turn', () => {
    const { t, a, b, cast } = duel(ready('cleric', 3, 'spiritual-weapon', 2), 'creature.orc', [9, 2])
    t.dice(20, 1, 5)
    cast('spiritual-weapon', 2, [b])
    expect(t.happened('damage')[0]!.amount).toBe(6)
    t.do({ type: 'end-turn', actor: a })
    t.dice(19, 3).do({ type: 'end-turn', actor: b })
    expect(t.happened('attack')[0]).toMatchObject({ label: 'Spiritual Weapon', target: b, outcome: 'hit' })
  })
  it('has bonus slots for wisdom and domains', () => {
    const { t, a } = duel(hero('cleric', 5))
    expect(t.look((w) => spellbooks(w, a)[0]!.slots)).toEqual([4, 5, 4, 3])
  })
})

describe('spells', () => {
  it('mirror images take the blows', () => {
    const { t, a, b, cast } = duel(ready('wizard', 3, 'mirror-image', 2), 'creature.orc', [9, 2])
    t.dice(1)
    cast('mirror-image', 2)
    const images = () => Object.values(t.state.instances).find((i) => i.feature === 'feature.mirror-image')?.state['images']
    expect(images()).toBe(2)
    t.edit((w) => { w.state.encounter!.positions[b] = { x: 3, y: 2, layer: 0 } })
    t.turnOf(b).dice(19, 1, 3).do({ type: 'attack', actor: b, target: a })
    expect(t.happened('attack')[0]!.outcome).toBe('negated')
    expect(images()).toBe(1)
  })
  it('the invisible are hard to find, until they strike', () => {
    const { t, a, b, feat } = duel(hero('fighter', 1))
    feat(a, 'invisible')
    expect(preview(t, b, a).veil).toEqual({ chance: 50, why: 'unseen' })
    expect(preview(t, a, b).tags).toContain('denied-dex')
    t.do({ type: 'attack', actor: a, target: b })
    expect(t.has(a, 'feature.invisible')).toBe(false)
  })
  it('a ray is lost in steam like any other blow, and says so', () => {
    const { t, b, cast, feat } = duel(ready('wizard', 3, 'scorching-ray', 2))
    feat(b, 'in-steam')
    t.dice(15, 20)
    cast('scorching-ray', 2, [b])
    expect(t.happened('attack')[0]).toMatchObject({ outcome: 'concealed', veil: { chance: 20, why: 'feature.in-steam', rolled: 20 } })
  })
  it('a held person is helpless and gets a save every turn', () => {
    const { t, a, b, cast } = duel(ready('cleric', 3, 'hold-person', 2), 'creature.orc', [9, 2])
    t.dice(2)
    cast('hold-person', 2, [b])
    expect(t.look((w) => w.rule(b, 'helpless'))).toBe(true)
    t.dice(20).do({ type: 'end-turn', actor: a })
    expect(t.has(b, 'feature.held')).toBe(false)
    // The save took the turn of the orc.
    expect(t.state.encounter!.turns[b]).toMatchObject({ standard: 0, move: 0 })
  })
  it('color spray knocks out the weak and only stuns the strong', () => {
    const weak = duel(ready('wizard', 1, 'color-spray', 1), 'creature.orc', [4, 2])
    weak.t.dice(1)
    weak.cast('color-spray', 1, undefined, [5, 2])
    expect(['knocked-out', 'blinded', 'stunned'].map((f) => weak.t.has(weak.b, `feature.${f}`))).toEqual([true, true, true])
    const strong = duel(ready('wizard', 1, 'color-spray', 1), 'creature.troll', [4, 2])
    strong.t.dice(1)
    strong.cast('color-spray', 1, undefined, [5, 2])
    expect(['knocked-out', 'blinded', 'stunned'].map((f) => strong.t.has(strong.b, `feature.${f}`))).toEqual([false, false, true])
  })
  it('daze stops at 4 hit dice', () => {
    const { t, a, b } = duel(ready('wizard', 1, 'daze', 0), 'creature.troll', [6, 2])
    expect(t.refused({ type: 'cast', actor: a, book: 'class.wizard', spell: 'action.daze', level: 0, targets: [b] })).toMatch(/up to 4 hit dice/)
  })
  it('a commanded orc drops its weapon and loses its turn', () => {
    const { t, a, b, cast } = duel(ready('cleric', 1, 'command', 1), 'creature.orc', [6, 2])
    t.dice(1)
    cast('command', 1, [b], undefined, 'drop')
    expect(t.look((w) => mainWeapon(w, b))).toBe('unarmed')
    t.do({ type: 'end-turn', actor: a })
    expect(t.happened('turn').at(-1)!.who).toBe(a)
  })
  it('enlarge person: bigger body, longer reach, heavier blade', () => {
    const { t, a, b, feat } = duel(hero('fighter', 1), 'creature.orc', [4, 2])
    const before = preview(t, a, b)
    feat(a, 'enlarged')
    const after = preview(t, a, b)
    expect([before.profile.dice, after.profile.dice]).toEqual(['2d6', '3d6'])
    expect(t.stat(a, 'reach')).toBe(10)
    expect(t.look((w) => space.squaresOf(w, a))).toHaveLength(4)
  })
  it('a summoned beast comes after a round, fights and leaves', () => {
    const { t, a, b, cast } = duel(ready('wizard', 1, 'summon-monster-1', 1), 'creature.orc', [9, 2])
    cast('summon-monster-1', 1, undefined, [5, 5])
    t.do({ type: 'end-turn', actor: a })
    t.do({ type: 'end-turn', actor: b }, 'creature.dog')
    expect(t.state.creatures['dog']).toMatchObject({ side: 'heroes', link: { to: a, as: 'summon' } })
    t.do({ type: 'end-turn', actor: a })
    t.do({ type: 'end-turn', actor: 'dog' })
    t.do({ type: 'end-turn', actor: b })
    expect(t.state.creatures['dog']!.dead).toBe(true)
  })
  it('searing light burns the undead brighter', () => {
    const roll = (enemy: string) => {
      const { t, b, cast } = duel(ready('cleric', 5, 'searing-light', 3), enemy, [9, 2])
      t.dice(19, 1, 1, 1, 1, 1, 1)
      cast('searing-light', 3, [b])
      return t.happened('damage')[0]!.amount
    }
    expect([roll('creature.orc'), roll('creature.zombie')]).toEqual([2, 5])
  })
  it('prayer helps one side and hinders the other', () => {
    const { t, a, b, cast } = duel(ready('cleric', 5, 'prayer', 3), 'creature.orc', [6, 2])
    const before = [t.stat(a, 'attack'), t.stat(b, 'attack')] as const
    cast('prayer', 3)
    expect([t.stat(a, 'attack') - before[0], t.stat(b, 'attack') - before[1]]).toEqual([1, -1])
  })
  it('stabilize keeps the dying alive', () => {
    const { t, a, wound, cast } = duel(ready('cleric', 1, 'stabilize', 0), 'creature.orc', [12, 2])
    const friend = t.hero(hero('fighter', 1))
    t.edit((w) => { w.state.encounter!.positions[friend] = { x: 4, y: 4, layer: 0 } })
    expect(t.refused({ type: 'cast', actor: a, book: 'class.cleric', spell: 'action.stabilize', level: 0, targets: [friend] })).toMatch(/not dying/)
    wound(friend, t.hp(friend) + 3)
    cast('stabilize', 0, [friend])
    expect(t.state.creatures[friend]!.stable).toBe(true)
  })
})

describe('monsters', () => {
  it('a troll cannot die without fire or acid, and gets up again', () => {
    const { t, a, b, wound } = duel(hero('fighter', 5), 'creature.troll')
    t.edit((w) => { w.creature(b).damage = 0 })
    wound(b, 100)
    expect([t.state.creatures[b]!.dead, t.has(b, 'feature.dying')]).toEqual([false, true])
    t.edit((w) => { w.creature(b).damage = 20 })
    wound(b, 5, 'fire')
    expect(t.stat(b, 'fast-healing')).toBe(0)
    wound(b, 100)
    expect(t.state.creatures[b]!.dead).toBe(true)
    expect(a).toBeTruthy()
  })
  it('both claws of a troll rend', () => {
    const { t, a, b } = duel(hero('fighter', 5), 'creature.troll')
    t.edit((w) => { w.creature(a).damage = -200 })
    t.turnOf(b).dice(1).do({ type: 'full-attack', actor: b, target: a })
    t.dice(19, 1).do({ type: 'full-attack', actor: b, target: a })
    t.dice(19, 1, 4).do({ type: 'full-attack', actor: b, target: a })
    expect(t.happened('damage').map((e) => e.amount)).toEqual([6, 11])
  })
  it('spider poison eats strength until a save succeeds', () => {
    const { t, a, b } = duel(hero('fighter', 1), 'creature.giant-spider')
    t.turnOf(b).dice(19, 1, 1, 2).do({ type: 'attack', actor: b, target: a })
    expect(t.state.creatures[a]!.abilityDamage).toEqual({ str: 2 })
    t.dice(1, 1).do({ type: 'end-turn', actor: b })
    expect(t.state.creatures[a]!.abilityDamage).toEqual({ str: 3 })
    t.turnOf(b).dice(20).do({ type: 'end-turn', actor: b })
    expect(t.has(a, 'feature.spider-poison')).toBe(false)
  })
  it('nobody saves against the poison of a bite that has killed them, but the dying still do', () => {
    // 1 hit point left, and a bite of 6 or more. Dead is who has lost as many below zero as the Constitution.
    for (const [con, saves] of [[14, 1], [3, 0]] as const) {
      const { t, a, b } = duel(hero('fighter', 1), 'creature.giant-spider')
      t.edit((w) => {
        w.creature(a).scores.con = con
        w.creature(a).damage = w.stat(a, 'hp').total - 1
      })
      t.turnOf(b).dice(19, 6).do({ type: 'attack', actor: b, target: a })
      expect(t.state.creatures[a]!.dead).toBe(saves === 0)
      expect(t.happened('save')).toHaveLength(saves)
    }
  })
  it('a wolf trips nobody who falls from its bite anyway', () => {
    for (const [left, trips] of [[20, 1], [1, 0]] as const) {
      const { t, a, b } = duel(hero('fighter', 3), 'creature.wolf')
      t.edit((w) => { w.creature(a).damage = w.stat(a, 'hp').total - left })
      t.turnOf(b).dice(19, 6).do({ type: 'attack', actor: b, target: a })
      expect(t.happened('check')).toHaveLength(trips)
    }
  })
  it('ghouls paralyze, but not elves', () => {
    for (const [ancestry, stuck] of [['ancestry.human', true], ['ancestry.elf', false]] as const) {
      const { t, a, b } = duel({ ...hero('fighter', 3), ancestry }, 'creature.ghoul')
      t.turnOf(b).dice(19, 1, 1, 2).do({ type: 'attack', actor: b, target: a })
      expect(t.has(a, 'feature.paralyzed')).toBe(stuck)
    }
  })
  it('steel passes through a shadow, unless it is magic or ghost touched', () => {
    const hit = (blade: ItemSpec) => {
      const { t, a, b } = duel(wielding('fighter', 1, blade), 'creature.shadow')
      t.dice(19, 6, 6).do({ type: 'attack', actor: a, target: b })
      return t.happened('damage')[0]!.amount
    }
    const item = 'item.greatsword'
    expect([hit({ item }), hit({ item, enhancement: 1 }), hit({ item, enhancement: 1, properties: ['feature.ghost-touch'] })]).toEqual([0, 9, 19])
  })
  it('the touch of a shadow makes weak', () => {
    const { t, a, b } = duel(hero('fighter', 1), 'creature.shadow')
    t.turnOf(b).dice(19, 4).do({ type: 'attack', actor: b, target: a })
    expect(t.state.creatures[a]!.abilityDamage).toEqual({ str: 4 })
  })
})

describe('items and feats', () => {
  const extra = (property: string, enemy = 'creature.orc') => {
    const { t, a, b } = duel(wielding('fighter', 1, { item: 'item.greatsword', properties: [property] }), enemy)
    t.dice(17, 1, 1, 1, 1, 1).do({ type: 'attack', actor: a, target: b })
    return t.happened('damage').filter((e) => e.target === b)[0]!.parts.slice(1).map((p) => `${p.rolled} ${p.type}`)
  }
  it.each([
    ['feature.flaming', ['1 fire']], ['feature.frost', ['1 cold']], ['feature.shock', ['1 electricity']], ['feature.holy', ['2 holy']], ['feature.vicious', ['2 untyped']], ['feature.bane:orc', ['2 slashing']], ['feature.bane:undead', []],
  ])('%s', (property, parts) => expect(extra(property)).toEqual(parts))
  it('keen blades threaten twice as often', () => {
    const { t, a, b } = duel(wielding('fighter', 1, { item: 'item.greatsword', properties: ['feature.keen'] }))
    t.dice(17, 20).do({ type: 'attack', actor: a, target: b })
    expect(t.happened('attack')[0]!.outcome).toBe('critical')
  })
  it('a vicious blade bites its wielder', () => {
    const { t, a, b } = duel(wielding('fighter', 1, { item: 'item.greatsword', properties: ['feature.vicious'] }))
    t.dice(15, 4).do({ type: 'attack', actor: a, target: b })
    expect(t.state.creatures[a]!.damage).toBe(4)
  })
  it('a potion works once', () => {
    const { t, a, wound } = duel(hero('rogue', 1), 'creature.orc', [9, 2])
    wound(a, 6)
    const potion = Object.values(t.state.items).find((i) => i.base.startsWith('item.potion'))!.id
    t.dice(4).do({ type: 'use-item', actor: a, item: potion })
    expect(t.happened('heal')[0]!.amount).toBe(5)
    expect(t.state.items[potion]).toBeUndefined()
  })
  it('rings, cloaks and belts work while worn', () => {
    const t = new Table(content)
    const bare = t.hero(hero('fighter', 1))
    const rich = t.hero({ ...hero('fighter', 1), equipment: [...hero('fighter', 1).equipment!, { item: 'item.ring-of-protection' }, { item: 'item.cloak-of-resistance' }, { item: 'item.belt-of-giant-strength' }, { item: 'item.amulet-of-natural-armor' }] })
    expect(['ac', 'save.will', 'score.str'].map((s) => t.stat(rich, s) - t.stat(bare, s))).toEqual([2, 1, 2])
  })
  it('overhand chop: double strength for one big blow, not for a flurry', () => {
    const { t, a, b } = duel(hero('two-handed-fighter', 3))
    const damage = (tags: string[]) => { const p = preview(t, a, b, tags); return t.stat(a, 'damage.weapon', { tags: p.tags, target: b, strength: p.profile.strength }) }
    // Strength 19: 8 instead of 6
    expect(damage([]) - damage(['full-attack'])).toBe(2)
    expect(t.has(a, 'feature.armor-training')).toBe(false)
  })
  it('archers: rapid shot adds an arrow, precise shot ignores the scuffle, deadly aim trades', () => {
    const archer: HeroSpec = { ...wielding('fighter', 1, { item: 'item.longbow' }), scores: { str: 10, dex: 16, con: 10, int: 10, wis: 10, cha: 10 }, feats: ['feature.point-blank-shot', 'feature.precise-shot', 'feature.rapid-shot', 'feature.deadly-aim'] }
    const { t, a, b, feat } = duel(archer, 'creature.orc', [6, 2])
    const arrows = () => t.look((w) => fullAttack(w, a).map((s) => s.penalty))
    const single = preview(t, a, b).bonus
    expect(arrows()).toEqual([0])
    t.do({ type: 'use', actor: a, action: 'action.rapid-shot' })
    // A single shot stays what it was.
    expect([arrows(), preview(t, a, b).bonus]).toEqual([[-2, -2], single])
    const friend = t.hero(hero('fighter', 1))
    t.edit((w) => { w.state.encounter!.positions[friend] = { x: 7, y: 2, layer: 0 } })
    expect(preview(t, a, b).parts.map((p) => p.label)).not.toContain('into melee')
    const before = preview(t, a, b).bonus
    feat(a, 'deadly-aim-stance')
    expect(preview(t, a, b).bonus).toBe(before - 1)
  })
  it('a ray is a weapon: precise shot and point-blank shot work for it, as they do for a bow', () => {
    const rays = (...feats: string[]) => {
      const { t, a, b, cast } = duel({ ...ready('wizard', 1, 'ray-of-frost', 0), feats: feats.map((f) => `feature.${f}`) }, 'creature.orc', [7, 2])
      const friend = t.hero(hero('fighter', 1))
      t.edit((w) => { w.state.encounter!.positions[friend] = { x: 8, y: 2, layer: 0 } })
      const { attack } = t.look((w) => previewTouch(w, { actor: a, action: w.content.action('action.ray-of-frost') }, b, []))
      t.dice(19, 2)
      cast('ray-of-frost', 0, [b])
      return [attack.total, t.happened('damage')[0]!.amount]
    }
    const [plain, damage] = rays()
    // +1 on the attack and the damage within 30 feet, and no -4 for the friend beside the orc.
    expect(rays('point-blank-shot')).toEqual([plain! + 1, damage! + 1])
    expect(rays('point-blank-shot', 'precise-shot')).toEqual([plain! + 5, damage! + 1])
  })
  it('improved trip does not provoke, mobility and combat reflexes count', () => {
    const { t, a, feat } = duel(hero('rogue', 1))
    for (const f of ['improved-trip', 'mobility', 'combat-reflexes']) feat(a, f)
    expect(t.look((w) => [w.rule(a, 'provokes-by-maneuver', { tags: ['trip'] }), w.rule(a, 'opportunity-attacks')])).toEqual([false, 5])
    expect(t.stat(a, 'ac', { tags: ['provoked-by-moving'] }) - t.stat(a, 'ac')).toBe(4)
    expect(t.look((w) => actionsOf(w, a))).toContain('action.fight-defensively')
  })
  it('a stance is taken up for one round, until the turn comes round again, or locked until it is switched off', () => {
    const { t, a, b } = duel(hero('fighter', 1))
    const stance = (lasts?: 'round' | 'locked') => t.do({ type: 'use', actor: a, action: 'action.fight-defensively', ...(lasts ? { lasts } : {}) })
    const round = () => { t.do({ type: 'end-turn', actor: a }); const between = t.stat(a, 'ac'); t.do({ type: 'end-turn', actor: b }); return between }
    const plain = t.stat(a, 'ac')
    // Fighting defensively: +2 to AC for the same round, so the enemy still meets it.
    stance('round')
    expect([t.stat(a, 'ac'), round(), t.stat(a, 'ac')]).toEqual([plain + 2, plain + 2, plain])
    stance('locked')
    expect([round(), t.stat(a, 'ac')]).toEqual([plain + 2, plain + 2])
    // The same once more switches it off, however it was switched on.
    stance('round')
    expect(t.stat(a, 'ac')).toBe(plain)
    // One that is on for the round can still be locked.
    stance('round')
    stance('locked')
    expect([round(), t.stat(a, 'ac')]).toEqual([plain + 2, plain + 2])
    stance()
    expect(t.stat(a, 'ac')).toBe(plain)
    // Whoever does not say how long, as the computer does, only switches.
    stance('round')
    stance()
    expect(t.stat(a, 'ac')).toBe(plain)
  })
  it('the worse wound keeps bleeding', () => {
    const { t, b } = duel(hero('fighter', 1))
    for (const amount of [3, 1]) t.edit((w) => w.applyFeature(b, 'feature.bleeding', { source: b, state: { amount } }))
    expect(Object.values(t.state.instances).find((i) => i.feature === 'feature.bleeding')!.state['amount']).toBe(3)
  })
  it('cleave reaches as far as the weapon', () => {
    const { t, a, b } = duel(wielding('fighter', 1, { item: 'item.glaive' }), 'creature.orc', [4, 2])
    const c = t.monster('creature.orc')
    t.edit((w) => { w.state.encounter!.positions[c] = { x: 4, y: 3, layer: 0 }; w.applyFeature(a, 'feature.cleave-stance', { source: a }) })
    expect(t.look((w) => insteadOfAttack(w, a, b)?.id)).toBe('action.cleaving-blow')
  })
  it('Point-Blank Shot is a wish about distance for shots alone, and the +1 is there without it', () => {
    const { t, a, b } = duel({ ...hero('ranger', 2), equipment: [{ item: 'item.longbow' }] }, 'creature.orc', [8, 2])
    const wish = (...tags: string[]) => t.look((w) => w.rule(a, 'comes-within', { tags }))
    const near = () => preview(t, a, b).parts.find((it) => it.source === 'feature.point-blank-shot')?.value
    expect([wish('ranged'), near()]).toEqual([0, 1])
    t.do({ type: 'use', actor: a, action: 'action.point-blank-shot' })
    expect([wish('ranged'), wish('melee'), near()]).toEqual([30, 0, 1])
  })
  it('Rapid Shot does nothing for a blade', () => {
    const { t, a } = duel({ ...wielding('fighter', 1, { item: 'item.longsword' }), scores: { str: 10, dex: 16, con: 10, int: 10, wis: 10, cha: 10 }, feats: ['feature.point-blank-shot', 'feature.rapid-shot'] })
    t.do({ type: 'use', actor: a, action: 'action.rapid-shot' })
    expect(t.look((w) => [fullAttack(w, a).map((s) => s.penalty), w.rule(a, 'attacks-fully', { tags: ['melee'] }), w.rule(a, 'attacks-fully', { tags: ['ranged'] })])).toEqual([[0], false, true])
  })
  it('whoever fails badly at a trip falls, unless the weapon is made for it', () => {
    const falls = (item: string) => {
      const { t, a, b } = duel({ ...wielding('fighter', 1, { item }), feats: [], scores: { str: 1, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } })
      t.dice(1, 1, 1, 1).do({ type: 'trip', actor: a, target: b })
      return t.has(a, 'feature.prone')
    }
    expect([falls('item.longsword'), falls('item.flail')]).toEqual([true, false])
  })
})

describe('light', () => {
  it('a caster keeps one Light at a time, for ten minutes per level, and others keep theirs', () => {
    const { t, a, cast } = duel(hero('cleric', 3))
    const [b, c] = [t.hero(hero('fighter', 1)), t.hero(hero('wizard', 1))]
    t.edit((w) => { w.state.encounter!.positions[b] = { x: 2, y: 3, layer: 0 }; w.touch() })
    const shining = () => [a, b, c].filter((id) => t.look((w) => w.rule(id, 'sheds-light')) === 20)
    t.edit((w) => w.applyFeature(c, 'feature.light', { source: c }))
    cast('light', 0, [b])
    expect(shining()).toEqual([b, c])
    const { ends } = Object.values(t.state.instances).find((i) => i.feature === 'feature.light' && i.source === a)!
    // 30 minutes are 300 rounds of six seconds.
    expect(ends).toEqual([{ on: 'rounds', left: 300, creature: a }])
    t.turnOf(a)
    cast('light', 0, [a])
    expect(shining()).toEqual([a, c])
  })
})
