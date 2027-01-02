// Crossblooded sorcerers, and the blood of orcs and elements. The numbers are those of the rulebooks.
import { describe, expect, it } from 'vitest'
import { buildFaults, castable, damageSpan, featureOptions, heroKinds, isClassSkill, levelProblem, levelUp, loadGame, makeHero, openPicks, optionsFor, outcomeFor, saveGame, spellbooks, spellDc, type GameEvent, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { loadRules } from '../src/node.ts'

const content = loadRules()
const TENS = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
const CLS = 'class.sorcerer'
/** A halfling with Charisma 16. */
const sorcerer = (level: number, choices: Record<string, string[]>, crossed = false, more: Partial<HeroSpec> = {}): HeroSpec =>
  ({ name: 'X', ancestry: 'ancestry.halfling', scores: { ...TENS, cha: 14 }, classes: [{ id: CLS, level, choices, ...(crossed ? { archetypes: ['archetype.crossblooded'] } : {}) }], ...more })
const one = (blood: string, level: number, more: Partial<HeroSpec> = {}) => sorcerer(level, { bloodline: [`feature.${blood}`] }, false, more)
const two = (a: string, b: string, level: number, more: Partial<HeroSpec> = {}, choices: Record<string, string[]> = {}) => sorcerer(level, { bloodline: [`feature.${a}`, `feature.${b}`], ...choices }, true, more)
const [GOLD, FIRE, ORC] = ['draconic-bloodline:gold', 'elemental-bloodline:fire', 'orc-bloodline']
const at = (spec: HeroSpec) => { const t = new Table(content); return { t, id: t.hero(spec) } }
const faults = (spec: HeroSpec) => { const { t, id } = at(spec); return t.look((w) => buildFaults(w, id)).filter((f) => !f.missing).map((f) => f.text) }
/** The least and the most a spell does, as its card says it. */
const span = (spec: HeroSpec, spell: string) => { const { t, id } = at(spec); const it = t.look((w) => damageSpan(w, content.action(`action.${spell}`), id, spec.classes[0]!.level))!; return [it.least, it.most] }
function duel(spec: HeroSpec, enemy = 'creature.orc') {
  const t = new Told(content)
  const [a, b, friend] = [t.hero(spec), t.monster(enemy), t.hero({ name: 'F', ancestry: 'ancestry.halfling', scores: TENS, classes: [{ id: 'class.fighter', level: 1 }] })]
  t.edit((w) => { w.creature(b).damage = -200 })
  t.fight({ [a]: [2, 2], [b]: [6, 2], [friend]: [2, 3] }).turnOf(a)
  const cast = (spell: string, level: number, ...targets: string[]) => t.do({ type: 'cast', actor: a, book: CLS, spell: `action.${spell}`, level, targets })
  const use = (action: string, ...targets: string[]) => t.do({ type: 'use', actor: a, action: `action.${action}`, ...(targets.length ? { targets } : {}) })
  return { t, a, b, friend, cast, use }
}
/** Everything that has happened so far. */
class Told extends Table {
  log: GameEvent[] = []
  override do(...what: Parameters<Table['do']>) { const events = super.do(...what); this.log.push(...events); return events }
}
const damages = (t: Told) => t.log.flatMap((e) => (e.type === 'damage' ? [{ amount: e.amount, types: [...new Set(e.parts.map((p) => p.type))] }] : []))
/** Hit, and the same die for all damage. */
const hits = (spec: HeroSpec, spell: string, die: number, level = 0) => { const d = duel(spec); d.t.dice(15, die, die, die, die); d.cast(spell, level, d.b); return { ...d, hurt: damages(d.t)[0]! } }

describe('the blood of an element', () => {
  it.each(['ray-of-frost', 'acid-splash', 'jolt'])('a cantrip of another energy becomes one of its own: %s', (spell) => {
    const { hurt, t } = hits(one(FIRE, 1), spell, 2)
    expect([hurt.amount, hurt.types]).toEqual([2, ['fire']])
    expect(t.log.find((e) => e.type === 'cast')).toMatchObject({ energy: 'fire' })
  })
  it('it is a switch: off, the spell is what it says', () => {
    const d = duel(one(FIRE, 1))
    d.use('keep-the-element')
    d.t.dice(15, 2)
    d.cast('ray-of-frost', 0, d.b)
    expect(damages(d.t)[0]!.types).toEqual(['cold'])
    expect(d.t.log.find((e) => e.type === 'cast')).not.toHaveProperty('energy')
  })
  it('the spell counts as one of that element: its difficulty, and whom it leaves cold', () => {
    const dc = (spec: HeroSpec) => { const { t, id } = at(spec); return t.look((w) => spellDc(w, id, spellbooks(w, id)[0]!, 'action.fireball', 3)) }
    expect(dc(one('elemental-bloodline:water', 5))).toBe(16)
    const d = duel(one('elemental-bloodline:water', 5), 'creature.hell-hound')
    expect(d.t.look((w) => ['fireball', 'ray-of-frost'].map((s) => outcomeFor(w, d.a, content.action(`action.${s}`), d.b).does))).toEqual(['harms', 'harms'])
    const fire = duel(one(FIRE, 5), 'creature.hell-hound')
    expect(fire.t.look((w) => ['fireball', 'ray-of-frost'].map((s) => outcomeFor(w, fire.a, content.action(`action.${s}`), fire.b).does))).toEqual(['nothing', 'nothing'])
  })
  it('what has no energy stays as it is', () => {
    const d = duel(one(FIRE, 1, { spells: { [CLS]: { known: ['action.magic-missile'] } } }))
    d.cast('magic-missile', 1, d.b)
    expect(damages(d.t)[0]!.types).toEqual(['force'])
  })
  it('what a spell does later has the same energy', () => {
    const d = duel(one(FIRE, 5, { spells: { [CLS]: { known: ['action.acid-arrow'] } } }))
    d.t.dice(15, 2, 2)
    d.cast('acid-arrow', 2, d.b)
    d.t.do({ type: 'end-turn', actor: d.a })
    for (let i = 0; i < 3 && damages(d.t).length < 2; i++) d.t.do({ type: 'end-turn', actor: d.t.state.encounter!.order[d.t.state.encounter!.current]!.creature })
    expect(damages(d.t).slice(0, 2).map((e) => e.types)).toEqual([['fire'], ['fire']])
  })
  it('a ray of 1d6 and 1 per two levels, 3 and the Charisma bonus times a day; resistance 10 from level 3 on', () => {
    const { t, id } = at(one('elemental-bloodline:air', 5))
    expect(t.look((w) => w.usesLeft(id, 'elemental-ray'))).toBe(6)
    const span = t.look((w) => damageSpan(w, content.action('action.elemental-ray-electricity'), id, 5))!
    expect([span.least, span.most]).toEqual([3, 8])
    const d = duel(one('elemental-bloodline:air', 1))
    expect(d.t.look((w) => optionsFor(w, d.a).actions.map((a) => a.id).filter((a) => a.includes('elemental-ray')))).toEqual(['action.elemental-ray-electricity'])
    expect([2, 3].map((n) => { const { t, id } = at(one('elemental-bloodline:air', n)); return t.stat(id, 'resist.electricity') })).toEqual([0, 10])
  })
  it('Burning Hands at level 3 and Scorching Ray at level 5, in the element too', () => {
    const extra = (n: number) => { const { t, id } = at(one('elemental-bloodline:water', n)); return t.look((w) => castable(w, id)).filter((o) => o.level > 0).map((o) => `${o.spell.slice(7)} ${o.level}`) }
    expect([2, 3, 5].map(extra)).toEqual([[], ['burning-hands 1'], ['burning-hands 1', 'scorching-ray 2', 'burning-hands 2'].sort((a, b) => Number(a.at(-1)) - Number(b.at(-1)))].map((l) => expect.arrayContaining(l)))
  })
})

describe('the blood of an orc', () => {
  it('1 more per die for every spell that does damage, whatever it is', () => {
    // 1d3, and 1d4 + 1.
    expect(span(one(ORC, 1), 'ray-of-frost')).toEqual([2, 4])
    expect(span(one(ORC, 1), 'magic-missile')).toEqual([3, 6])
  })
  it('sees in the dark, and is not afraid from level 3 on', () => {
    const { t, id } = at(one(ORC, 3))
    expect(t.look((w) => w.rule(id, 'darkvision'))).toBe(60)
    const fear = (n: number) => { const it = at(one(ORC, n)); return it.t.stat(it.id, 'save.will', { tags: ['fear'] }) - it.t.stat(it.id, 'save.will') }
    expect(fear(3) - fear(2)).toBe(4)
    const ac = (n: number) => { const it = at(one(ORC, n)); return it.t.stat(it.id, 'ac') }
    expect(ac(3) - ac(2)).toBe(1)
  })
  it('Touch of Rage: half the level on attacks, damage and Will, for a round', () => {
    const d = duel(one(ORC, 4))
    const of = () => [d.t.stat(d.friend, 'attack'), d.t.stat(d.friend, 'damage.weapon'), d.t.stat(d.friend, 'save.will')]
    const before = of()
    d.use('touch-of-rage', d.friend)
    expect(of().map((n, i) => n - before[i]!)).toEqual([2, 2, 2])
    expect(d.t.look((w) => w.usesLeft(d.a, 'touch-of-rage'))).toBe(5)
  })
})

describe('two bloods', () => {
  it('fire from both: a free ray of frost burns, and the dragon adds its point per die', () => {
    // 1d3 alone; with both bloods it is fire, and 1 more per die.
    expect(span(one(FIRE, 1), 'ray-of-frost')).toEqual([1, 3])
    expect(span(one(GOLD, 1), 'ray-of-frost')).toEqual([1, 3])
    expect(span(two(GOLD, FIRE, 1), 'ray-of-frost')).toEqual([2, 4])
    for (const spell of ['ray-of-frost', 'acid-splash', 'jolt']) {
      const { hurt } = hits(two(GOLD, FIRE, 1), spell, 2)
      expect([spell, hurt.amount, hurt.types]).toEqual([spell, 3, ['fire']])
    }
  })
  it('dragon and orc add up: 2 more per die of fire, 1 more per die of anything else', () => {
    // Burning Hands at level 3: 3d4. Ray of Frost: 1d3.
    expect(span(two(GOLD, ORC, 3), 'burning-hands')).toEqual([3 + 6, 12 + 6])
    expect(span(two(GOLD, ORC, 3), 'ray-of-frost')).toEqual([2, 4])
    // Scorching Ray at level 5: 4d6.
    expect(span(two(GOLD, ORC, 5), 'scorching-ray')).toEqual([4 + 8, 24 + 8])
  })
  it('the class skills of both', () => {
    const { t, id } = at(two(GOLD, FIRE, 1))
    expect(t.look((w) => ['perception', 'knowledge-planes', 'survival'].map((s) => isClassSkill(w, id, `skill.${s}`)))).toEqual([true, true, false])
  })
  it('-2 on Will, and one spell less of each level', () => {
    const will = (spec: HeroSpec) => { const { t, id } = at(spec); return t.stat(id, 'save.will') }
    expect(will(two(GOLD, FIRE, 1)) - will(one(GOLD, 1))).toBe(-2)
    const known = (n: number) => { const { t, id } = at(two(GOLD, FIRE, n)); return t.look((w) => spellbooks(w, id)[0]!.knows!.slice(1)) }
    expect([1, 2, 3, 4, 5].map(known)).toEqual([[1], [1], [2], [2, 0], [3, 1]])
  })
  it('one power of each level, from either blood, or a lower one that is left', () => {
    const { t, id } = at(two(GOLD, FIRE, 3))
    const offered = (choice: string) => t.look((w) => featureOptions(w, id, { progression: CLS, choice })).map((o) => o.id.slice(8)).sort()
    expect(offered('bloodline-power-1')).toEqual(['dragons-claws', 'elemental-ray'])
    expect(offered('bloodline-power-3')).toEqual(['dragons-claws', 'dragons-hide', 'elemental-ray', 'elemental-resistance'])
    expect(offered('bloodline-spell-3')).toEqual(['blood-knows-burning-hands', 'blood-knows-mage-armor'])
    expect(t.look((w) => openPicks(w, id)).choices.map((c) => c.choice)).toEqual(['bloodline-power-1', 'bloodline-power-3', 'bloodline-spell-3'])
    // Nothing of it comes by itself.
    expect(t.look((w) => ['dragon-claws', 'elemental-ray'].map((r) => w.usesLeft(id, r)))).toEqual([0, 0])
    const mine = { 'bloodline-power-1': ['feature.elemental-ray'], 'bloodline-power-3': ['feature.dragons-claws'] }
    expect(faults(two(GOLD, FIRE, 3, {}, mine))).toEqual([])
    expect(faults(two(GOLD, FIRE, 3, {}, { 'bloodline-power-1': ['feature.dragons-hide'] }))).toHaveLength(1)
  })
  it('two different ones: the same dragon family twice is no second blood', () => {
    expect(faults(two(GOLD, 'draconic-bloodline:red', 1))).toEqual(['Draconic Bloodline is there already.'])
    const { t, id } = at(sorcerer(1, { bloodline: [`feature.${GOLD}`] }, true))
    expect(t.look((w) => featureOptions(w, id, { progression: CLS, choice: 'bloodline' })).filter((o) => o.taken).map((o) => o.id)).toEqual(['feature.draconic-bloodline'])
  })
  it('is made and rises without any choice left open', () => {
    const kind = heroKinds(content).find((k) => k.class === CLS)!
    const made = makeHero(content, kind, { name: 'X', ancestry: 'ancestry.human', archetypes: ['archetype.crossblooded'], picks: { choices: { [CLS]: { bloodline: [`feature.${GOLD}`, `feature.${FIRE}`] } } } })
    expect([made.open.choices, made.open.spells, made.faults]).toEqual([[], [], []])
    const t = new Table(content)
    const id = t.hero(made.spec)
    t.edit((w) => { w.creature(id).experience = 1e6 })
    expect(t.look((w) => levelProblem(w, id, { into: CLS }))).toBeNull()
    t.edit((w) => levelUp(w, id, { into: CLS }))
    t.edit((w) => levelUp(w, id, { into: CLS, choices: { [CLS]: { 'bloodline-power-3': ['feature.dragons-hide'], 'bloodline-spell-3': ['feature.blood-knows-burning-hands'] } } }))
    expect(t.stat(id, 'resist.fire')).toBe(5)
  })
})

it('a plain sorcerer of an older save keeps what was used', () => {
  const { t, id } = at(one(GOLD, 3))
  t.edit((w) => { w.creature(id).resources['dragon-claws'] = 2 })
  const old = structuredClone(t.state)
  for (const key of Object.keys(old.instances)) if (/dragons-(claws|hide)|blood-knows/.test(key)) delete old.instances[key]
  old.contentFingerprint = 'older'
  const loaded = loadGame(saveGame(old), content)
  if (!loaded.ok) throw new Error(loaded.problems.join())
  const again = new Table(content, loaded.state)
  expect(again.look((w) => [w.usesLeft(id, 'dragon-claws'), w.stat(id, 'resist.fire').total])).toEqual([4, 5])
})
