// Sorcerer, bard and ranger. The numbers are those of the Core Rulebook.
import { describe, expect, it } from 'vitest'
import { buildFaults, castable, damageSpan, fullAttack, mainWeapon, profile, weaponTraits, featureOptions, heroKinds, levelProblem, levelUp, loadGame, look, loreOf, makeHero, onlyInFight, openPicks, optionsFor, previewAttack, rest, saveGame, spellbooks, spellDc, spellFailure, studyOf, tagsOf, whoKnows, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const TENS = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
/** A halfling with Charisma 16 (bonus 3) and Wisdom 14, and nothing else. */
const plain = (cls: string, level: number, choices: Record<string, string[]> = {}, more: Partial<HeroSpec> = {}): HeroSpec =>
  ({ name: 'X', ancestry: 'ancestry.halfling', scores: { ...TENS, cha: 14, wis: 14 }, classes: [{ id: `class.${cls}`, level, choices }], ...more })
const blood = (name: string, level: number, more: Partial<HeroSpec> = {}) => plain('sorcerer', level, { bloodline: [`feature.${name}-bloodline${name === 'draconic' ? ':red' : ''}`] }, more)
const at = (spec: HeroSpec) => { const t = new Table(content); return { t, id: t.hero(spec) } }
const stat = (spec: HeroSpec, name: string, tags: string[] = []) => { const { t, id } = at(spec); return t.stat(id, name, { tags }) }
/** Somebody beside an enemy that can take a lot. */
function duel(spec: HeroSpec, enemy = 'creature.orc', place: [number, number] = [3, 2]) {
  const t = new Table(content)
  const [a, b, friend] = [t.hero(spec), t.monster(enemy), t.hero({ ...plain('fighter', 1), name: 'F' })]
  t.edit((w) => { w.creature(b).damage = -200 })
  t.fight({ [a]: [2, 2], [b]: place, [friend]: [2, 4] }).turnOf(a)
  const use = (action: string, ...targets: string[]) => t.do({ type: 'use', actor: a, action: `action.${action}`, ...(targets.length ? { targets } : {}) })
  /** Round for round until it is their turn again. */
  const round = () => { t.do({ type: 'end-turn', actor: a }); for (let i = 0; i < 6 && t.state.encounter!.order[t.state.encounter!.current]!.creature !== a; i++) t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature }) }
  const uses = (name: string) => t.look((w) => w.usesLeft(a, name))
  return { t, a, b, friend, use, round, uses }
}
const faultsOf = (spec: HeroSpec) => { const { t, id } = at(spec); return t.look((w) => buildFaults(w, id)).map((f) => f.text) }
const LEVELS = [1, 2, 3, 4, 5]

describe('all three', () => {
  it.each(['sorcerer', 'bard', 'ranger'])('the ready-made %s follows the rules on every level, with nothing left to choose', (who) => {
    for (const level of LEVELS) {
      const { t, id } = at(hero(who, level))
      expect(t.look((w) => buildFaults(w, id)).map((f) => f.text), `level ${level}`).toEqual([])
      const open = t.look((w) => openPicks(w, id))
      expect([open.feats, open.choices, open.spells, open.raises], `level ${level}`).toEqual([0, [], [], 0])
    }
  })
  it('hit dice, base attack and good saves', () => {
    // Constitution 10. Halflings have +1 on saves. Level 5: 6 + 4 * 4, 8 + 4 * 5, 10 + 4 * 6.
    const all = (cls: string) => [stat(plain(cls, 5), 'hp'), stat(plain(cls, 5), 'bab'), ...['fort', 'ref', 'will'].map((s) => stat(plain(cls, 5), `save.${s}`) - 1)]
    // Wisdom 14 counts for Will, Dexterity 12 for Reflex.
    expect([all('sorcerer'), all('bard'), all('ranger')]).toEqual([[22, 2, 1, 2, 6], [28, 3, 1, 5, 6], [34, 5, 4, 5, 3]])
  })
})

describe('casting without preparing', () => {
  const slots = (cls: string, level: number) => { const { t, id } = at(plain(cls, level, {}, { scores: { ...TENS, cha: 8 } })); return t.look((w) => spellbooks(w, id)[0]?.slots.slice(1)) }
  it('slots and known spells of the sorcerer', () => {
    expect(LEVELS.map((n) => slots('sorcerer', n))).toEqual([[3], [4], [5], [6, 3], [6, 4]])
    const known = (cls: string, level: number) => { const { t, id } = at(plain(cls, level)); return t.look((w) => spellbooks(w, id)[0]!.knows!.slice(1)) }
    expect(LEVELS.map((n) => known('sorcerer', n))).toEqual([[2], [2], [3], [3, 1], [4, 2]])
    expect(LEVELS.map((n) => known('bard', n))).toEqual([[2], [3], [4], [4, 2], [4, 3]])
  })
  it('slots of the bard', () => { expect(LEVELS.map((n) => slots('bard', n))).toEqual([[1], [2], [3], [3, 1], [4, 2]]) })
  it('each known spell can be cast as long as there is a slot, and a night brings them back', () => {
    const spec = blood('infernal', 1, { spells: { 'class.sorcerer': { known: ['action.magic-missile', 'action.sleep'] } } })
    const { t, a, b } = duel(spec)
    const left = () => Object.fromEntries(t.look((w) => castable(w, a)).filter((o) => o.level === 1).map((o) => [o.spell.slice(7), o.left]))
    // 3 and one for Charisma 16.
    expect(left()).toEqual({ 'magic-missile': 4, sleep: 4 })
    t.do({ type: 'cast', actor: a, book: 'class.sorcerer', spell: 'action.magic-missile', level: 1, targets: [b] })
    expect(left()).toEqual({ 'magic-missile': 3, sleep: 3 })
    t.edit((w) => { w.state.encounter = null; rest(w, [a]) })
    expect(left()).toEqual({ 'magic-missile': 4, sleep: 4 })
  })
  it('has all cantrips of the list, and cannot learn more than the table says', () => {
    const cantrips = (cls: string) => { const { t, id } = at(plain(cls, 1)); return t.look((w) => castable(w, id)).filter((o) => o.level === 0).map((o) => o.spell.slice(7)) }
    expect(cantrips('bard')).toEqual(['daze', 'flare', 'light', 'lullaby', 'resistance', 'unwitting-ally'])
    expect(cantrips('sorcerer')).toContain('ray-of-frost')
    expect(faultsOf(plain('sorcerer', 1, { bloodline: ['feature.fey-bloodline'] }, { spells: { 'class.sorcerer': { known: ['action.sleep', 'action.grease', 'action.shield'] } } })).join(' ')).toMatch(/3 spells of level 1 known, but only 2/)
  })
})

describe('one known spell for another', () => {
  const rising = (cls: string, level: number, known: string[]) => {
    const { t, id } = at(plain(cls, level, cls === 'sorcerer' ? { bloodline: ['feature.fey-bloodline'] } : { 'versatile-performance': ['feature.versatile-strings'] }, { spells: { [`class.${cls}`]: { known: known.map((s) => `action.${s}`) } } }))
    t.edit((w) => { w.creature(id).experience = 1e6 })
    const spells = (dropped: string[], fresh: string[]) => ({ into: `class.${cls}`, spells: { [`class.${cls}`]: { ...(dropped.length ? { dropped: dropped.map((s) => `action.${s}`) } : {}), known: fresh.map((s) => `action.${s}`) } } })
    const problem = (dropped: string[], fresh: string[]) => t.look((w) => levelProblem(w, id, spells(dropped, fresh)))
    return { t, id, problem, take: (dropped: string[], fresh: string[]) => { t.edit((w) => levelUp(w, id, spells(dropped, fresh))); return t.state.creatures[id]!.spellbooks[`class.${cls}`]!.known.map((s) => s.slice(7)) } }
  }
  it('a sorcerer changes one on level 4, of the same level, together with the new ones', () => {
    const it3 = rising('sorcerer', 3, ['sleep', 'grease', 'shield'])
    expect(it3.problem(['sleep'], ['magic-missile', 'mirror-image'])).toBeNull()
    // Two of level 2, or one more of level 1 than there is room for.
    expect(it3.problem(['sleep'], ['mirror-image', 'invisibility'])).toMatch(/2 spells of level 2 known, but only 1/)
    expect(it3.problem([], ['magic-missile'])).toMatch(/4 spells of level 1 known, but only 3/)
    expect(it3.problem(['magic-missile'], [])).toMatch(/cannot be given up now/)
    expect(it3.problem(['sleep'], ['sleep'])).toMatch(/given up and learned at once/)
    expect(it3.problem([], ['sleep'])).toMatch(/known already/)
    expect(it3.take(['sleep'], ['magic-missile', 'mirror-image'])).toEqual(['grease', 'shield', 'magic-missile', 'mirror-image'])
  })
  it('not on level 3 or 5, and never without a new level', () => {
    expect(rising('sorcerer', 2, ['sleep', 'grease']).problem(['sleep'], ['shield'])).toMatch(/cannot be given up now/)
    expect(rising('sorcerer', 4, ['sleep', 'grease', 'shield', 'mirror-image']).problem(['sleep'], ['magic-missile'])).toMatch(/cannot be given up now/)
    const four = rising('sorcerer', 4, ['sleep', 'grease', 'shield', 'mirror-image'])
    expect(four.t.look((w) => levelProblem(w, four.id, { spells: { 'class.sorcerer': { dropped: ['action.sleep'] } } }))).toMatch(/cannot be given up now/)
  })
  it('a bard on level 5, and only below the highest level they can cast', () => {
    const it4 = rising('bard', 4, ['sleep', 'grease', 'charm-person', 'hideous-laughter', 'mirror-image', 'invisibility'])
    expect(it4.problem(['mirror-image'], [])).toMatch(/cannot be given up now/)
    expect(it4.problem(['sleep'], ['cure-light-wounds'])).toBeNull()
  })
})

describe('bloodlines', () => {
  const extra = (name: string, level: number) => { const { t, id } = at(blood(name, level)); return t.look((w) => spellbooks(w, id)[0]!.extra.map((e) => e.spell.slice(7))) }
  it('bring a spell at level 3 and another one at level 5', () => {
    for (const [name, first, second] of [['infernal', 'protection-from-good', 'scorching-ray'], ['celestial', 'bless', 'resist-energy'], ['fey', 'entangle', 'hideous-laughter'], ['draconic', 'mage-armor', 'resist-energy']] as const) {
      expect([extra(name, 2), extra(name, 3), extra(name, 4), extra(name, 5)], name).toEqual([[], [first], [first], [first, second]])
      const { t, id } = at(blood(name, 5))
      expect(t.look((w) => castable(w, id)).filter((o) => o.level > 0 && o.left > 0).map((o) => o.spell)).toEqual(expect.arrayContaining([`action.${first}`, `action.${second}`]))
    }
  })
  it('make one more skill a class skill', () => {
    for (const [name, skill] of [['infernal', 'diplomacy'], ['celestial', 'heal'], ['fey', 'knowledge-nature'], ['draconic', 'perception']] as const) {
      const more = (n: string) => stat(blood(n, 1, { skills: { [skill]: 1 } }), `skill.${skill}`)
      expect(more(name) - more(name === 'fey' ? 'infernal' : 'fey'), name).toBe(3)
    }
  })
  it('make some spells harder to resist', () => {
    const dc = (name: string, spell: string) => { const { t, id } = at(blood(name, 5)); return t.look((w) => spellDc(w, id, spellbooks(w, id)[0]!, `action.${spell}`, 1)) }
    // 10, the level of the spell and Charisma 16.
    expect([dc('celestial', 'charm-person'), dc('infernal', 'charm-person'), dc('infernal', 'sleep'), dc('fey', 'sleep')]).toEqual([14, 16, 14, 16])
  })
  it('Infernal: resists fire and poison from level 3 on', () => {
    expect([2, 3].map((n) => [stat(blood('infernal', n), 'resist.fire'), stat(blood('infernal', n), 'save.fort', ['poison']) - stat(blood('infernal', n), 'save.fort')])).toEqual([[0, 0], [5, 2]])
  })
  it('Corrupting Touch: shaken for a round per two levels, 3 and Charisma times a day', () => {
    const { t, a, b, use, uses } = duel(blood('infernal', 5))
    expect(uses('corrupting-touch')).toBe(6)
    t.dice(15)
    use('corrupting-touch', b)
    expect([uses('corrupting-touch'), t.has(b, 'feature.shaken')]).toEqual([5, true])
    expect(Object.values(t.state.instances).find((i) => i.feature === 'feature.corrupted')!.ends).toEqual([{ on: 'rounds', left: 2, creature: a }])
    // A second touch frightens nobody.
    t.turnOf(a).dice(15)
    use('corrupting-touch', b)
    expect([t.has(b, 'feature.shaken'), t.has(b, 'feature.frightened')]).toEqual([true, false])
  })
  it('Heavenly Fire burns only the evil, and heals each of the good once a day', () => {
    const { t, a, b, friend, use } = duel({ ...blood('celestial', 4), alignment: 'NG' }, 'creature.orc', [6, 2])
    t.dice(15, 3)
    use('heavenly-fire', b)
    expect(t.happened('damage')[0]).toMatchObject({ target: b, amount: 5 })
    t.edit((w) => { w.creature(friend).alignment = 'LG'; w.creature(friend).damage = 8 })
    t.turnOf(a).dice(4)
    use('heavenly-fire-healing', friend)
    expect(t.happened('heal')[0]).toMatchObject({ target: friend, amount: 6 })
    t.turnOf(a)
    expect(t.refused({ type: 'use', actor: a, action: 'action.heavenly-fire-healing', targets: [friend] })).toMatch(/has had it already$/)
    const other = duel(blood('celestial', 1), 'creature.wolf', [6, 2])
    expect(other.t.refused({ type: 'use', actor: other.a, action: 'action.heavenly-fire', targets: [other.b] })).toMatch(/only affects evil/)
  })
  it('Celestial: what they call is harder to hurt', () => {
    const { t, a } = duel(blood('celestial', 5, { spells: { 'class.sorcerer': { known: ['action.summon-monster-1'] } } }))
    t.do({ type: 'cast', actor: a, book: 'class.sorcerer', spell: 'action.summon-monster-1', level: 1, at: { x: 5, y: 5, layer: 0 } })
    for (let i = 0; i < 4 && !Object.values(t.state.instances).some((it) => it.feature === 'feature.summoned'); i++) t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
    const beast = Object.values(t.state.instances).find((i) => i.feature === 'feature.summoned')!.bearer.id
    expect(t.has(beast, 'feature.heavenly-guard')).toBe(true)
    const before = t.hp(beast)
    // Half of level 5 is 2.
    t.edit((w) => w.damage({ target: beast, source: a, parts: [{ amount: 5, type: 'slashing', label: 'x' }] }))
    expect(before - t.hp(beast)).toBe(3)
  })
  it('Laughing Touch: only a move action for a round, and never twice a day', () => {
    const { t, a, b, use } = duel(blood('fey', 1))
    t.dice(15)
    use('laughing-touch', b)
    expect(t.look((w) => w.rule(b, 'move-only'))).toBe(true)
    t.turnOf(a)
    expect(t.refused({ type: 'use', actor: a, action: 'action.laughing-touch', targets: [b] })).toMatch(/has had it already$/)
  })
  it('Fey: rough ground does not slow them from level 3 on', () => {
    expect([2, 3].map((n) => { const { t, id } = at(blood('fey', n)); return t.look((w) => w.rule(id, 'ignores-difficult-terrain')) })).toEqual([false, true])
  })
})

describe('the blood of a dragon', () => {
  const ENERGY = { black: 'acid', blue: 'electricity', green: 'acid', red: 'fire', white: 'cold', brass: 'fire', bronze: 'electricity', copper: 'acid', gold: 'fire', silver: 'cold' }
  const of = (dragon: string, level: number, more: Partial<HeroSpec> = {}) => plain('sorcerer', level, { bloodline: [`feature.draconic-bloodline:${dragon}`] }, more)
  const knows = (...spells: string[]): Partial<HeroSpec> => ({ spells: { 'class.sorcerer': { known: spells.map((s) => `action.${s}`) } } })
  const cast = (t: Table, a: string, spell: string, level: number, more: object) => t.do({ type: 'cast', actor: a, book: 'class.sorcerer', spell: `action.${spell}`, level, ...more } as never)
  it('ten dragons, each with its energy: resistance 5 and 1 natural armor from level 3 on', () => {
    expect(Object.keys(content.feature('feature.draconic-bloodline').asks!)).toEqual(Object.keys(ENERGY))
    const all = ['acid', 'cold', 'electricity', 'fire']
    for (const [dragon, energy] of Object.entries(ENERGY)) {
      expect([1, 2, 3, 5].map((n) => all.map((it) => stat(of(dragon, n), `resist.${it}`))), dragon).toEqual([[0, 0, 0, 0], [0, 0, 0, 0], ...[3, 5].map(() => all.map((it) => (it === energy ? 5 : 0)))])
    }
    expect([2, 3].map((n) => stat(of('red', n), 'ac') - stat(blood('fey', n), 'ac'))).toEqual([0, 1])
    expect(stat(of('red', 3), 'ac', ['touch']) - stat(blood('fey', 3), 'ac', ['touch'])).toBe(0)
  })
  it('it has to be said which dragon', () => {
    const { t, id } = at(plain('fighter', 1))
    t.edit((w) => { w.creature(id).experience = 1e6 })
    const problem = (pick: string) => t.look((w) => levelProblem(w, id, { into: 'class.sorcerer', choices: { 'class.sorcerer': { bloodline: [pick] } } }))
    expect([problem('feature.draconic-bloodline'), problem('feature.draconic-bloodline:gold')]).toEqual(['Draconic Bloodline has to say what it is for', null])
  })
  it('spells of its energy hurt for 1 more per die, and no others', () => {
    const burn = (dragon: string) => { const { t, a, b } = duel(of(dragon, 3, knows('burning-hands'))); t.dice(2, 3, 4, 1); cast(t, a, 'burning-hands', 1, { at: { x: 3, y: 2, layer: 0 } }); return t.happened('damage').find((it) => it.target === b)!.amount }
    // 3d4 at level 3.
    expect([burn('red'), burn('gold'), burn('blue')]).toEqual([12, 12, 9])
  })
  it('every missile of its own, critical dice too, and what a spell does later', () => {
    const { t, a, b } = duel(of('black', 5, knows('acid-arrow')), 'creature.orc', [6, 2])
    t.dice(15, 2, 2)
    cast(t, a, 'acid-arrow', 2, { targets: [b] })
    expect(t.happened('damage')[0]).toMatchObject({ target: b, amount: 6 })
    t.dice(1, 2)
    for (let i = 0; i < 4 && (i === 0 || t.happened('damage').length === 0); i++) t.do({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature })
    expect(t.happened('damage')[0]).toMatchObject({ target: b, amount: 5 })
    const ray = duel(of('red', 5, knows('scorching-ray')), 'creature.orc', [6, 2])
    ray.t.dice(20, 20, 1, 1, 1, 1, 1, 1, 1, 1)
    cast(ray.t, ray.a, 'scorching-ray', 2, { targets: [ray.b] })
    expect(ray.t.happened('damage')[0]!.amount).toBe(16)
  })
  it('the card and the minds know of it', () => {
    const { t, id } = at(of('red', 5))
    expect(t.look((w) => damageSpan(w, content.action('action.scorching-ray'), id, 5))).toEqual({ least: 8, most: 28, average: 18 })
  })
  it('Dragon Claws: two at the full bonus, 1d4 and smaller for the small, 3 and Charisma rounds a day', () => {
    const { t, a, b, use, round, uses } = duel(of('red', 1, { equipment: [{ item: 'item.spear' }] }))
    expect(uses('dragon-claws')).toBe(6)
    const before = t.look((w) => mainWeapon(w, a))
    use('dragon-claws')
    expect([uses('dragon-claws'), t.state.encounter!.turns[a]!.standard]).toEqual([5, 1])
    expect(t.look((w) => fullAttack(w, a)).map((it) => [it.label, it.penalty])).toEqual([['claw', 0], ['claw', 0]])
    // A halfling.
    expect(t.look((w) => profile(w, a, mainWeapon(w, a)).dice)).toBe('1d3')
    const human = at({ ...of('red', 1), ancestry: 'ancestry.human' })
    human.t.edit((w) => w.applyFeature(human.id, 'feature.dragon-claws', { source: human.id }))
    expect(human.t.look((w) => profile(w, human.id, mainWeapon(w, human.id)).dice)).toBe('1d4')
    t.dice(15, 2).do({ type: 'attack', actor: a, target: b })
    expect(t.happened('damage')).toHaveLength(1)
    round()
    expect(uses('dragon-claws')).toBe(4)
    use('dragon-claws')
    expect([uses('dragon-claws'), t.look((w) => mainWeapon(w, a))]).toEqual([4, before])
  })
  it('the claws count as magic from level 5 on', () => {
    const traits = (n: number) => { const { t, id } = at(of('red', n)); t.edit((w) => w.applyFeature(id, 'feature.dragon-claws', { source: id })); return t.look((w) => weaponTraits(w, mainWeapon(w, id), id)) }
    expect([4, 5].map((n) => traits(n).includes('magic'))).toEqual([false, true])
  })
})

describe('songs', () => {
  it('last 4 rounds and the Charisma bonus, 2 more for each level', () => {
    expect(LEVELS.map((n) => stat(plain('bard', n), 'resource.performance'))).toEqual([7, 9, 11, 13, 15])
    expect(stat(plain('bard', 1, {}, { feats: ['feature.extra-performance'] }), 'resource.performance')).toBe(13)
  })
  it('Inspire Courage: a standard action to begin, then a round of it each turn, for everybody on the side', () => {
    const { t, a, b, friend, use, round, uses } = duel(plain('bard', 1))
    const more = (who: string) => t.stat(who, 'attack')
    const before = [a, friend, b].map(more)
    const hurt = t.stat(friend, 'damage.weapon')
    use('inspire-courage')
    expect([a, friend, b].map((who, i) => more(who) - before[i]!)).toEqual([1, 1, 0])
    expect([t.stat(friend, 'damage.weapon') - hurt, t.stat(friend, 'save.will', { tags: ['charm'] }) - t.stat(friend, 'save.will')]).toEqual([1, 1])
    expect([t.state.encounter!.turns[a]!.standard, uses('performance')]).toEqual([0, 6])
    round()
    expect([uses('performance'), t.has(a, 'feature.song-of-courage')]).toEqual([5, true])
    // Stopping is free, and costs nothing.
    use('inspire-courage')
    expect([t.has(a, 'feature.song-of-courage'), uses('performance'), t.state.encounter!.turns[a]!.standard]).toEqual([false, 5, 1])
  })
  it('is worth 2 from level 5 on', () => {
    const { t, friend, use } = duel(plain('bard', 5))
    const before = t.stat(friend, 'attack')
    use('inspire-courage')
    expect(t.stat(friend, 'attack') - before).toBe(2)
  })
  it('ends when nothing is left, when the bard cannot go on, and with the fight', () => {
    const over = duel(plain('bard', 1))
    over.t.edit((w) => { w.creature(over.a).resources['performance'] = 5 })
    expect(over.uses('performance')).toBe(2)
    over.use('inspire-courage')
    over.round()
    expect([over.uses('performance'), over.t.has(over.a, 'feature.song-of-courage')]).toEqual([0, true])
    over.round()
    expect(over.t.has(over.a, 'feature.song-of-courage')).toBe(false)
    const hurt = duel(plain('bard', 1))
    hurt.use('inspire-courage')
    hurt.t.edit((w) => w.damage({ target: hurt.a, source: hurt.b, parts: [{ amount: 9, type: 'slashing', label: 'x' }] }))
    expect(hurt.t.stat(hurt.friend, 'attack')).toBe(1)
    const dazed = duel(plain('bard', 1))
    dazed.use('inspire-courage')
    dazed.t.edit((w) => w.applyFeature(dazed.a, 'feature.stunned', { source: dazed.b, duration: { rounds: 1 } }))
    expect(dazed.t.stat(dazed.friend, 'attack')).toBe(1)
  })
  it('waits for a fight', () => {
    expect(onlyInFight(content.action('action.inspire-courage'))).toBe('only in a fight')
    expect(onlyInFight(content.action('action.inspire-competence'))).toBeNull()
  })
  it('Inspire Competence: +2 on skills for a friend, not for sneaking and not for oneself', () => {
    const { t, a, friend, use } = duel(plain('bard', 3))
    const now = () => ['climb', 'stealth'].map((s) => t.stat(friend, `skill.${s}`))
    const before = now()
    use('inspire-competence', friend)
    expect(now().map((n, i) => n - before[i]!)).toEqual([2, 0])
    t.turnOf(a)
    expect(t.refused({ type: 'use', actor: a, action: 'action.inspire-competence', targets: [a] })).toMatch(/not for oneself$/)
  })
})
describe('songs against magic, and one that holds', () => {
  /** A bard with 1 rank, trained, Charisma 16: Perform +7. The enemy casts at the friend with a spell from nowhere, or rolls a save of its own. */
  const singer = (level: number) => plain('bard', level, {}, { skills: { perform: 1 } })
  const near = (level = 1) => duel(singer(level), 'creature.orc', [12, 2])
  const saves = (d: ReturnType<typeof duel>, who: string, tags: string[], dc: number, natural: number) => { d.t.dice(natural); return d.t.edit((w) => w.save(who, 'will', dc, { source: d.b, against: 'x', tags })) }

  it('Countersong: the Perform check counts in place of a failed save against sounds and words', () => {
    const d = near()
    d.t.dice(13)
    d.use('countersong')
    // 13 + 7 = 20, and the friend throws a 2.
    expect(saves(d, d.friend, ['sonic'], 20, 2)).toBe(true)
    expect(saves(d, d.friend, ['language'], 20, 2)).toBe(true)
    expect(saves(d, d.friend, ['sonic'], 21, 2)).toBe(false)
    expect(saves(d, d.friend, ['fear'], 20, 2)).toBe(false)
    expect(saves(d, d.a, ['sonic'], 20, 2)).toBe(true)
    // 45 feet away.
    expect(saves(d, d.b, ['sonic'], 20, 2)).toBe(false)
    expect([d.uses('performance'), d.t.state.encounter!.turns[d.a]!.standard]).toEqual([6, 0])
  })
  it('Countersong: does nothing where the Perform check is lower, and is thrown anew each round', () => {
    const d = near()
    d.t.dice(1)
    d.use('countersong')
    expect(saves(d, d.friend, ['sonic'], 12, 2)).toBe(false)
    const total = () => Number(Object.values(d.t.state.instances).find((i) => i.feature === 'feature.song-against-sounds')!.state['perform'])
    expect(total()).toBe(8)
    d.round()
    expect(d.uses('performance')).toBe(5)
    expect(total()).toBeGreaterThan(7)
  })
  it('Countersong frees whoever is held by a word already, but does not undo what is over in an instant', () => {
    const d = near()
    const give = (feature: string, spell: string, dc: number) => d.t.edit((w) => w.applyFeature(d.friend, feature, { source: d.b, duration: { rounds: 3 }, state: { spell, dc, casterLevel: 1 } }))
    give('feature.halted', 'action.command', 15)
    give('feature.stunned', 'action.sound-burst', 15)
    give('feature.dazed', 'action.daze', 15)
    d.t.dice(8)
    d.use('countersong')
    expect(['halted', 'stunned', 'dazed'].map((f) => d.t.has(d.friend, `feature.${f}`))).toEqual([false, true, true])
  })
  it('Countersong does not free anybody with too low a check', () => {
    const d = near()
    d.t.edit((w) => w.applyFeature(d.friend, 'feature.halted', { source: d.b, duration: { rounds: 3 }, state: { spell: 'action.command', dc: 16, casterLevel: 1 } }))
    d.t.dice(8)
    d.use('countersong')
    expect(d.t.has(d.friend, 'feature.halted')).toBe(true)
  })
  it('Distraction: the same against patterns and figments, and the bard keeps up only one of them', () => {
    const d = near()
    d.t.dice(13)
    d.use('distraction')
    expect([saves(d, d.friend, ['pattern'], 20, 2), saves(d, d.friend, ['figment'], 20, 2), saves(d, d.friend, ['sonic'], 20, 2)]).toEqual([true, true, false])
    d.t.edit((w) => w.applyFeature(d.friend, 'feature.blinded', { source: d.b }))
    expect(saves(d, d.friend, ['pattern'], 20, 2)).toBe(false)
    d.t.turnOf(d.a)
    d.round()
    d.use('inspire-courage')
    expect([d.t.has(d.a, 'feature.dance-against-sights'), d.t.has(d.a, 'feature.song-of-courage')]).toEqual([false, true])
  })
  it('a color spray is a pattern, a sound burst a sound and a command needs words', () => {
    const tags = (spell: string) => tagsOf(content.action(`action.${spell}`))
    expect([tags('color-spray').includes('pattern'), tags('sound-burst').includes('sonic'), tags('command').includes('language')]).toEqual([true, true, true])
  })

  const listening = (level = 1, natural = 2) => { const d = near(level); d.t.dice(natural); d.use('fascinate', d.b); return d }
  it('Fascinate: a Will save against 10, half the level and Charisma, or the listener does nothing', () => {
    const d = listening()
    const save = d.t.happened('save')[0]!
    expect([save.dc, d.t.has(d.b, 'feature.fascinated'), d.t.look((w) => w.rule(d.b, 'can-act'))]).toEqual([13, true, false])
    expect([d.uses('performance'), d.t.has(d.a, 'feature.song-of-wonder')]).toEqual([6, true])
    d.round()
    expect([d.t.has(d.b, 'feature.fascinated'), d.uses('performance')]).toEqual([true, 5])
    expect(LEVELS.map((n) => { const it = near(n); return it.t.look((w) => optionsFor(w, it.a)).actions.find((o) => o.id === 'action.fascinate')!.count })).toEqual([1, 1, 1, 2, 2])
  })
  it('Fascinate: -4 on noticing things, not on the rest', () => {
    const d = near()
    const now = () => ['perception', 'sense-motive', 'climb'].map((s) => d.t.stat(d.b, `skill.${s}`))
    const before = now()
    d.t.dice(2)
    d.use('fascinate', d.b)
    expect(now().map((n, i) => n - before[i]!)).toEqual([-4, -4, 0])
  })
  it('Fascinate: whoever resists has had enough for a day, and the song is over', () => {
    const d = listening(1, 20)
    expect([d.t.has(d.b, 'feature.fascinated'), d.t.has(d.a, 'feature.song-of-wonder')]).toEqual([false, false])
    d.t.turnOf(d.a)
    d.round()
    expect(d.t.refused({ type: 'use', actor: d.a, action: 'action.fascinate', targets: [d.b] })).toMatch(/enough of it/)
  })
  it('Fascinate needs calm: no other enemy of the listener within 30 feet, and it has to see the bard', () => {
    const d = duel(singer(1), 'creature.orc', [6, 2])
    const refused = () => d.t.refused({ type: 'use', actor: d.a, action: 'action.fascinate', targets: [d.b] })
    expect(refused()).toMatch(/too close/)
    const far = near()
    far.t.edit((w) => w.applyFeature(far.b, 'feature.blinded', { source: far.a }))
    expect(far.t.refused({ type: 'use', actor: far.a, action: 'action.fascinate', targets: [far.b] })).toMatch(/cannot see you/)
  })
  it('Fascinate ends with the song, which costs nothing to stop and needs nobody to aim at', () => {
    const d = listening()
    expect(d.t.look((w) => optionsFor(w, d.a)).actions.find((o) => o.id === 'action.fascinate')).toMatchObject({ kind: 'self', problem: null, toggled: true })
    d.use('fascinate')
    expect([d.t.has(d.b, 'feature.fascinated'), d.t.has(d.a, 'feature.song-of-wonder'), d.uses('performance')]).toEqual([false, false, 6])
    const hurt = listening()
    hurt.t.edit((w) => w.damage({ target: hurt.a, source: hurt.b, parts: [{ amount: 9, type: 'slashing', label: 'x' }] }))
    expect(hurt.t.has(hurt.b, 'feature.fascinated')).toBe(false)
  })
  it('Fascinate: a wound ends it at once, an enemy close by gives a new save, a friend shakes them awake', () => {
    const hurt = listening()
    hurt.t.edit((w) => w.damage({ target: hurt.b, source: hurt.friend, parts: [{ amount: 1, type: 'piercing', label: 'x' }] }))
    expect([hurt.t.has(hurt.b, 'feature.fascinated'), hurt.t.has(hurt.a, 'feature.song-of-wonder')]).toEqual([false, false])
    const closer = (natural: number, x: number) => {
      const d = listening()
      d.t.edit((w) => { w.state.encounter!.positions[d.friend] = { x, y: 4, layer: 0 } })
      d.t.turnOf(d.friend).dice(natural)
      d.t.do({ type: 'end-turn', actor: d.friend })
      return d.t.has(d.b, 'feature.fascinated')
    }
    expect([closer(20, 8), closer(2, 8), closer(20, 2)]).toEqual([false, true, true])
  })
  it('Fascinate: a hostile spell ends it', () => {
    const d = duel(singer(1), 'creature.orc', [12, 2])
    d.t.dice(2)
    d.use('fascinate', d.b)
    d.t.edit((w) => w.emit('spell.cast', { caster: d.friend, book: 'x', spell: 'action.daze', level: 0, targets: [d.b], tags: [] }))
    expect(d.t.has(d.b, 'feature.fascinated')).toBe(false)
  })
})
describe('what a bard knows', () => {
  it('Bardic Knowledge: half the level, and never untrained', () => {
    expect(LEVELS.map((n) => stat(plain('bard', n), 'skill.knowledge-planes'))).toEqual([1, 1, 1, 2, 2])
    const problem = (cls: string) => { const { t, id } = at(plain(cls, 1)); return t.look((w) => w.skillProblem(id, 'skill.knowledge-planes', 25)) }
    expect([problem('bard'), problem('sorcerer')]).toEqual([null, 'needs training in Knowledge (Planes)'])
  })
  it('Versatile Performance: Perform stands in, if it is better', () => {
    const strings = (skills: Record<string, number>) => plain('bard', 2, { 'versatile-performance': ['feature.versatile-strings'] }, { skills })
    // 2 ranks, 3 for a class skill, Charisma 3.
    expect(['bluff', 'diplomacy', 'intimidate'].map((s) => stat(strings({ perform: 2 }), `skill.${s}`))).toEqual([8, 8, 3])
    expect(stat(strings({ perform: 1, bluff: 2 }), 'skill.bluff')).toBe(8)
  })
  it('casts in light armor and with a shield, but not in medium armor', () => {
    const failure = (cls: string, ...items: string[]) => { const { t, id } = at(plain(cls, 1, {}, { equipment: items.map((item) => ({ item: `item.${item}` })) })); return t.look((w) => spellFailure(w, id, spellbooks(w, id)[0]!, content.action('action.sleep'))) }
    expect([failure('bard', 'chain-shirt', 'light-shield'), failure('bard', 'scale-mail'), failure('sorcerer', 'chain-shirt')]).toEqual([0, 25, 20])
  })
})

describe('the hunt', () => {
  const ranger = (level: number, choices: Record<string, string[]>, more: Partial<HeroSpec> = {}) => plain('ranger', level, choices, more)
  const foe = (level: number, choices: Record<string, string[]>, enemy: string) => {
    const { t, a, b } = duel(ranger(level, choices, { equipment: [{ item: 'item.longsword' }] }), enemy)
    const weapon = Object.values(t.state.items).find((i) => i.base === 'item.longsword')!.id
    const against = t.look((w) => previewAttack(w, { attacker: a, target: b, slot: { weapon, label: 'x', penalty: 0, offHand: false } }))
    return [against.bonus - level, t.stat(a, 'damage.weapon', { target: b }), t.stat(a, 'skill.perception', { target: b }) - t.stat(a, 'skill.perception')]
  }
  it('Favored Enemy: +2 on attack, damage and what has to do with them', () => {
    const undead = { 'favored-enemy': ['feature.favored-enemy:undead'] }
    // Halflings are small, +1 on attacks, and have Strength 8, -1.
    expect([foe(1, undead, 'creature.skeleton'), foe(1, undead, 'creature.orc')]).toEqual([[2, 2, 2], [0, 0, 0]])
  })
  it('an evil outsider has to be both', () => {
    const evil = { 'favored-enemy': ['feature.favored-enemy:evil-outsiders'] }
    expect([foe(1, evil, 'creature.imp')[1], foe(1, evil, 'creature.lantern-archon')[1], foe(1, evil, 'creature.orc')[1]]).toEqual([2, 0, 0])
  })
  it('every kind of the rulebook can be chosen, and each of our creatures is some of them', () => {
    // Table "Ranger Favored Enemies": 11 kinds, humanoids of 12 sorts, outsiders of 9.
    expect(Object.keys(content.feature('feature.favored-enemy').asks!)).toHaveLength(11 + 12 + 9)
    const kinds = (enemy: string) => Object.keys(content.feature('feature.favored-enemy').asks!).filter((kind) => foe(1, { 'favored-enemy': [`feature.favored-enemy:${kind}`] }, enemy)[1] === 2)
    expect(['orc', 'goblin', 'ogre', 'imp', 'hound-archon', 'small-water-elemental', 'hell-hound'].map((it) => kinds(`creature.${it}`))).toEqual([
      ['orcs'], ['goblinoids'], ['giants'], ['evil-outsiders', 'lawful-outsiders'], ['good-outsiders', 'lawful-outsiders'], ['water-outsiders'], ['evil-outsiders', 'fire-outsiders', 'lawful-outsiders'],
    ])
  })
  it('a people without a line of its own is one of the others', () => {
    const { t, id } = at(ranger(1, { 'favored-enemy': ['feature.favored-enemy:other-humanoids'] }))
    const against = (...subtypes: string[]) => { const target = t.hero({ ...plain('fighter', 1), name: 'Y' }); t.edit((w) => { w.creature(target).subtypes = subtypes }); return t.stat(id, 'damage.weapon', { target }) }
    expect([against('moth-people'), against('human'), against('moth-people', 'human')]).toEqual([2, 0, 0])
  })
  it('whoever is two favored enemies at once counts once', () => {
    const both = { 'favored-enemy': ['feature.favored-enemy:evil-outsiders', 'feature.favored-enemy:lawful-outsiders'] }
    expect(foe(5, both, 'creature.imp')[1]).toBe(2)
  })
  it('a favored enemy is recognised without training, and nothing else about it is known', () => {
    // An imp: Knowledge (Planes), and the DC is above the 10 that anybody may try.
    const knows = (kind: string, enemy: string) => { const { t, a, b } = duel(ranger(1, { 'favored-enemy': [`feature.favored-enemy:${kind}`] }), enemy); return t.look((w) => loreOf(w, a, b)) }
    expect([knows('evil-outsiders', 'creature.imp'), knows('undead', 'creature.imp')]).toEqual([{ skill: 'skill.knowledge-planes', bonus: 2 }, null])
    const { t, a, b } = duel(ranger(1, { 'favored-enemy': ['feature.favored-enemy:evil-outsiders'] }), 'creature.imp')
    expect(t.look((w) => w.skillProblem(a, 'skill.knowledge-planes', 15, { target: b }))).toMatch(/needs training/)
    // The bestiary says the same of an imp that is not here.
    expect(t.look((w) => whoKnows(w, [a], studyOf(content, 'creature.imp'), 1))).toMatchObject({ who: a, skill: 'skill.knowledge-planes' })
    expect(t.look((w) => whoKnows(w, [a], studyOf(content, 'creature.hound-archon'), 1))).toBeNull()
  })
  it('at level 5 one of two is hated twice, and only one that is hated already', () => {
    const two = { 'favored-enemy': ['feature.favored-enemy:undead', 'feature.favored-enemy:orcs'], 'favored-enemy-better': ['feature.favored-enemy-better:orcs'] }
    expect([foe(5, two, 'creature.skeleton')[1], foe(5, two, 'creature.orc')[1]]).toEqual([2, 4])
    const { t, id } = at(ranger(5, { 'favored-enemy': two['favored-enemy'] }))
    expect(t.look((w) => featureOptions(w, id, { progression: 'class.ranger', choice: 'favored-enemy-better' }))[0]!.only).toEqual(['undead', 'orcs'])
    expect(faultsOf(ranger(5, { ...two, 'favored-enemy-better': ['feature.favored-enemy-better:vermin'] })).join(' ')).toMatch(/needs Favored Enemy \(Vermin\)/)
  })
  it('Track: half the level on following tracks', () => {
    expect(LEVELS.map((n) => stat(ranger(n, {}), 'skill.survival', ['tracking']) - stat(ranger(n, {}), 'skill.survival'))).toEqual([1, 1, 1, 2, 2])
  })
  it('a combat style asks for nothing', () => {
    const { t, id } = at(ranger(2, { 'favored-enemy': ['feature.favored-enemy:undead'], 'combat-style': ['feature.style-archery-precise-shot'] }))
    expect(t.has(id, 'feature.precise-shot')).toBe(true)
    expect(t.look((w) => buildFaults(w, id)).filter((f) => !f.missing)).toEqual([])
  })
  const style = (more: Partial<HeroSpec>, choices: Record<string, string[]> = {}) => {
    const { t, id } = at(ranger(2, choices, more))
    return t.look((w) => featureOptions(w, id, { progression: 'class.ranger', choice: 'combat-style' })).filter((o) => o.taken).map((o) => o.id.slice('feature.style-'.length))
  }
  it('a combat style offers no feat that the hero has already', () => {
    expect(style({})).toEqual([])
    expect(style({ feats: ['feature.point-blank-shot', 'feature.precise-shot'] })).toEqual(['archery-point-blank-shot', 'archery-precise-shot'])
    const { t, id } = at(ranger(2, {}, { feats: ['feature.point-blank-shot'] }))
    const problem = (pick: string) => t.look((w) => levelProblem(w, id, { choices: { 'class.ranger': { 'combat-style': [`feature.style-${pick}`] } } }))
    expect([problem('archery-point-blank-shot'), problem('archery-precise-shot')]).toEqual(['Archery: Point-Blank Shot is there already', null])
  })
  it('and nobody learns as a feat what a style or the class has brought', () => {
    const feats = (level: number, choices: Record<string, string[]>) => { const { t, id } = at(ranger(level, choices)); return t.look((w) => featureOptions(w, id, 'feat')).filter((o) => o.taken).map((o) => o.id) }
    expect(feats(2, { 'combat-style': ['feature.style-archery-rapid-shot'] })).toEqual(['feature.rapid-shot'])
    expect(feats(3, {})).toEqual(['feature.endurance'])
  })
  it('not even both at once', () => {
    const { t, id } = at(ranger(2, {}))
    expect(t.look((w) => levelProblem(w, id, { feats: ['feature.power-attack'], choices: { 'class.ranger': { 'combat-style': ['feature.style-great-weapon-power-attack'] } } }))).toMatch(/there already/)
  })
  it('an older save with the same feat twice gets its choice back', () => {
    const twice = { 'favored-enemy': ['feature.favored-enemy:undead'], 'combat-style': ['feature.style-archery-point-blank-shot'] }
    const { t, id } = at(ranger(2, twice, { feats: ['feature.point-blank-shot'] }))
    const loaded = loadGame(saveGame({ ...t.state, contentFingerprint: 'older' }), content)
    if (!loaded.ok) throw new Error(loaded.problems.join())
    const hero = loaded.state.creatures[id]!
    expect([hero.feats, hero.progressions[0]!.choices['combat-style']]).toEqual([['feature.point-blank-shot'], []])
    expect(loaded.notes.join(' ')).toMatch(/may choose anew: Archery: Point-Blank Shot/)
    expect(look(loaded.state, content, (w) => [w.has(id, 'feature.point-blank-shot'), openPicks(w, id).choices.map((c) => c.choice)])).toEqual([true, ['combat-style']])
  })
  it('spells begin at level 4 for those who are wise, with a caster level 3 behind', () => {
    const book = (level: number, wis: number) => { const { t, id } = at(ranger(level, {}, { scores: { ...TENS, wis } })); return t.look((w) => { const b = spellbooks(w, id)[0]; return b && [b.slots[1], b.casterLevel] }) }
    expect([book(3, 14), book(4, 10), book(4, 14), book(5, 14)]).toEqual([undefined, [0, 1], [1, 1], [2, 2]])
    const { t, id } = at(ranger(4, {}))
    expect(t.look((w) => castable(w, id)).filter((o) => o.level === 0)).toEqual([])
  })
})

describe('the new spells', () => {
  const caster = (spell: string, level = 1, cls = 'sorcerer', at = 5): HeroSpec => plain(cls, at, {}, { spells: { [`class.${cls}`]: { known: [`action.${spell}`] } }, scores: { ...TENS, cha: 14 + level } })
  const cast = (spell: string, level: number, target: 'enemy' | 'friend', ...answers: string[]) => {
    const d = duel(caster(spell, level), 'creature.orc')
    d.t.edit((w) => { w.state.encounter!.positions[d.friend] = { x: 2, y: 3, layer: 0 } })
    return { ...d, go: (...dice: number[]) => d.t.dice(...dice).do({ type: 'cast', actor: d.a, book: 'class.sorcerer', spell: `action.${spell}`, level, targets: [target === 'enemy' ? d.b : d.friend] }, ...answers) }
  }
  it('Protection from Evil: 2 on armor class and saves, against the evil only', () => {
    const { t, b, friend, go } = cast('protection-from-evil', 1, 'friend')
    const before = [t.stat(friend, 'ac', { target: b }), t.stat(friend, 'save.will', { target: b }), t.stat(friend, 'ac')]
    go()
    expect([t.stat(friend, 'ac', { target: b }) - before[0]!, t.stat(friend, 'save.will', { target: b }) - before[1]!, t.stat(friend, 'ac') - before[2]!]).toEqual([2, 2, 0])
  })
  it('Resist Energy: 10 against what the caster chooses', () => {
    const { t, friend, go } = cast('resist-energy', 2, 'friend', 'no', 'feature.resist-cold')
    go()
    expect([t.stat(friend, 'resist.cold'), t.stat(friend, 'resist.fire')]).toEqual([10, 0])
  })
  it('Hideous Laughter: down and out until a save, which takes the turn', () => {
    const { t, a, b, go } = cast('hideous-laughter', 2, 'enemy')
    go(1)
    expect([t.look((w) => w.rule(b, 'can-act')), t.look((w) => w.rule(b, 'prone'))]).toEqual([false, true])
    t.dice(20).do({ type: 'end-turn', actor: a })
    expect(t.has(b, 'feature.rolling-with-laughter')).toBe(false)
  })
  it('Entangle: a save against Reflex, and a way out', () => {
    const { t, a, b, friend } = duel(plain('ranger', 4, {}, { scores: { ...TENS, wis: 14 }, spells: { 'class.ranger': { prepared: [{ spell: 'action.entangle', level: 1 }] } } }), 'creature.orc', [12, 12])
    t.edit((w) => { w.state.encounter!.positions[friend] = { x: 0, y: 0, layer: 0 } })
    t.dice(1, 1, 1).do({ type: 'cast', actor: a, book: 'class.ranger', spell: 'action.entangle', level: 1, at: { x: 13, y: 13, layer: 0 } })
    expect(t.has(b, 'feature.overgrown')).toBe(true)
    t.turnOf(b).dice(20)
    t.do({ type: 'use', actor: b, action: 'action.tear-loose' })
    expect(t.has(b, 'feature.overgrown')).toBe(false)
  })
  it('Sound Burst hurts and stuns', () => {
    const { t, a, b } = duel({ ...caster('sound-burst', 2, 'bard') }, 'creature.orc', [8, 8])
    t.dice(6, 1).do({ type: 'cast', actor: a, book: 'class.bard', spell: 'action.sound-burst', level: 2, at: { x: 8, y: 8, layer: 0 } })
    expect([t.happened('damage')[0]!.amount, t.has(b, 'feature.stunned')]).toEqual([6, true])
  })
  it('a scroll is what a wizard or a cleric would write, although bards know it earlier', () => {
    // Fear: wizard 4, bard 3. Resist Energy: 2, ranger 1. Longstrider: only rangers have it.
    expect(['fear', 'resist-energy', 'longstrider'].map((s) => content.item(`item.scroll-of-${s}`).useLevel)).toEqual([7, 3, 1])
  })
})
describe('a new one of each', () => {
  it('has the bloodline, the songs or the enemy that was wished for', () => {
    const kind = (id: string) => heroKinds(content).find((k) => k.id === `hero-kind.${id}`)!
    const made = (id: string, choices: Record<string, string[]>) => makeHero(content, kind(id), { name: 'Mira', ancestry: 'ancestry.human', picks: { choices: { [`class.${id}`]: choices } } })
    expect(made('sorcerer', { bloodline: ['feature.fey-bloodline'] })).toMatchObject({ faults: [], spec: { classes: [{ choices: { bloodline: ['feature.fey-bloodline'] } }] } })
    expect(made('ranger', { 'favored-enemy': ['feature.favored-enemy:goblinoids'] })).toMatchObject({ faults: [], spec: { classes: [{ choices: { 'favored-enemy': ['feature.favored-enemy:goblinoids'] } }] } })
    expect(made('bard', {}).spec.spells!['class.bard']!.known).toHaveLength(2)
  })
})
