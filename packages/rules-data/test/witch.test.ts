// The witch at levels 1 to 5, her hexes and patrons, and two archetypes. The numbers of the witch and the Winter Witch are those of the rulebooks, those of the Defiant Witch are our own.
import { describe, expect, it } from 'vitest'
import { buildFaults, castable, featureOptions, levelProblem, levelUp, listOf, makeHero, openPicks, petOf, preparable, rest, spellbooks, spellDc, writingLimit, type GameEvent, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { loadRules } from '../src/node.ts'

const content = loadRules()
const CLS = 'class.witch'
const TENS = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
const OWN = { familiar: ['feature.familiar-raven'], patron: ['feature.patron-wisdom'] }
type More = Partial<HeroSpec> & { choices?: Record<string, string[]>; archetype?: string }
/** A halfling with Intelligence 16 and these hexes. */
const witch = (level: number, hexes: string[] = [], { choices = {}, archetype, ...more }: More = {}): HeroSpec => ({
  name: 'X', ancestry: 'ancestry.halfling', scores: { ...TENS, int: 16, cha: archetype === 'defiant-witch' ? 14 : 8 },
  classes: [{ id: CLS, level, choices: { ...(archetype === 'defiant-witch' ? { brand: ['feature.brand-ember'] } : OWN), hex: hexes.map((h) => `feature.hex-${h}`), ...choices }, ...(archetype ? { archetypes: [`archetype.${archetype}`] } : {}) }], ...more,
})
const at = (spec: HeroSpec) => { const t = new Table(content); return { t, id: t.hero(spec) } }
const faults = (spec: HeroSpec) => { const { t, id } = at(spec); return t.look((w) => buildFaults(w, id)).filter((f) => !f.missing).map((f) => f.text) }
/** What can be picked for a choice. */
const offered = (t: Table, id: string, choice: string) => t.look((w) => featureOptions(w, id, { progression: CLS, choice })).filter((o) => o.because.length === 0).map((o) => o.id.replace(/^feature\.(hex-)?/, '')).sort()
const extras = (spec: HeroSpec) => { const { t, id } = at(spec); return t.look((w) => spellbooks(w, id))[0]!.extra.map((e) => `${e.spell.slice(7)} ${e.level}`) }
function duel(spec: HeroSpec, enemy = 'creature.orc') {
  const t = new Table(content)
  const [a, b, friend] = [t.hero(spec), t.monster(enemy), t.hero({ name: 'F', ancestry: 'ancestry.halfling', scores: TENS, classes: [{ id: 'class.fighter', level: 1 }] })]
  t.edit((w) => { w.creature(b).damage = -200 })
  t.fight({ [a]: [2, 2], [b]: [6, 2], [friend]: [2, 3] }).turnOf(a)
  const log: GameEvent[] = []
  const act = (what: Parameters<Table['do']>[0], ...answers: string[]) => { const events = t.do(what, ...answers); log.push(...events); return events }
  return { t, a, b, friend, log, act,
    hex: (action: string, target?: string, ...answers: string[]) => act({ type: 'use', actor: a, action: `action.${action}`, ...(target ? { targets: [target] } : {}) }, ...answers),
    no: (action: string, target?: string) => t.refused({ type: 'use', actor: a, action: `action.${action}`, ...(target ? { targets: [target] } : {}) }),
    cast: (spell: string, level: number, ...targets: string[]) => act({ type: 'cast', actor: a, book: CLS, spell: `action.${spell}`, level, targets }),
    /** Until the witch has her turn again. */
    round: () => { do act({ type: 'end-turn', actor: t.state.encounter!.order[t.state.encounter!.current]!.creature }); while (t.state.encounter!.order[t.state.encounter!.current]!.creature !== a) } }
}
const ready = (spell: string, level: number, n = 1): Partial<HeroSpec> => ({ spells: { [CLS]: { known: [`action.${spell}`], prepared: Array.from({ length: n }, () => ({ spell: `action.${spell}`, level })) } } })
const damages = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'damage' ? [[e.amount, ...new Set(e.parts.map((p) => p.type))]] : []))
const saves = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'save' ? [e] : []))

describe('the class', () => {
  it.each([[1, 0, 2], [2, 1, 3], [3, 1, 3], [4, 2, 4], [5, 2, 4]])('level %i: attack +%i, Will +%i', (level, bab, will) => {
    const { t, id } = at(witch(level))
    expect([t.stat(id, 'bab'), t.look((w) => w.value('base.will', undefined, {}, id))]).toEqual([bab, will])
  })
  it('spells a day with Intelligence 16, and a familiar that knows 3 and the bonus, and 2 more each level', () => {
    const book = (level: number) => { const { t, id } = at(witch(level)); return t.look((w) => { const b = spellbooks(w, id)[0]!; return [b.slots, writingLimit(w, id, b), b.casting.written!.in] }) }
    expect([1, 2, 3, 4, 5].map(book)).toEqual([[[3, 2], 6, 'familiar'], [[4, 3], 8, 'familiar'], [[4, 3, 2], 10, 'familiar'], [[4, 4, 3], 12, 'familiar'], [[4, 4, 3, 2], 14, 'familiar']])
  })
  it('says familiar where a wizard has a book', () => {
    const known = ['sleep', 'command', 'cause-fear', 'mage-armor', 'ill-omen', 'charm-person', 'obscuring-mist'].map((s) => `action.${s}`)
    expect(faults(witch(1, ['evil-eye'], { spells: { [CLS]: { known } } }))).toEqual(['Witch: 7 spells in the familiar, but only 6 allowed.'])
  })
  it('a hex at levels 1, 2 and 4, and the familiar grows with her', () => {
    expect(faults(witch(4, ['evil-eye', 'cackle', 'slumber']))).toEqual([])
    expect(faults(witch(3, ['evil-eye', 'cackle', 'slumber']))).toEqual(['Witch: 3 of 2 picks made for "hex".'])
    const { t, id } = at(witch(5))
    expect(t.stat(petOf(t.state, id, 'familiar')!.id, 'score.int')).toBe(8)
  })
  it('only what is hers is offered: no winter, no brand', () => {
    const { t, id } = at({ ...witch(1), classes: [{ id: CLS, level: 1, choices: {} }] })
    const open = t.look((w) => openPicks(w, id)).choices.map((c) => c.choice).sort()
    expect(open).toEqual(['familiar', 'hex', 'patron'])
    expect(offered(t, id, 'hex')).toEqual(['beast-of-ill-omen', 'cackle', 'evil-eye', 'flight', 'fortune', 'healing', 'misfortune', 'slumber', 'ward'])
  })
  it('Extra Hex is a feat for witches, and brings one more', () => {
    const more = { feats: ['feature.extra-hex'], choices: { 'extra-hex': ['feature.hex-ward'] } }
    expect(faults(witch(1, ['evil-eye'], more))).toEqual([])
    expect(at(witch(1, ['evil-eye'], more)).t.look((w) => w.has(Object.keys(w.state.creatures)[0]!, 'feature.hex-ward'))).toBe(true)
    expect(faults({ name: 'W', ancestry: 'ancestry.halfling', scores: TENS, classes: [{ id: 'class.fighter', level: 1 }], feats: ['feature.extra-hex'] })).not.toEqual([])
  })
})

describe('patrons', () => {
  it.each([['ancestors', 'bless', 'aid'], ['elements', 'shocking-grasp', 'flaming-sphere'], ['healing', 'remove-fear', 'lesser-restoration'], ['strength', 'divine-favor', 'bulls-strength'], ['vengeance', 'burning-hands', 'burning-gaze'], ['winter', 'unshakable-chill', 'resist-cold'], ['wisdom', 'shield-of-faith', 'owls-wisdom']])('%s: %s at level 2, %s at level 4', (patron, first, second) => {
    const get = (level: number) => extras(witch(level, [], { choices: { patron: [`feature.patron-${patron}`] } }))
    const low = patron === 'winter' ? [] : [`${first} 1`]
    expect([get(1), get(2)]).toEqual([[], low])
    expect(get(4)).toEqual([`${first} ${patron === 'winter' ? 2 : 1}`, `${second} 2`])
  })
  it('the spell can be prepared and takes none of the places in the familiar', () => {
    const known = ['sleep', 'command', 'cause-fear', 'mage-armor', 'ill-omen', 'charm-person', 'obscuring-mist', 'enlarge-person'].map((s) => `action.${s}`)
    const spec = witch(2, ['evil-eye', 'ward'], { spells: { [CLS]: { known, prepared: [{ spell: 'action.shield-of-faith', level: 1 }] } } })
    expect(faults(spec)).toEqual([])
    const { t, id } = at(spec)
    expect(t.look((w) => preparable(w, id, spellbooks(w, id)[0]!)).map((s) => s.spell)).toContain('action.shield-of-faith')
  })
})

describe('hexes', () => {
  it.each([[1, 14], [2, 15], [5, 16]])('the save at level %i with Intelligence 18 is %i', (level, dc) => {
    // 10, half the level, and the bonus.
    const d = duel(witch(level, ['slumber'], { scores: { ...TENS, int: 18 } }))
    d.t.dice(1)
    expect(saves(d.hex('slumber', d.b))[0]!.dc).toBe(dc)
  })
  it('Evil Eye: -2 on what she chooses for 3 rounds and her bonus, or for one', () => {
    const { t, b, hex, round } = duel(witch(1, ['evil-eye']))
    const ac = t.stat(b, 'ac')
    t.dice(1)
    hex('evil-eye', b, 'feature.evil-eye-armor')
    expect(t.stat(b, 'ac')).toBe(ac - 2)
    for (let i = 0; i < 5; i++) round()
    expect(t.stat(b, 'ac')).toBe(ac - 2)
    round()
    expect(t.stat(b, 'ac')).toBe(ac)
    const will = t.stat(b, 'save.will')
    t.dice(20)
    hex('evil-eye', b, 'feature.evil-eye-saves')
    expect(t.stat(b, 'save.will')).toBe(will - 2)
    round()
    expect(t.stat(b, 'save.will')).toBe(will)
  })
  it('Evil Eye can be put on the same one twice, for two things, and does nothing to those without a mind', () => {
    const { t, b, hex, round } = duel(witch(1, ['evil-eye']))
    const before = ['ac', 'attack', 'skill.stealth', 'ability-check.str'].map((s) => t.stat(b, s))
    for (const what of ['armor', 'attacks', 'skills', 'checks']) { t.dice(1); hex('evil-eye', b, `feature.evil-eye-${what}`); round() }
    expect(['ac', 'attack', 'skill.stealth', 'ability-check.str'].map((s, i) => t.stat(b, s) - before[i]!)).toEqual([-2, -2, -2, -2])
    const dead = duel(witch(1, ['evil-eye']), 'creature.skeleton')
    const ac = dead.t.stat(dead.b, 'ac')
    dead.t.dice(1)
    try { dead.hex('evil-eye', dead.b, 'feature.evil-eye-armor') } catch { /* refused is fine, too */ }
    expect(dead.t.stat(dead.b, 'ac')).toBe(ac)
  })
  it('Misfortune: the worse of two for a round, and not again today, saved or not', () => {
    const { t, a, b, act, hex, no, round } = duel(witch(1, ['misfortune']))
    t.dice(1)
    hex('misfortune', b)
    expect(t.has(b, 'feature.misfortune')).toBe(true)
    t.turnOf(b).edit((w) => { w.state.encounter!.positions[b] = { x: 3, y: 2, layer: 0 } })
    t.dice(19, 2)
    expect(act({ type: 'attack', actor: b, target: a }).find((e) => e.type === 'attack')).toMatchObject({ natural: 2 })
    t.turnOf(a)
    round()
    expect(t.has(b, 'feature.misfortune')).toBe(false)
    expect(no('misfortune', b)).toBeTruthy()
    const other = duel(witch(1, ['misfortune']))
    other.t.dice(20)
    other.hex('misfortune', other.b)
    expect(other.t.has(other.b, 'feature.misfortune')).toBe(false)
    other.round()
    expect(other.no('misfortune', other.b)).toBeTruthy()
  })
  it('Fortune: the better of two, once a round', () => {
    const { t, b, friend, act, hex } = duel(witch(1, ['fortune']))
    hex('fortune', friend)
    t.turnOf(friend).edit((w) => { w.state.encounter!.positions[b] = { x: 3, y: 3, layer: 0 } })
    t.dice(2, 15, 1, 1)
    expect(act({ type: 'attack', actor: friend, target: b }).find((e) => e.type === 'attack')).toMatchObject({ natural: 15 })
    t.turnOf(friend).dice(2, 15)
    expect(act({ type: 'attack', actor: friend, target: b }).find((e) => e.type === 'attack')).toMatchObject({ natural: 2 })
  })
  it('Cackle keeps them going round after round, and is no use without one', () => {
    const { t, b, hex, no, round } = duel(witch(2, ['misfortune', 'cackle']))
    expect(no('cackle')).toContain('nobody near')
    t.dice(1)
    hex('misfortune', b)
    hex('cackle')
    round()
    expect(t.has(b, 'feature.misfortune')).toBe(true)
    hex('cackle')
    round()
    expect(t.has(b, 'feature.misfortune')).toBe(true)
    round()
    expect(t.has(b, 'feature.misfortune')).toBe(false)
  })
  it('Slumber: asleep for a round per level, once a day on the same one, and never undead', () => {
    const { t, b, hex, no, round } = duel(witch(2, ['slumber']))
    t.dice(1)
    hex('slumber', b)
    expect(t.has(b, 'feature.asleep')).toBe(true)
    round()
    expect(t.has(b, 'feature.asleep')).toBe(true)
    round()
    expect(t.has(b, 'feature.asleep')).toBe(false)
    expect(no('slumber', b)).toBeTruthy()
    const dead = duel(witch(2, ['slumber']), 'creature.skeleton')
    expect(dead.no('slumber', dead.b)).toBeTruthy()
  })
  it.each([[1, [4], 5], [4, [4], 8], [5, [4, 4], 13]])('Healing at level %i', (level, dice, healed) => {
    const { t, friend, hex, no, round } = duel(witch(level, ['healing']))
    t.edit((w) => { w.creature(friend).damage = 30 })
    const before = t.hp(friend)
    t.dice(...dice)
    hex('healing-hex', friend)
    expect(t.hp(friend) - before).toBe(healed)
    round()
    expect(no('healing-hex', friend)).toBeTruthy()
  })
  it('the familiar carries a hex of touch to somebody far away', () => {
    const { t, a, friend, hex, no } = duel(witch(3, ['healing', 'ward']))
    const pet = petOf(t.state, a, 'familiar')!.id
    t.edit((w) => { const at = w.state.encounter!.positions; at[friend] = { x: 12, y: 12, layer: 0 }; delete at[pet] })
    expect(no('ward-hex', friend)).toBeTruthy()
    t.edit((w) => { w.state.encounter!.positions[pet] = { x: 12, y: 11, layer: 0 } })
    hex('ward-hex', friend)
    expect(t.has(friend, 'feature.witchs-ward')).toBe(true)
  })
  it('Ward: +2 until a blow or a bad save, only one friend, and not herself', () => {
    const d = duel(witch(1, ['ward']))
    const { t, a, b, friend, act, hex, no, round } = d
    const [ac, fort] = [t.stat(friend, 'ac'), t.stat(friend, 'save.fort')]
    expect(no('ward-hex', a)).toBeTruthy()
    hex('ward-hex', friend)
    expect([t.stat(friend, 'ac'), t.stat(friend, 'save.fort')]).toEqual([ac + 2, fort + 2])
    // A save that is made changes nothing, one that is not ends it.
    t.dice(20).edit((w) => { w.save(friend, 'fort', 15, { source: b, against: 'poison' }) })
    expect(t.has(friend, 'feature.witchs-ward')).toBe(true)
    t.dice(1).edit((w) => { w.save(friend, 'fort', 15, { source: b, against: 'poison' }) })
    expect(t.has(friend, 'feature.witchs-ward')).toBe(false)
    round()
    hex('ward-hex', friend)
    t.turnOf(b).edit((w) => { w.state.encounter!.positions[b] = { x: 3, y: 3, layer: 0 } })
    t.dice(19, 1, 1)
    act({ type: 'attack', actor: b, target: friend })
    expect(t.has(friend, 'feature.witchs-ward')).toBe(false)
  })
  it('Flight: better at swimming, and in the air from level 5 on, a minute per level', () => {
    const swim = (spec: HeroSpec) => { const { t, id } = at(spec); return t.stat(id, 'skill.swim') }
    expect(swim(witch(1, ['flight'])) - swim(witch(1, ['ward']))).toBe(4)
    expect(duel(witch(4, ['flight'])).no('witch-flight')).toBeTruthy()
    const { t, a, hex } = duel(witch(5, ['flight']))
    expect(t.look((w) => w.usesLeft(a, 'witch-flight'))).toBe(5)
    hex('witch-flight')
    expect([t.has(a, 'feature.fly'), t.look((w) => w.usesLeft(a, 'witch-flight'))]).toEqual([true, 4])
  })
  it('Beast of Ill Omen: a Bane that costs no action, once a day', () => {
    const { t, a, b, hex, no } = duel(witch(1, ['beast-of-ill-omen']))
    const attack = t.stat(b, 'attack')
    t.dice(1)
    hex('beast-of-ill-omen', b)
    expect([t.stat(b, 'attack'), t.state.encounter!.turns[a]!.standard]).toEqual([attack - 1, 1])
    expect(no('beast-of-ill-omen', b)).toBeTruthy()
    t.edit((w) => rest(w, [a]))
    expect(t.look((w) => w.usesLeft(a, 'ill-omen'))).toBe(1)
  })
})

describe('new spells', () => {
  it.each([[1, 1], [5, 2]])('Ill Omen of level %i: the worse of two for the next %i rolls', (level, rolls) => {
    const { t, a, b, cast } = duel(witch(level, [], ready('ill-omen', 1)))
    cast('ill-omen', 1, b)
    for (let i = 0; i < rolls; i++) {
      expect(t.has(b, 'feature.ill-omen')).toBe(true)
      t.dice(18, 3)
      const roll = t.edit((w) => w.save(b, 'fort', 15, { source: a, against: 'poison' }))
      expect(roll).toBe(false)
    }
    expect(t.has(b, 'feature.ill-omen')).toBe(false)
  })
  it('Unshakable Chill: 1d6 cold and fatigued, or nothing', () => {
    const d = duel(witch(3, [], ready('unshakable-chill', 2, 2)))
    d.t.dice(1, 4)
    expect(damages(d.cast('unshakable-chill', 2, d.b))).toEqual([[4, 'cold']])
    expect(d.t.has(d.b, 'feature.fatigued')).toBe(true)
  })
  it('Burning Gaze: a look each round, 1d6 fire, and then it burns on', () => {
    const d = duel(witch(3, [], ready('burning-gaze', 2)))
    d.cast('burning-gaze', 2)
    d.t.turnOf(d.a)
    // Fortitude fails, 1d6, Reflex fails.
    d.t.dice(1, 3, 1)
    const events = d.hex('burning-look', d.b)
    expect(damages(events)).toEqual([[3, 'fire']])
    // 10, level 2, and Intelligence 16.
    expect(saves(events).map((e) => [e.save, e.dc])).toEqual([['fort', 15], ['ref', 15]])
    expect(d.t.has(d.b, 'feature.burning')).toBe(true)
    const safe = duel(witch(3, [], ready('burning-gaze', 2)))
    safe.cast('burning-gaze', 2)
    safe.t.turnOf(safe.a).dice(20)
    expect(damages(safe.hex('burning-look', safe.b))).toEqual([])
  })
  it.each([[2, 2], [5, 5]])('Shocking Grasp at level %i: %i dice', (level, n) => {
    const d = duel(witch(level, [], { ...ready('shocking-grasp', 1), choices: { patron: ['feature.patron-elements'] } }))
    d.t.edit((w) => { w.state.encounter!.positions[d.b] = { x: 3, y: 2, layer: 0 } })
    d.t.dice(15, ...Array.from({ length: n }, () => 3))
    expect(damages(d.cast('shocking-grasp', 1, d.b))).toEqual([[3 * n, 'electricity']])
  })
  it('Flaming Sphere: 3d6 once a round, with a move action', () => {
    const d = duel(witch(4, [], { ...ready('flaming-sphere', 2), choices: { patron: ['feature.patron-elements'] } }))
    d.cast('flaming-sphere', 2)
    d.t.dice(1, 2, 2, 2)
    expect(damages(d.hex('roll-the-sphere', d.b))).toEqual([[6, 'fire']])
    d.t.turnOf(d.a)
    expect(d.no('roll-the-sphere', d.b)).toBeTruthy()
    d.round()
    d.t.dice(20)
    expect(damages(d.hex('roll-the-sphere', d.b))).toEqual([])
  })
})

describe('Winter Witch', () => {
  const winter = (level: number, hexes: string[] = [], more: More = {}) => witch(level, hexes, { ...more, archetype: 'winter-witch', choices: { patron: ['feature.patron-winter'], ...more.choices } })
  it('spells of cold are harder to resist, those of fire are not there at all', () => {
    const { t, id } = at(winter(5))
    const book = t.look((w) => spellbooks(w, id)[0]!)
    const dc = (spell: string) => t.look((w) => spellDc(w, id, book, `action.${spell}`, 2))
    expect([dc('unshakable-chill'), dc('web')]).toEqual([16, 15])
    const list = t.look((w) => listOf(w, book)).map((s) => s.spell)
    expect([list.includes('action.burning-hands'), list.includes('action.burning-gaze'), list.includes('action.web')]).toEqual([false, false, true])
    expect(faults(winter(3, ['evil-eye'], ready('burning-hands', 1)))).not.toEqual([])
  })
  it('Ray of Frost is hers', () => {
    const has = (spec: HeroSpec) => { const { t, id } = at(spec); return t.look((w) => castable(w, id)).some((o) => o.spell === 'action.ray-of-frost') }
    expect([has(winter(1)), has(witch(1))]).toEqual([true, false])
  })
  it('Cold Flesh instead of the hex of level 4', () => {
    expect(faults(winter(4, ['evil-eye', 'frostfoot']))).toEqual([])
    expect(faults(winter(4, ['evil-eye', 'frostfoot', 'ward']))).toEqual(['Witch: 3 of 2 picks made for "hex".'])
    expect([3, 4].map((n) => { const { t, id } = at(winter(n)); return t.stat(id, 'resist.cold') })).toEqual([0, 5])
  })
  it('only familiars with a coat, only patrons who like the cold', () => {
    expect(faults(winter(1, ['evil-eye'], { choices: { familiar: ['feature.familiar-toad'] } }))).toHaveLength(1)
    expect(faults(winter(1, ['evil-eye'], { choices: { patron: ['feature.patron-elements'] } }))).toHaveLength(1)
  })
  it('Frostfoot: no slipping on ice, and no slowing down', () => {
    const acro = (hexes: string[]) => { const { t, id } = at(winter(2, hexes)); const before = t.stat(id, 'skill.acrobatics'); t.edit((w) => w.applyFeature(id, 'feature.on-ice', { source: id })); return [t.stat(id, 'skill.acrobatics') - before, t.look((w) => w.rule(id, 'ignores-difficult-terrain')) ?? false] }
    expect([acro(['frostfoot']), acro(['ward'])]).toEqual([[0, true], [-5, false]])
  })
  it('Frozen Caress: 1d4 cold more with the next touch, and only with a touch', () => {
    const d = duel(winter(2, ['frozen-caress'], { spells: { [CLS]: { known: ['action.inflict-light-wounds'], prepared: [{ spell: 'action.inflict-light-wounds', level: 1 }] } } }))
    d.t.edit((w) => { w.state.encounter!.positions[d.b] = { x: 3, y: 2, layer: 0 } })
    d.hex('frozen-caress')
    d.t.dice(15, 4, 3, 1, 1)
    const got = damages(d.cast('inflict-light-wounds', 1, d.b))
    expect(got.flat()).toContain('cold')
    expect(d.t.has(d.a, 'feature.frozen-caress')).toBe(false)
    const ray = duel(winter(2, ['frozen-caress']))
    ray.hex('frozen-caress')
    ray.t.dice(15, 2, 3)
    expect(damages(ray.cast('ray-of-frost', 0, ray.b))).toEqual([[2, 'cold']])
  })
})

describe('Defiant Witch', () => {
  it('made without a word about scores, her best one is Charisma', () => {
    const kind = content.ofKind('hero-kind').find((it) => it.id === 'hero-kind.witch')!
    const made = (...archetypes: string[]) => makeHero(content, kind, { name: 'X', ancestry: 'ancestry.human', archetypes }).spec
    expect([made().scores, made().freeScore]).toMatchObject([{ int: 16, cha: 10 }, 'int'])
    expect([made('archetype.defiant-witch').scores, made('archetype.defiant-witch').freeScore]).toMatchObject([{ int: 10, cha: 16 }, 'cha'])
    expect(made('archetype.winter-witch').scores).toMatchObject({ int: 16 })
  })
  const defiant = (level: number, hexes: string[] = [], more: More = {}) => witch(level, hexes, { ...more, archetype: 'defiant-witch' })
  it('no patron and no familiar: she knows her spells herself and casts them with Charisma', () => {
    const { t, id } = at(defiant(5))
    const book = t.look((w) => spellbooks(w, id)[0]!)
    expect([petOf(t.state, id, 'familiar') ?? null, book.casting.written ?? null, book.slots, book.knows, book.extra]).toEqual([null, null, [1, 7, 5], [6, 4, 2], []])
    expect(t.look((w) => spellDc(w, id, book, 'action.sleep', 1))).toBe(10 + 1 + 3)
    expect(faults(defiant(1, ['evil-eye'], { choices: { patron: ['feature.patron-wisdom'] } }))).toHaveLength(1)
  })
  it('her hexes go by Charisma, too', () => {
    const d = duel(defiant(2, ['slumber']))
    d.t.dice(1)
    expect(saves(d.hex('slumber', d.b))[0]!.dc).toBe(10 + 1 + 3)
  })
  it('no Beast of Ill Omen without a beast', () => {
    const { t, id } = at(defiant(1))
    expect(offered(t, id, 'hex')).toEqual(['cackle', 'evil-eye', 'flight', 'fortune', 'healing', 'misfortune', 'slumber', 'ward'])
    expect(faults(defiant(1, ['beast-of-ill-omen']))).toHaveLength(1)
  })
  it('Defiance: a bad Will save again, once a day, twice from level 5 on', () => {
    expect([1, 4, 5].map((n) => { const { t, id } = at(defiant(n)); return t.look((w) => w.usesLeft(id, 'defiance')) })).toEqual([1, 1, 2])
  })
  it('Grudge from level 3 on: whoever makes the save has -2 on the next', () => {
    const d = duel(defiant(3, ['slumber', 'evil-eye']))
    const will = d.t.stat(d.b, 'save.will')
    d.t.dice(20)
    d.hex('slumber', d.b)
    expect(d.t.stat(d.b, 'save.will')).toBe(will - 2)
    d.round()
    expect(d.t.stat(d.b, 'save.will')).toBe(will - 2)
    d.round()
    expect(d.t.stat(d.b, 'save.will')).toBe(will)
    const young = duel(defiant(2, ['slumber', 'evil-eye']))
    young.t.dice(20)
    young.hex('slumber', young.b)
    expect(young.t.stat(young.b, 'save.will')).toBe(will)
  })
  it('each brand gives and takes', () => {
    const plain = (n: number) => at({ ...defiant(n), classes: [{ id: CLS, level: n, choices: { brand: [] }, archetypes: ['archetype.defiant-witch'] }] })
    const by = (brand: string, n: number, ...stats: string[]) => { const [x, y] = [at(defiant(n, [], { choices: { brand: [`feature.brand-${brand}`] } })), plain(n)]; return stats.map((s) => x.t.stat(x.id, s) - y.t.stat(y.id, s)) }
    const rules = (brand: string, n: number, rule: string) => { const { t, id } = at(defiant(n, [], { choices: { brand: [`feature.brand-${brand}`] } })); return Boolean(t.look((w) => w.rule(id, rule))) }
    expect([by('ember', 1, 'resist.fire', 'skill.stealth'), by('ember', 5, 'resist.fire')]).toEqual([[5, -4], [10]])
    expect([by('hollow', 1, 'skill.diplomacy'), by('sleepless', 1, 'initiative')]).toEqual([[-4], [-2]])
    expect([1, 5].map((n) => [rules('hollow', n, 'immune.fear'), rules('sleepless', n, 'immune.sleep'), rules('sleepless', n, 'acts-in-surprise')])).toEqual([[false, true, false], [true, true, true]])
  })
})

describe('growing up', () => {
  it('level 2 brings a hex and two spells for the familiar', () => {
    const spec = witch(1, ['evil-eye'], { spells: { [CLS]: { known: ['sleep', 'command', 'cause-fear', 'mage-armor', 'ill-omen', 'charm-person'].map((s) => `action.${s}`), prepared: [] } } })
    const { t, id } = at(spec)
    t.edit((w) => { w.creature(id).experience = 99999 })
    const up = { into: CLS, choices: { [CLS]: { hex: ['feature.hex-cackle'] } }, spells: { [CLS]: { known: ['action.enlarge-person', 'action.obscuring-mist'] } } }
    expect(t.look((w) => levelProblem(w, id, up))).toBeNull()
    t.edit((w) => levelUp(w, id, up))
    expect(t.look((w) => buildFaults(w, id)).filter((f) => !f.missing)).toEqual([])
    expect(t.state.creatures[id]!.spellbooks[CLS]!.known).toHaveLength(8)
  })
})
