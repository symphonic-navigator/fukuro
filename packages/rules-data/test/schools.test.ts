// The arcane schools and the spells that fill them. The numbers are those of the Core Rulebook.
import { describe, expect, it } from 'vitest'
import { buildFaults, castable, emptySlots, featureOptions, heroKinds, makeHero, openPicks, spellbooks, type HeroSpec } from '@fukuro/rules'
import { openField, Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const TENS = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
const LEVELS = [1, 2, 3, 4, 5]
const SCHOOLS = { abjuration: 'abjurer', conjuration: 'conjurer', divination: 'diviner', enchantment: 'enchanter', evocation: 'evoker', illusion: 'illusionist', necromancy: 'necromancer', transmutation: 'transmuter' }
type School = keyof typeof SCHOOLS
const names = Object.keys(SCHOOLS) as School[]
/** A halfling with Intelligence 16 (bonus 3) and Dexterity 12, and nothing else. */
const plain = (cls: string, level: number, choices: Record<string, string[]> = {}, more: Partial<HeroSpec> = {}): HeroSpec =>
  ({ name: 'X', ancestry: 'ancestry.halfling', scores: { ...TENS, int: 16 }, classes: [{ id: `class.${cls}`, level, choices }], ...more })
const mage = (school: School, level: number, opposed: School[] = [], more: Partial<HeroSpec> = {}, choices: Record<string, string[]> = {}) =>
  plain('wizard', level, { school: [`feature.${SCHOOLS[school]}`], ...(opposed.length ? { 'opposition-school': opposed.map((o) => `feature.opposed-${o}`) } : {}), ...choices }, more)
const at = (spec: HeroSpec) => { const t = new Table(content); return { t, id: t.hero(spec) } }
const stat = (spec: HeroSpec, name: string, tags: string[] = []) => { const { t, id } = at(spec); return t.stat(id, name, { tags }) }
const faultsOf = (spec: HeroSpec) => { const { t, id } = at(spec); return t.look((w) => buildFaults(w, id)) }
const prepared = (...spells: [string, number][]): Partial<HeroSpec> => ({ spells: { 'class.wizard': { known: [...new Set(spells.map(([s]) => `action.${s}`))], prepared: spells.map(([s, level]) => ({ spell: `action.${s}`, level })) } } })
/** Somebody beside an enemy that can take a lot. */
function duel(spec: HeroSpec, enemy = 'creature.orc', place: [number, number] = [3, 2]) {
  const t = new Table(content)
  const [a, b, friend] = [t.hero(spec), t.monster(enemy), t.hero({ ...plain('fighter', 1), name: 'F' })]
  t.edit((w) => { w.creature(b).damage = -200 })
  t.fight({ [a]: [2, 2], [b]: place, [friend]: [2, 4] }).turnOf(a)
  const use = (action: string, ...targets: string[]) => t.do({ type: 'use', actor: a, action: `action.${action}`, ...(targets.length ? { targets } : {}) })
  const cast = (spell: string, level: number, aim: { targets?: string[]; at?: [number, number] } = {}, ...answers: string[]) =>
    t.do({ type: 'cast', actor: a, book: 'class.wizard', spell: `action.${spell}`, level, ...(aim.targets ? { targets: aim.targets } : {}), ...(aim.at ? { at: { x: aim.at[0], y: aim.at[1], layer: 0 } } : {}) }, ...answers)
  const next = () => t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
  const uses = (name: string) => t.look((w) => w.usesLeft(a, name))
  const lasts = (feature: string) => Object.values(t.state.instances).find((i) => i.feature === `feature.${feature}`)?.ends
  return { t, a, b, friend, use, cast, next, uses, lasts }
}

describe('schools and what stands against them', () => {
  it('a specialist has a slot more on every level, only for the own school', () => {
    for (const school of names) for (const level of [1, 3, 5]) {
      const { t, id } = at(mage(school, level))
      const { t: u, id: none } = at(plain('wizard', level, { school: ['feature.universalist'] }))
      const [own, all] = [t.look((w) => spellbooks(w, id)[0]!), u.look((w) => spellbooks(w, none)[0]!)]
      expect(own.slots.slice(1), school).toEqual(all.slots.slice(1).map((n) => n + 1))
      expect(own.reserved!.map((r) => [r.tag, r.slots.slice(1)]), school).toEqual([[school, all.slots.slice(1).map(() => 1)]])
      expect(all.reserved ?? []).toEqual([])
    }
  })
  it('a specialist turns away from two others, somebody who studies all from none', () => {
    const { t, id } = at(mage('evocation', 1))
    const open = t.look((w) => openPicks(w, id)).choices.find((c) => c.choice === 'opposition-school')
    expect(open?.count).toBe(2)
    const options = t.look((w) => featureOptions(w, id, { progression: 'class.wizard', choice: 'opposition-school' })).map((o) => o.id)
    expect(options.sort()).toEqual(names.filter((s) => s !== 'evocation').map((s) => `feature.opposed-${s}`))
    const all = at(plain('wizard', 1, { school: ['feature.universalist'] }))
    expect(all.t.look((w) => openPicks(w, all.id)).choices.map((c) => c.choice)).not.toContain('opposition-school')
    expect(faultsOf(mage('evocation', 1, ['evocation', 'illusion'])).filter((f) => !f.missing)).not.toEqual([])
    expect(faultsOf(mage('evocation', 1, ['necromancy', 'illusion'])).filter((f) => !f.missing)).toEqual([])
  })
  it('a spell from there takes two slots, and is no weaker', () => {
    const { t, id } = at(mage('evocation', 1, ['enchantment', 'necromancy'], prepared(['magic-missile', 1], ['sleep', 1])))
    // 1, one for Intelligence 16 and one for the school.
    expect(t.look((w) => emptySlots(w, id, spellbooks(w, id)[0]!, 1))).toBe(0)
    expect(t.look((w) => castable(w, id)).filter((o) => o.level === 1).map((o) => [o.spell, o.left])).toEqual([['action.magic-missile', 1], ['action.sleep', 1]])
    expect(faultsOf(mage('evocation', 1, ['enchantment', 'necromancy'], prepared(['sleep', 1], ['sleep', 1]))).map((f) => f.text).join(' ')).toMatch(/4 slots of level 1 filled, but only 3/)
  })
  it('every school has something to prepare on each of the first three levels, but for the third of divination', () => {
    const spells = content.ofKind('action').filter((it) => it.spell && 'wizard' in it.spell.lists)
    for (const school of names) for (const level of school === 'divination' ? [1, 2] : [1, 2, 3]) expect(spells.filter((it) => it.spell!.school === school && it.spell!.lists['wizard'] === level).map((it) => it.id), `${school} ${level}`).not.toEqual([])
  })
  it('the ready-made wizard and a new one of each school follow the rules', () => {
    for (const level of LEVELS) {
      const { t, id } = at(hero('wizard', level))
      expect(t.look((w) => buildFaults(w, id)).map((f) => f.text), `level ${level}`).toEqual([])
      const open = t.look((w) => openPicks(w, id))
      expect([open.feats, open.choices, open.raises], `level ${level}`).toEqual([0, [], 0])
    }
    const kind = heroKinds(content).find((k) => k.id === 'hero-kind.wizard')!
    for (const feature of [...Object.values(SCHOOLS), 'universalist'].map((s) => `feature.${s}`)) {
      const { faults, spec, open } = makeHero(content, kind, { name: 'Mira', ancestry: 'ancestry.human', picks: { choices: { 'class.wizard': { school: [feature] } } } })
      expect([faults, open.choices, open.spells], feature).toEqual([[], [], []])
      expect(spec.classes[0]!.choices!['school'], feature).toEqual([feature])
      expect(spec.classes[0]!.choices!['opposition-school'] ?? [], feature).toHaveLength(feature === 'feature.universalist' ? 0 : 2)
    }
  })
})

describe('abjuration', () => {
  it('resists one kind of energy, chosen anew each day', () => {
    const { t, id } = at(mage('abjuration', 1))
    const now = () => ['fire', 'cold', 'acid'].map((type) => t.stat(id, `resist.${type}`))
    expect(now()).toEqual([5, 0, 0])
    t.do({ type: 'use', actor: id, action: 'action.choose-ward' }, 'feature.warded-against-cold')
    expect(now()).toEqual([0, 5, 0])
    expect(t.refused({ type: 'use', actor: id, action: 'action.choose-ward' })).toMatch(/left/)
    t.do({ type: 'rest', creatures: [id] })
    expect(now()).toEqual([0, 5, 0])
    t.do({ type: 'use', actor: id, action: 'action.choose-ward' }, 'feature.warded-against-acid')
    expect(now()).toEqual([0, 0, 5])
  })
  it('Protective Ward: 1 on armor class for friends within 10 feet, 2 from level 5 on, as many rounds as Intelligence', () => {
    for (const [level, bonus] of [[1, 1], [4, 1], [5, 2]] as const) {
      const { t, a, b, friend, use, uses, lasts } = duel(mage('abjuration', level))
      const before = [a, friend, b].map((id) => t.stat(id, 'ac'))
      expect(uses('protective-ward')).toBe(6)
      use('protective-ward')
      expect([a, friend, b].map((id, i) => t.stat(id, 'ac') - before[i]!)).toEqual([bonus, bonus, 0])
      expect(lasts('protective-ward')).toEqual([{ on: 'rounds', left: 3, creature: a }])
      t.edit((w) => { w.state.encounter!.positions[friend] = { x: 2, y: 6, layer: 0 } })
      expect(t.stat(friend, 'ac')).toBe(before[1])
    }
  })
})

describe('conjuration', () => {
  it('what is called stays longer', () => {
    const rounds = (school: School, level: number) => {
      const { t, a, cast, next, lasts } = duel(mage(school, level, [], prepared(['summon-monster-1', 1])))
      cast('summon-monster-1', 1, { at: [5, 5] })
      for (let i = 0; i < 6 && !lasts('summoned'); i++) next()
      return (lasts('summoned')![0] as { left: number }).left
    }
    expect([rounds('evocation', 5), rounds('conjuration', 1), rounds('conjuration', 5)]).toEqual([5, 2, 7])
  })
  it('Acid Dart: 1d6 and half the level, and no spell resistance', () => {
    const { t, b, use, uses } = duel(mage('conjuration', 4), 'creature.orc', [6, 2])
    t.dice(15, 3)
    use('conjured-dart', b)
    expect(t.happened('damage')[0]).toMatchObject({ target: b, amount: 5 })
    expect([t.happened('damage')[0]!.parts[0]!.type, uses('conjured-dart')]).toEqual(['acid', 5])
  })
})

describe('divination', () => {
  it('Forewarned: 1 on initiative, more with the level, and never left out of a surprise', () => {
    expect(LEVELS.map((n) => stat(mage('divination', n), 'initiative') - stat(mage('evocation', n), 'initiative'))).toEqual([1, 1, 1, 2, 2])
    const first = (school: School) => {
      const t = new Table(content)
      const [a, b, friend] = [t.hero(mage(school, 1)), t.monster('creature.orc'), t.hero({ ...plain('fighter', 1), name: 'F' })]
      const at = (x: number, y: number) => ({ x, y, layer: 0 })
      t.dice(20, 10, 5).do({ type: 'start-combat', map: openField(), unaware: [a, friend], positions: { [a]: at(2, 2), [b]: at(8, 8), [friend]: at(2, 4) } })
      const acts: string[] = []
      for (let i = 0; i < 3 && t.state.encounter!.surprise; i++) {
        const who = t.state.encounter!.order[t.state.encounter!.current]!.creature
        acts.push(who === a ? 'mage' : who === b ? 'orc' : 'friend')
        t.do({ type: 'end-turn', actor: who })
      }
      return acts
    }
    expect(first('evocation')).toEqual(['orc'])
    expect(first('divination')).toEqual(['mage', 'orc'])
  })
  it("Diviner's Fortune: a touch that helps with every roll for a round", () => {
    const { t, a, friend, use, lasts } = duel(mage('divination', 4))
    t.edit((w) => { w.state.encounter!.positions[friend] = { x: 2, y: 3, layer: 0 } })
    const now = () => ['attack', 'save.will', 'skill.climb', 'ability-check.str', 'damage.weapon'].map((s) => t.stat(friend, s))
    const before = now()
    use('diviners-fortune', friend)
    expect(now().map((n, i) => n - before[i]!)).toEqual([2, 2, 2, 2, 0])
    expect(lasts('diviners-fortune')).toEqual([{ on: 'rounds', left: 1, creature: a }])
  })
})

describe('enchantment', () => {
  it('Enchanting Smile: 2 on Bluff, Diplomacy and Intimidate, 3 from level 5 on', () => {
    const more = (n: number) => ['bluff', 'diplomacy', 'intimidate', 'heal'].map((s) => stat(mage('enchantment', n), `skill.${s}`) - stat(mage('evocation', n), `skill.${s}`))
    expect([more(1), more(4), more(5)]).toEqual([[2, 2, 2, 0], [2, 2, 2, 0], [3, 3, 3, 0]])
  })
  it('Dazing Touch: dazed for a round, but nobody with more hit dice than the wizard', () => {
    const { t, a, b, use, lasts } = duel(mage('enchantment', 1), 'creature.goblin')
    t.dice(15)
    use('enchanters-touch', b)
    expect([t.has(b, 'feature.dazed'), lasts('dazed')]).toEqual([true, [{ on: 'rounds', left: 1, creature: a }]])
    const big = duel(mage('enchantment', 3), 'creature.ogre')
    expect(big.t.refused({ type: 'use', actor: big.a, action: 'action.enchanters-touch', targets: [big.b] })).toMatch(/up to 3 hit dice/)
  })
})

describe('illusion', () => {
  it('Blinding Ray: blind for a round, or only dazzled if they have more hit dice', () => {
    const after = (level: number) => { const { t, b, use } = duel(mage('illusion', level), 'creature.ogre', [6, 2]); t.dice(15); use('blinding-ray', b); return [t.has(b, 'feature.blinded'), t.has(b, 'feature.dazzled')] }
    expect([after(3), after(4)]).toEqual([[false, true], [true, false]])
  })
})

describe('necromancy', () => {
  const turn = { 'power-over-undead': ['feature.power-to-turn'] }
  const command = { 'power-over-undead': ['feature.power-to-command'] }
  it('Power over Undead: a choice of its own, 3 and Intelligence times a day', () => {
    const open = (school: School) => { const { t, id } = at(mage(school, 1)); return t.look((w) => openPicks(w, id)).choices.map((c) => c.choice) }
    expect([open('necromancy').includes('power-over-undead'), open('evocation').includes('power-over-undead')]).toEqual([true, false])
    const { t, id } = at(mage('necromancy', 1, ['illusion', 'evocation'], {}, turn))
    expect([t.has(id, 'feature.turn-undead'), t.look((w) => w.usesLeft(id, 'channel')), t.look((w) => buildFaults(w, id)).filter((f) => !f.missing)]).toEqual([true, 6, []])
  })
  it('Turn Undead: undead within 30 feet run for a minute, unless they save against 10, half the level and Charisma (a halfling has 12)', () => {
    const { t, b, use, uses, lasts, a } = duel(mage('necromancy', 5, [], {}, turn), 'creature.skeleton')
    t.dice(1)
    use('turn-undead')
    expect(t.happened('save')[0]).toMatchObject({ saver: b, dc: 13 })
    expect([t.look((w) => w.rule(b, 'control')), uses('channel'), lasts('turned')]).toEqual(['flees', 5, [{ on: 'rounds', left: 10, creature: a }]])
    const living = duel(mage('necromancy', 5, [], {}, turn))
    living.t.dice(1)
    living.use('turn-undead')
    expect(living.t.has(living.b, 'feature.turned')).toBe(false)
  })
  it('those with a mind of their own save again every round', () => {
    const after = (creature: string) => { const { t, a, b, use, next } = duel(mage('necromancy', 5, [], {}, turn), creature); t.dice(1); use('turn-undead'); t.dice(20); next(); return t.has(b, 'feature.turned') }
    expect([after('creature.ghoul'), after('creature.skeleton')]).toEqual([false, true])
  })
  it('Command Undead: they serve, as many hit dice as the wizard has levels', () => {
    const t = new Table(content)
    const a = t.hero(mage('necromancy', 3, [], {}, command))
    const bones = Array.from({ length: 5 }, () => t.monster('creature.skeleton'))
    t.fight({ [a]: [5, 5], ...Object.fromEntries(bones.map((id, i) => [id, [3 + i, 8] as [number, number]])) }).turnOf(a)
    const servants = () => bones.filter((id) => t.look((w) => w.rule(id, 'control')) === 'serves').length
    t.dice(1, 1, 1, 1, 1).do({ type: 'use', actor: a, action: 'action.command-undead' })
    expect(servants()).toBe(3)
    // Whoever serves already counts.
    t.turnOf(a).dice(1, 1, 1, 1, 1).do({ type: 'use', actor: a, action: 'action.command-undead' })
    expect(servants()).toBe(3)
  })
  it('Grave Touch: shaken for half the level, and those who are shaken already run for a round if they are weaker', () => {
    const { t, a, b, use, lasts } = duel(mage('necromancy', 5))
    t.dice(15)
    use('grave-touch', b)
    expect([t.has(b, 'feature.shaken'), lasts('grave-chill')]).toEqual([true, [{ on: 'rounds', left: 2, creature: a }]])
    t.turnOf(a).dice(15)
    use('grave-touch', b)
    expect([t.has(b, 'feature.frightened'), lasts('grave-terror')]).toEqual([true, [{ on: 'rounds', left: 1, creature: a }]])
    // An ogre has 4 hit dice, no fewer than a wizard of level 4 has levels.
    const strong = duel(mage('necromancy', 4), 'creature.ogre')
    strong.t.dice(15)
    strong.use('grave-touch', strong.b)
    strong.t.turnOf(strong.a).dice(15)
    strong.use('grave-touch', strong.b)
    expect([strong.t.has(strong.b, 'feature.shaken'), strong.t.has(strong.b, 'feature.frightened')]).toEqual([true, false])
  })
})

describe('transmutation', () => {
  it('Physical Enhancement: 1 on a bodily ability, 2 from level 5 on, chosen anew each day', () => {
    const { t, id } = at(mage('transmutation', 5))
    const now = () => ['str', 'dex', 'con'].map((s) => t.stat(id, `score.${s}`))
    expect(now()).toEqual([8, 12, 12])
    t.do({ type: 'use', actor: id, action: 'action.choose-body' }, 'feature.stronger-body')
    expect(now()).toEqual([10, 12, 10])
    expect(stat(mage('transmutation', 4), 'score.con')).toBe(11)
  })
  it('Telekinetic Fist: 1d4 and half the level', () => {
    const { t, b, use } = duel(mage('transmutation', 4), 'creature.orc', [6, 2])
    t.dice(15, 3)
    use('telekinetic-fist', b)
    expect(t.happened('damage')[0]).toMatchObject({ target: b, amount: 5 })
  })
})

describe('spells for them', () => {
  /** Level 5, Intelligence 16, only that spell prepared. */
  const ready = (spell: string, level: number, enemy?: string, place?: [number, number]) => { const d = duel(plain('wizard', 5, { school: ['feature.universalist'] }, prepared([spell, level])), enemy, place); return { ...d, go: (aim: { targets?: string[]; at?: [number, number] } = {}, ...answers: string[]) => d.cast(spell, level, aim, ...answers) } }
  it('Anticipate Peril: up to 5 on the next initiative, and only on that', () => {
    const { t, id } = at(plain('wizard', 3, { school: ['feature.universalist'] }, prepared(['anticipate-peril', 1])))
    const before = t.stat(id, 'initiative')
    t.do({ type: 'cast', actor: id, book: 'class.wizard', spell: 'action.anticipate-peril', level: 1, targets: [id] })
    expect(t.stat(id, 'initiative') - before).toBe(3)
    const orc = t.monster('creature.orc')
    t.fight({ [id]: [2, 2], [orc]: [8, 8] })
    expect(t.stat(id, 'initiative')).toBe(before)
  })
  it('See Invisibility', () => {
    const { t, a, b, go } = ready('see-invisibility', 2)
    t.edit((w) => w.applyFeature(b, 'feature.invisible', { source: b }))
    go()
    expect(t.look((w) => w.rule(a, 'sees-invisible'))).toBe(true)
  })
  it('Glitterdust blinds and shows what cannot be seen', () => {
    const { t, b, go, next } = ready('glitterdust', 2, 'creature.orc', [7, 7])
    t.edit((w) => w.applyFeature(b, 'feature.invisible', { source: b }))
    t.dice(1)
    go({ at: [7, 7] })
    expect([t.has(b, 'feature.blinded-by-dust'), t.look((w) => w.rule(b, 'outlined')), t.look((w) => w.rule(b, 'blind'))]).toEqual([true, true, true])
    // A new save at the end of each turn, and the dust stays.
    next()
    t.dice(20)
    next()
    expect([t.look((w) => w.rule(b, 'blind')), t.look((w) => w.rule(b, 'outlined'))]).toEqual([false, true])
  })
  it('Acid Arrow burns on for a round for every three levels', () => {
    const { t, a, b, go, next } = ready('acid-arrow', 2, 'creature.orc', [8, 8])
    t.dice(15, 2, 3)
    go({ targets: [b] })
    expect(t.happened('damage')[0]!.amount).toBe(5)
    t.dice(4, 4)
    next()
    expect(t.happened('damage')[0]!.amount).toBe(8)
    while (t.state.encounter!.order[t.state.encounter!.current]!.creature !== a) next()
    expect(t.has(b, 'feature.acid-arrow')).toBe(false)
  })
  it('Stinking Cloud: nobody inside can do more than move', () => {
    const { t, b, go } = ready('stinking-cloud', 3, 'creature.orc', [9, 9])
    t.dice(1)
    go({ at: [9, 9] })
    expect(t.look((w) => w.rule(b, 'move-only'))).toBe(true)
  })
  it('Deep Slumber: 10 hit dice', () => {
    const { t, b, go, next, a } = ready('deep-slumber', 3, 'creature.ogre', [8, 8])
    t.dice(1)
    go({ at: [8, 8] })
    t.dice(1, 1, 1, 1)
    for (let i = 0; i < 4 && !t.has(b, 'feature.asleep') && !(i > 0 && t.state.encounter!.order[t.state.encounter!.current]!.creature === a); i++) { t.dice(1, 1); next() }
    expect(t.has(b, 'feature.asleep')).toBe(true)
  })
  it('Vanish: a round per level, 5 at most', () => {
    const { t, a, friend, go, lasts } = ready('vanish-from-sight', 1)
    t.edit((w) => { w.state.encounter!.positions[friend] = { x: 2, y: 3, layer: 0 } })
    go({ targets: [friend] })
    expect([t.look((w) => w.rule(friend, 'invisible')), lasts('invisible')]).toEqual([true, [{ on: 'rounds', left: 5, creature: a }]])
  })
  it('Blur and Displacement make others miss', () => {
    const chance = (spell: string, level: number) => { const { t, a, go } = ready(spell, level); go({ targets: [a] }); return t.stat(a, 'miss-chance') }
    expect([chance('blur', 2), chance('displacement', 3)]).toEqual([20, 50])
  })
  it('Ray of Enfeeblement: 1d6 and half the level off Strength, half after a save, never below 1', () => {
    const lost = (die: number, save: number) => { const { t, b, go } = ready('ray-of-enfeeblement', 1, 'creature.orc', [6, 2]); const before = t.stat(b, 'score.str'); t.dice(15, save, die); go({ targets: [b] }); return before - t.stat(b, 'score.str') }
    expect([lost(4, 1), lost(5, 20)]).toEqual([6, 3])
    const { t, b, go } = ready('ray-of-enfeeblement', 1, 'creature.orc', [6, 2])
    t.edit((w) => { w.creature(b).scores.str = 4 })
    t.dice(15, 1, 6)
    go({ targets: [b] })
    expect(t.stat(b, 'score.str')).toBe(1)
  })
  it('False Life: 1d10 and the level as temporary hit points, for hours', () => {
    const { t, a, go, lasts } = ready('false-life', 2)
    t.dice(7)
    go()
    expect([t.state.creatures[a]!.temporary, lasts('false-life')]).toEqual([12, [{ on: 'rounds', left: 3000, creature: a }]])
  })
  it('Vampiric Touch: 1d6 for every two levels, and whoever casts it has them for an hour', () => {
    const { t, a, b, go } = ready('vampiric-touch', 3)
    const before = t.hp(b)
    t.dice(15, 4, 5)
    go({ targets: [b] })
    expect([before - t.hp(b), t.state.creatures[a]!.temporary]).toEqual([9, 9])
    // Never more than it takes to kill them.
    const weak = ready('vampiric-touch', 3)
    weak.t.edit((w) => { w.creature(weak.b).damage = 0; w.creature(weak.b).damage = w.hp(weak.b) + 11; w.creature(weak.b).scores.con = 12 })
    const left = weak.t.hp(weak.b) + weak.t.stat(weak.b, 'score.con')
    weak.t.dice(15, 6, 6)
    weak.go({ targets: [weak.b] })
    expect(weak.t.state.creatures[weak.a]!.temporary).toBe(Math.min(12, Math.max(0, left)))
  })
  it('Ray of Exhaustion: 6 off Strength and Dexterity, half the speed; a save leaves them tired', () => {
    const after = (save: number) => { const { t, b, go } = ready('ray-of-exhaustion', 3, 'creature.orc', [6, 2]); const now = () => ['score.str', 'score.dex', 'speed'].map((s) => t.stat(b, s)); const before = now(); t.dice(15, save); go({ targets: [b] }); return now().map((n, i) => n - before[i]!) }
    expect([after(1), after(20)]).toEqual([[-6, -6, -15], [-2, -2, 0]])
  })
  it("Fox's Cunning, Expeditious Retreat and Fly", () => {
    const more = (spell: string, level: number, what: string, self = false) => { const { t, a, go } = ready(spell, level); const before = t.stat(a, what); go(self ? {} : { targets: [a] }); return t.stat(a, what) - before }
    // A halfling walks 20 feet.
    expect([more('foxs-cunning', 2, 'score.int'), more('expeditious-retreat', 1, 'speed', true), more('fly', 3, 'speed')]).toEqual([4, 30, 40])
  })
})
