// The ranger at levels 1 to 5: animals, terrain and friends. The numbers are those of the Core Rulebook.
import { describe, expect, it } from 'vitest'
import { castable, petOf, previewAttack, rest, type HeroSpec } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const TENS = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
const ANIMALS = ['wolf', 'dog', 'cat', 'badger', 'horse', 'bird', 'viper']
const ranger = (level: number, choices: Record<string, string[]> = {}, more: Partial<HeroSpec> = {}): HeroSpec =>
  ({ name: 'Rowan', ancestry: 'ancestry.halfling', scores: { ...TENS, cha: 14, wis: 14 }, classes: [{ id: 'class.ranger', level, choices }], ...more })
const withAnimal = (level: number, animal = 'wolf', choices: Record<string, string[]> = {}) => {
  const t = new Table(content)
  const id = t.hero(ranger(level, { 'hunters-bond': [`feature.bond-${animal}`], ...choices }))
  return { t, id, pet: petOf(t.state, id, 'animal') }
}

describe('Animal companion', () => {
  it('comes at level 4, and counts as three levels less', () => {
    expect(withAnimal(3).pet).toBeUndefined()
    expect([4, 5].map((n) => withAnimal(n).pet!.progressions)).toMatchObject([[{ id: 'class.animal-companion', level: 1 }], [{ level: 2 }]])
  })
  // Hit points: 4.5 a die and Constitution 15. Armor: 10, Dexterity 15, natural 2.
  it('has the numbers of the wolf in the rulebook', () => {
    for (const [level, dice, bab, fort, ref, will] of [[4, 2, 1, 3, 3, 0], [5, 3, 2, 3, 3, 1]] as const) {
      const { t, pet } = withAnimal(level)
      const id = pet!.id
      const base = (s: string) => t.look((w) => w.value(`base.${s}`, undefined, {}, id))
      expect([t.stat(id, 'level'), t.stat(id, 'bab'), base('fort'), base('ref'), base('will'), t.stat(id, 'ac'), t.stat(id, 'speed')]).toEqual([dice, bab, fort, ref, will, 14, 50])
      expect(t.stat(id, 'hp')).toBe(Math.floor(dice * 4.5) + 2 * dice + (pet!.feats.includes('feature.toughness') ? 3 : 0))
    }
  })
  it.each(ANIMALS)('%s: has its feats and skills, and nothing breaks at any level', (animal) => {
    for (const [level, feats] of [[4, 1], [5, 2], [9, 3], [20, 7]] as const) {
      const { t, pet } = withAnimal(level, animal)
      expect(pet!.feats.length, `level ${level}`).toBe(Math.min(6, feats))
      expect(Object.values(pet!.skills).reduce((a, b) => a + b, 0)).toBe(t.stat(pet!.id, 'level'))
      expect(t.stat(pet!.id, 'hp')).toBeGreaterThan(0)
    }
  })
  it('hunts the same prey, and is at home in the same land', () => {
    const t = new Table(content)
    const id = t.hero(ranger(5, { 'favored-enemy': ['feature.favored-enemy:undead', 'feature.favored-enemy:orcs'], 'favored-enemy-better': ['feature.favored-enemy-better:orcs'], 'favored-terrain': ['feature.favored-terrain:forest'], 'hunters-bond': ['feature.bond-wolf'] }))
    const pet = petOf(t.state, id, 'animal')!.id
    const [orc, zombie, dog] = ['orc', 'zombie', 'dog'].map((m) => t.monster(`creature.${m}`))
    const against = (who: string, target: string) => t.look((w) => w.stat(who, 'attack', { target }).total - w.stat(who, 'attack').total)
    expect([orc, zombie, dog].map((it) => [against(id, it!), against(pet, it!)])).toEqual([[4, 4], [2, 2], [0, 0]])
    const before = t.stat(pet, 'initiative')
    t.edit((w) => { w.state.terrain = ['forest'] })
    expect(t.stat(pet, 'initiative')).toBe(before + 2)
  })
  it('is back after a night if it has died', () => {
    const { t, id, pet } = withAnimal(4)
    t.edit((w) => { w.creature(pet!.id).dead = true; w.touch(); rest(w, [id]) })
    expect(petOf(t.state, id, 'animal')).toMatchObject({ dead: false, damage: 0 })
  })
  it('the badger can rage for 6 rounds a day', () => {
    const { t, id, pet } = withAnimal(4, 'badger')
    const badger = pet!.id
    t.fight({ [id]: [1, 1], [badger]: [2, 2], [t.monster('creature.orc')]: [6, 6] }).turnOf(badger)
    const before = [t.stat(badger, 'score.str'), t.stat(badger, 'score.con'), t.stat(badger, 'save.will'), t.stat(badger, 'ac')]
    t.do({ type: 'use', actor: badger, action: 'action.animal-rage' })
    expect([t.stat(badger, 'score.str'), t.stat(badger, 'score.con'), t.stat(badger, 'save.will'), t.stat(badger, 'ac')]).toEqual([before[0]! + 4, before[1]! + 4, before[2]! + 2, before[3]! - 2])
    expect(t.look((w) => w.usesLeft(badger, 'animal-rage'))).toBe(5)
  })
})

describe('Bond with Companions', () => {
  function pointing(level: number, friendly: Partial<HeroSpec> = {}) {
    const t = new Table(content)
    const id = t.hero(ranger(level, { 'favored-enemy': ['feature.favored-enemy:orcs', 'feature.favored-enemy:undead'].slice(0, level < 5 ? 1 : 2), ...(level < 5 ? {} : { 'favored-enemy-better': ['feature.favored-enemy-better:orcs'] }), 'hunters-bond': ['feature.bond-with-companions'] }))
    const friend = t.hero({ ...ranger(1), name: 'Friend', classes: [{ id: 'class.fighter', level: 1 }], ...friendly })
    const [far, orc, other, dog] = [t.hero({ ...ranger(1), name: 'Far', classes: [{ id: 'class.fighter', level: 1 }] }), t.monster('creature.orc'), t.monster('creature.orc'), t.monster('creature.dog')]
    t.fight({ [id]: [1, 1], [friend]: [3, 3], [far]: [10, 1], [orc]: [6, 6], [other]: [7, 7], [dog]: [5, 1] }).turnOf(id)
    const gain = (who: string, target: string) => t.look((w) => w.stat(who, 'attack', { target }).total - w.stat(who, 'attack').total)
    const point = (target: string) => ({ type: 'use' as const, actor: id, action: 'action.point-out-prey', targets: [target] })
    return { t, id, friend, far, orc, other, dog, gain, point }
  }
  it('no animal comes along', () => { const { t, id } = pointing(4); expect(petOf(t.state, id, 'animal')).toBeUndefined() })
  it('gives friends within 30 feet half of the bonus, against that one enemy only', () => {
    for (const [level, bonus] of [[4, 1], [5, 2]] as const) {
      const { t, id, friend, far, orc, other, gain, point } = pointing(level)
      t.do(point(orc))
      expect([gain(friend, orc), gain(friend, other), gain(far, orc), gain(id, orc)], `level ${level}`).toEqual([bonus, 0, 0, bonus * 2])
      expect(t.state.encounter!.turns[id]).toMatchObject({ move: 0, standard: 1 })
      // Wisdom 14: two rounds.
      expect(Object.values(t.state.instances).find((i) => i.feature === 'feature.pointed-out')!.ends).toMatchObject([{ on: 'rounds', left: 2 }])
    }
  })
  it('counts only if it is more than what they have themselves, and only for favored enemies', () => {
    const { t, friend, orc, dog, gain, point } = pointing(5, { classes: [{ id: 'class.ranger', level: 1, choices: { 'favored-enemy': ['feature.favored-enemy:orcs'] } }] })
    expect(t.refused(point(dog))).toMatch(/no bonus against them/)
    t.do(point(orc))
    expect(gain(friend, orc)).toBe(2)
  })
})

describe('Wild Empathy', () => {
  const meeting = (level: number, enemy: string) => {
    const t = new Table(content)
    const [id, beast] = [t.hero(ranger(level)), t.monster(`creature.${enemy}`)]
    t.fight({ [id]: [1, 1], [beast]: [5, 5] }).turnOf(id)
    return { t, id, beast, ask: { type: 'use' as const, actor: id, action: 'action.wild-empathy', targets: [beast] } }
  }
  it('is a die, the ranger level and Charisma, against 25 and the Charisma of the animal', () => {
    // Level 5, Charisma 16 (halfling); the wolf has Charisma 6. 25 - 2 = 23, so a 15 is just enough.
    for (const [die, calm] of [[15, true], [14, false]] as const) {
      const { t, beast, ask } = meeting(5, 'wolf')
      t.dice(die).do(ask)
      expect(t.happened('check')[0]).toMatchObject({ dc: 23, bonus: 8, total: die + 8, success: calm })
      expect([t.has(beast, 'feature.trusting'), t.has(beast, 'feature.not-impressed')]).toEqual([calm, !calm])
    }
  })
  it('one try a day, and only with animals', () => {
    const { t, id, ask } = meeting(1, 'wolf')
    t.dice(2).do(ask)
    t.turnOf(id)
    expect(t.refused(ask)).toMatch(/has been asked today/)
    const orc = meeting(5, 'orc')
    expect(orc.t.refused(orc.ask)).toMatch(/only affects/)
  })
})

describe('Endurance, Favored Terrain, Magic Fang', () => {
  it('Endurance: +4 to hold out, from level 3 on', () => {
    const more = (level: number) => { const t = new Table(content); const id = t.hero(ranger(level)); return ['ability-check.con', 'save.fort', 'skill.swim'].map((s) => t.stat(id, s, { tags: ['endurance'] }) - t.stat(id, s)) }
    expect([more(2), more(3)]).toEqual([[0, 0, 0], [4, 4, 4]])
  })
  it('Favored Terrain: +2 there, and nowhere else', () => {
    const t = new Table(content)
    const id = t.hero(ranger(3, { 'favored-terrain': ['feature.favored-terrain:swamp'] }))
    const all = () => ['initiative', 'skill.perception', 'skill.stealth', 'skill.survival', 'skill.knowledge-geography', 'skill.climb'].map((s) => t.stat(id, s))
    const home = all()
    t.edit((w) => { w.state.terrain = ['forest'] })
    expect(all()).toEqual(home)
    t.edit((w) => { w.state.terrain = ['plains', 'swamp'] })
    expect(all().map((n, i) => n - home[i]!)).toEqual([2, 2, 2, 2, 2, 0])
  })
  it('Magic Fang: +1 for what the animal was born with', () => {
    const t = new Table(content)
    const id = t.hero(hero('ranger', 5))
    const pet = petOf(t.state, id, 'animal')!.id
    const orc = t.monster('creature.orc')
    expect(t.look((w) => castable(w, id)).some((o) => o.spell === 'action.magic-fang' && o.left > 0)).toBe(true)
    t.fight({ [id]: [2, 2], [pet]: [3, 2], [orc]: [4, 2] }).turnOf(id)
    const hits = () => t.look((w) => previewAttack(w, { attacker: pet, target: orc, slot: { weapon: 'natural:0', label: '', penalty: 0, offHand: false } }).bonus)
    const before = hits()
    t.do({ type: 'cast', actor: id, book: 'class.ranger', spell: 'action.magic-fang', level: 1, targets: [pet] })
    expect(hits()).toBe(before + 1)
  })
})
